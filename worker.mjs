import {api,sync} from './api.mjs'
import {quote} from './hosted/rate.js'
const enc=new TextEncoder()
const policy={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}
function login(failed=''){
 return new Response(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Unlock Summit</title>
 <style>body{font:16px system-ui;background:#eff5f1;display:grid;place-items:center;min-height:95vh;color:#123e36}form{padding:28px;background:white;border-radius:22px;width:min(320px,76vw)}input,button{display:block;padding:14px;margin:12px 0;width:100%;box-sizing:border-box;border-radius:10px;border:1px solid #bbb;font:inherit}button{background:#115949;color:white;cursor:pointer}</style>
 <form method="post" action="/unlock"><h1>Summit</h1><p>Private ledger</p><input type="hidden" autocomplete="username" name="username" value="Summit"><label>Password<input name="password" autocomplete="current-password" type="password" required autofocus maxlength="128"></label>${failed?(failed==='password'?'<p>Incorrect password. Try again.</p>':'<p>Please sign in again from this page.</p>'):''}<button>Unlock</button></form>`,{status:200,headers:{...policy,'Content-Type':'text/html; charset=utf-8'}})
}
const hash=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)))
function equal(a,b){let diff=a.length^b.length;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0}
const cookie='__Host-summit'
const redirect=value=>new Response(null,{status:303,headers:{...policy,Location:'/', 'Set-Cookie':cookie+'='+value+'; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age='+(value?2592000:0)}})
const database=env=>({
 all:async()=> (await env.DB.prepare('SELECT body FROM entries ORDER BY seq').all()).results.map(r=>JSON.parse(r.body)),
 append:async(i,s)=>(await env.DB.prepare('INSERT OR IGNORE INTO entries VALUES(?,?)').bind(i,s).run()).meta.changes})
export default {async scheduled(_event,env){await sync(database(env))},async fetch(req,env){
 const u=new URL(req.url),path=u.pathname
 if(!env.LEDGER_PASSWORD||env.LEDGER_PASSWORD.length<20)return new Response('Setup pending',{status:503})
 const post=req.method==='POST'
 const retry=reason=>new Response(null,{status:303,headers:{...policy,Location:reason?'/?retry='+reason:'/'}})
 if(path==='/unlock'&&!post)return retry()
 if(path==='/unlock'&&req.headers.get('Origin')!==u.origin)return retry('form')
 if(post&&req.headers.get('Origin')!==u.origin)return new Response(null,{status:403})
 const key=await crypto.subtle.importKey('raw',enc.encode(env.LEDGER_PASSWORD),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const sign=async stamp=>new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('summit:'+stamp)))
 if(post&&path==='/unlock'){
 const pw=await req.formData().then(data=>data.get('password')).catch(()=>null)
 if(typeof pw!=='string'||pw.length>128||!equal(await hash(pw),await hash(env.LEDGER_PASSWORD)))return retry('password')
 const exp=String(Date.now()+2592000000)
 return redirect(exp+'.'+btoa(String.fromCharCode(...await sign(exp))))
 }
 if(post&&path==='/logout')return redirect('')
 const match=req.headers.get('Cookie')?.match(/(?:^|; *)__Host-summit=(\d{13})\.([a-zA-Z0-9+/]{43}=)(?:;|$)/)
 if(!match||+match[1]<=Date.now()||!equal(await sign(match[1]),Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0))))return path==='/'?login(u.searchParams.get('retry')):new Response(null,{status:401,headers:policy})
 if(path==='/api')return api(req,database(env))
 if(path==='/api/preview')return Response.json(env.OPENING?JSON.parse(env.OPENING):null,{headers:policy})
 if(path==='/api/rate')return quote()
 const asset=await env.ASSETS.fetch(req)
 const response=new Response(asset.body,asset)
 for(const [k,v] of Object.entries(policy))response.headers.set(k,v)
 return response
}}
