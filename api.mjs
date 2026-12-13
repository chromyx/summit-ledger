import {ledger,validate,today,pending} from './public/ledger.mjs'
export async function sync(store,now=today()){
 for(let i=0;i<4;i++){
 const rows=await store.all()
 const n=pending(ledger(rows),now)
 if(!n)return rows
 const x={type:'Auto lock',date:now,n,note:'Austria · monthly pay',recorded:new Date().toISOString()}
 if(await store.append(rows.length+1,JSON.stringify(x)))return [...rows,x]
 }
 throw Error('Ledger busy. Refresh.')
}
export async function api(req,store){
 const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
 if(!['GET','POST'].includes(req.method)||req.headers.get('x-summit')!=='1')return reply('Invalid request',403)
 const rows=await sync(store)
 if(req.method==='GET')return reply(rows)
 try{
 const {version,entry}=await req.json()
 if(version!==rows.length)return reply('Ledger updated. Refresh and review before saving.',409)
 if(JSON.stringify(entry).length>2000)throw Error('Entry too large')
 entry.recorded=new Date().toISOString()
 validate(rows,entry)
 if(!await store.append(version+1,JSON.stringify(entry)))return reply('Refresh and review the last entry.',409)
 }catch(e){return reply(e.message,400)}
 return reply(await sync(store))
}
