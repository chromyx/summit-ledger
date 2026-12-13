export const dynamic='force-dynamic'
export async function GET(req){
 if(!req.headers.get('oai-authenticated-user-id'))return new Response(null,{status:401})
 try{
 const res=await fetch('https://kursikembimit.al/en/banka/iliria-98',{signal:AbortSignal.timeout(6000)})
 const html=await res.text()
 const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Tirane'}).format(new Date())
 if(!res.ok||!(html.includes(date)||html.includes(date.replaceAll('/','.'))))throw Error()
 const row=html.split(/<\/tr>/i).find(t=>/\bEUR\b/i.test(t)&&/Euro/i.test(t))
 const numbers=row.replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').match(/\d{2,3}[.,]\d{2}/g).map(x=>Number(x.replace(',','.')))
 const [buy,sell]=numbers
 if(!(buy>60&&sell>=buy&&sell<160&&sell-buy<6))throw Error()
 return Response.json({sell,date},{headers:{'Cache-Control':'private,max-age=900'}})
 }catch{return Response.json(null,{status:503})}
}
