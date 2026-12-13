export const defaults={'Fredi salary':40000,'Eda salary':50000,'Austria deposit':70000,'Travel deposit':8000,Phone:950,Fuel:4000,Food:1500,'Motorcycle service':450,Personal:5100}
export const types={Opening:'open','Plan trip':'plan','Set budget':'budget',
 'Fredi salary':'cash','Eda salary':'cash','Other cash income':'cash',
 'Austria deposit':'save','Buffer to Austria':'save','Travel deposit':'trip',
 'Phone':'spend','Fuel':'spend','Food':'spend','Motorcycle service':'spend','Personal':'spend',
 'Travel expense':'travel','German B1.1':'course','German B1.2':'course',
 'Bonus':'extra','Asset sale':'extra','Project income':'extra','Family contribution':'extra',
 'Relocation payment':'move','Close month':'close','Correction':'reverse','Preparation':'task','Exchange rate':'rate'
}
export const costs={'Documents & translations':350,'Permit & administration':350,'IELTS & retake':470,'University fees':753,'Flight & baggage':350,'Freight':650,'Deposit & first rent':1400,'Living & setup':700,'Emergency reserve':1500}
export const tasks=['Check admissions · Klagenfurt','Check admissions · Vienna','Check admissions · Graz','Book IELTS','Prepare translations and apostilles','Confirm 2028 permit funds and age rules','Submit university applications','Arrange housing and insurance','Submit permit application','Compare freight and baggage quotes']
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Tirane'}).format(new Date())
export function book(rows){
 let cash=0,fund=0,travel=0,reserve=0,rate=90.10
 const limits={},plans=[],months={},closed=new Set(),done=new Set(),paid={},voided=new Set(rows.filter(x=>x.type==='Correction').map(x=>x.ref))
 for(const [i,x] of rows.entries()){
  if(voided.has(i+1))continue
  const {date,type,n,note}=x,k=types[type],m=date.slice(0,7)
  const a=months[m]??={income:0,save:0,spend:0,trip:0,extra:0,buffer:0,travel:0}
  if(k==='open'){fund=x.fund;travel=x.travel;reserve=x.one+x.two;cash=n-fund-travel-reserve;paid['German B1.1']=18500-x.one;paid['German B1.2']=20000-x.two}
  if(k==='budget'){limits[m]??={};limits[m][note]=n}
  if(k==='plan')plans.push({...x,id:i+1})
  if(k==='cash'){cash+=n;a.income+=n}
  if(k==='save'){cash-=n;fund+=n;a.save+=n;if(type==='Buffer to Austria')a.buffer+=n}
  if(k==='trip'){cash-=n;travel+=n;a.trip+=n}
  if(k==='spend'){cash-=n;a.spend+=n}
  if(k==='travel'){travel-=n;a.travel+=n}
  if(k==='course'){reserve-=n;paid[type]=(paid[type]||0)+n}
  if(k==='extra'){if(x.destination==='Travel'){travel+=n;a.trip+=n}else{fund+=n;a.extra+=n}}
  if(k==='move'){fund-=n;paid[note]=(paid[note]||0)+n}
  if(k==='close')closed.add(m)
  if(k==='task')done.has(note)?done.delete(note):done.add(note)
  if(k==='rate')rate=n
  if(Math.min(cash,fund,reserve,travel)<0)throw Error('Insufficient funds. Record received income or reverse dependent entries first.')
  if(paid['German B1.1']>18500||paid['German B1.2']>20000)throw Error('That exceeds the remaining course reserve.')
  if(a.buffer>(limits[m]?.Personal??5100))throw Error('Monthly buffer is 5,100 ALL.')
 }
 return {plans,limits,cash,fund,travel,reserve,rate,months,closed,done,paid,voided}
}
export function check(rows,x){
 const b=book(rows),{date,type,n,note,ref}=x,k=types[type]
 if(!Object.hasOwn(types,type)||typeof note!=='string'||note.length>160||!/^\d{4}-\d\d-\d\d$/.test(date)||date<'2026-12-01'||(date>today()&&!['plan','budget'].includes(k))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Use a valid date from December 2026 through today.')
 if(!rows.length&&k!=='open')throw Error('Confirm opening balances first.')
 if(k==='open'){
 if(rows.length||![n,x.fund,x.travel,x.one,x.two].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=1e9)||x.one>18500||x.two>20000)throw Error('Check opening balances.')
 }else if(k==='budget'){
 if(!Object.hasOwn(defaults,note)||!Number.isSafeInteger(n)||n<0||n>1e9||b.closed.has(date.slice(0,7)))throw Error('Invalid monthly budget.')
 }else if(k==='reverse'){
  if(!Number.isInteger(ref)||!rows[ref-1]||['Opening','Correction','Close month','Preparation'].includes(rows[ref-1].type)||b.voided.has(ref)||!note.trim())throw Error('Select a valid entry and give a reason.')
 }else if(k==='task'){if(!tasks.includes(note))throw Error('Unknown task.')}
 else{
  if(b.closed.has(date.slice(0,7))&&k!=='rate')throw Error('Month already closed.')
  if(k==='move'&&!Object.hasOwn(costs,note))throw Error('Choose a relocation cost.')
  if(k!=='close'&&!(Number.isFinite(n)&&n>0&&n<=1e9&&(k==='rate'?n>=1&&n<=1000:Number.isSafeInteger(n))))throw Error('Enter a positive amount in whole lek.')
 }
 return book([...rows,x])
}
export function forecast(b,end,now=today().slice(0,7)){
 let base=b.fund,stretch=base,count=0
 for(let i=0;i<60;i++){
 const m=new Date(Date.UTC(2027,i,1)).toISOString().slice(0,7)
 if(m>=end)break
 if(m<now||b.closed.has(m))continue
 const a=b.months[m]||{save:0,buffer:0}
 const left=Math.max(0,(b.limits[m]?.['Austria deposit']??70000)-(a.save-a.buffer))
 base+=left;stretch+=left+Math.max(0,(b.limits[m]?.Personal??5100)-a.buffer);count++
 }
 return {base,stretch,count}
}


