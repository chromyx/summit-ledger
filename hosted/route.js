import {env} from 'cloudflare:workers'
import {api} from '../../api.mjs'
export const dynamic='force-dynamic'
async function handle(req){
 const user=req.headers.get('oai-authenticated-user-id')
 if(!user)return new Response('Sign in',{status:401})
 const store={
 all:async()=> (await env.DB.prepare('SELECT body FROM entries WHERE owner=? ORDER BY seq').bind(user).all()).results.map(r=>JSON.parse(r.body)),
 append:async(i,s)=>(await env.DB.prepare('INSERT OR IGNORE INTO entries VALUES(?,?,?)').bind(user,i,s).run()).meta.changes
 }
 return api(req,store)
}
export const GET=handle
export const POST=handle
