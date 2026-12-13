import {check} from './public/book.mjs'
export async function api(req,store){
 const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
 if(!['GET','POST'].includes(req.method)||req.headers.get('x-summit')!=='1')return reply('Invalid request',403)
 const rows=await store.all()
 if(req.method==='POST'){
 try{
 const {version,entry}=await req.json()
 if(version!==rows.length)return reply('Another device updated this ledger. Refresh before saving.',409)
 if(JSON.stringify(entry).length>2000)throw Error('Entry too large')
 entry.recorded=new Date().toISOString()
 check(rows,entry)
 if(!await store.append(version+1,JSON.stringify(entry)))return reply('Refresh to see latest changes.',409)
 rows.push(entry)
 }catch(e){return reply(e.message,400)}
 }
 return reply(rows)
}
