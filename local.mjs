import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {api} from './api.mjs'
const db=new DatabaseSync('local.sqlite')
db.exec(readFileSync('schema.sql','utf8'))
const store={all:()=>db.prepare('SELECT body FROM entries ORDER BY seq').all().map(r=>JSON.parse(r.body)),append:(i,s)=>db.prepare('INSERT OR IGNORE INTO entries VALUES(?,?)').run(i,s).changes}
createServer(async(req,res)=>{
 try{
 if(req.headers.host!=='127.0.0.1:4192')throw Error()
 const path=req.url.split('?')[0]
 if(path==='/preview'){res.end(readFileSync('preview-v2.backup'));return} if(path==='/api'){
 const chunks=[];for await(const chunk of req)chunks.push(chunk)
 const response=await api(new Request('http://127.0.0.1:4192/api',{headers:req.headers,method:req.method,body:req.method==='POST'?Buffer.concat(chunks):undefined}),store)
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return
 }
 const types={'/':'text/html','/style.css':'text/css','/ledger.mjs':'text/javascript','/dashboard.mjs':'text/javascript'}
 if(!Object.hasOwn(types,path))throw Error()
 res.setHeader('Content-Type',types[path]+'; charset=utf-8');res.setHeader('Cache-Control','no-store')
 res.end(readFileSync('public'+(path==='/'?'/index.html':path)))
 }catch{res.writeHead(404);res.end()}
}).listen(4192,'127.0.0.1',()=>console.log('http://127.0.0.1:4192'))
