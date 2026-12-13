export const accounts=['BKT · ALL','Raiffeisen · ALL','Raiffeisen · EUR','Cash · ALL','Cash · EUR']
export const categories=['Food','Fuel','Phone','Motorcycle','Travel','Shopping','Education','Personal','Health','Other','Relocation']
export const pay=['FREDI','Eda Dental','Other income']
export const extras=['Bonus','Project','Asset sale','Family','Other extra']
export const budgets={Fuel:4000,Phone:950,Motorcycle:450}
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Tirane'}).format(new Date())
export const month=d=>d.slice(0,7)
export const euro=a=>a.endsWith('EUR')
export const round=x=>Math.round(x*100)/100
export const value=(a,n,r)=>round(euro(a)?n*r:n)
export const target=m=>m>='2027-01'&&m<'2028-03'?50000:0
export const blank=()=>({income:0,pay:0,out:0,saved:0,locked:0,spent:{},fromSpending:0,travelAdded:0,travel:0,closed:false})
const valid=(ok,msg)=>{if(!ok)throw Error(msg)}
const amount=(n,min=0)=>valid(Number.isFinite(n)&&n>=min&&n<=1e9&&round(n)===n,'Enter a valid amount with at most two decimal places.')
export function ledger(rows){
 const b={wallet:{},months:{},fund:0,travel:0,free:0,rate:90.1,voided:new Set(rows.filter(x=>x.type==='Reverse').map(x=>x.ref))}
 for(const [i,x] of rows.entries()){
 if(b.voided.has(i+1))continue
 const {type,date,account,n,category}=x
 const a=b.months[month(date)]??=blank()
 const credit=(key,v)=>{b.wallet[key]=round((b.wallet[key]||0)+v);valid(b.wallet[key]>=0,'Insufficient money in '+key+'. Check the account or transfer first.')}
 const reserve=(v,t)=>{b.fund+=v;b.travel+=t;b.free-=v+t;a.saved+=v;a.travelAdded=round(a.travelAdded+t)}
 if(type==='Opening'){
 b.rate=x.rate
 for(const key of accounts){credit(key,x.balances[key]);b.free+=value(key,x.balances[key],b.rate)}
 b.fund=x.austria;b.travel=x.travel;b.free-=x.austria+x.travel
 }else if(type==='Income'||type==='Extra'){
 credit(account,n);const v=value(account,n,b.rate);b.free+=v;a.income+=v
 if(type==='Income')a.pay+=v
 else reserve(x.austria,x.travel)
 }else if(type==='Expense'){
 credit(account,-n);const v=value(account,n,b.rate)
 a.out+=v;a.spent[category]=round((a.spent[category]||0)+v)
 if(x.source==='Travel'){b.travel-=v;a.travel+=v}
 else if(x.source==='Austria')b.fund-=v
 else {b.free-=v;a.fromSpending=round(a.fromSpending+v)}
 }else if(type==='Transfer'){
 credit(account,-n);credit(x.to,x.received)
 b.free+=value(x.to,x.received,b.rate)-value(account,n,b.rate)
 }else if(type==='Allocate'||type==='Close'){
 reserve(x.austria,x.travel)
 if(type==='Close')a.closed=true
 }else if(type==='Auto lock'){reserve(n,0);a.locked+=n}
 for(const k of ['fund','travel','free']){b[k]=round(b[k]);valid(b[k]>=0,'This would overdraw '+({free:'spending money',fund:'Austria',travel:'travel'})[k]+'. Check your allocation.')}
 for(const k of ['income','pay','out','saved','locked','travel'])a[k]=round(a[k])
 }
 b.total=round(b.fund+b.travel+b.free)
 return b
}
export function status(b,m){
 const a=b.months[m]||blank()
 const due=Math.max(0,round(target(m)-a.locked))
 const essentials=round(Object.entries(budgets).reduce((s,[k,v])=>s+Math.max(0,v-(a.spent[k]||0)),0))
 const hold=a.closed?0:round(essentials+due)
 const other=Object.entries(a.spent).reduce((sum,[k,v])=>sum+(!['Travel','Relocation'].includes(k)?v:0),0)
 const estimate=Math.max(0,round(90000-50000-essentials-other))
 return {a,due,essentials,hold,estimate,safe:Math.max(0,round(b.free-hold))}
}
export function leftover(b,m){
 const {a}=status(b,m)
 const net=round(a.income-a.saved-a.travelAdded-a.fromSpending)
 return Math.max(0,Math.min(b.free,net))
}
export function forecast(b,now=today(),end='2028-03'){
 let base=b.fund,stretch=b.fund,count=0
 for(let i=0;i<20;i++){
 const m=new Date(Date.UTC(2027,i,1)).toISOString().slice(0,7)
 if(m>=end||m<month(now)||b.months[m]?.closed)continue
 const a=b.months[m]||blank()
 const left=Math.max(0,50000-a.locked)
 base+=left;stretch+=left+Math.max(0,15000-Math.max(0,a.saved-a.locked));count++
 }
 return {base,stretch,count}
}
export function pending(b,now=today()){
 const m=month(now),{a,due}=status(b,m)
 if(now.slice(-2)<'11'||!due||a.closed)return 0
 return Math.max(0,round(Math.min(due,b.free,a.pay-a.locked)))
}
export function validate(rows,x,now=today()){
 const b=ledger(rows),{date,type,account,n,category}=x
 valid(typeof date==='string'&&/^\d{4}-\d\d-\d\d$/.test(date)&&date>=(rows[0]?.date||'2026-12-01')&&date<=now&&new Date(date).toISOString().slice(0,10)===date,'Choose a date from the opening count through today.')
 const m=month(date),{a,due}=status(b,m)
 valid(!a.closed,'That month is closed.')
 valid(typeof x.note==='string'&&x.note.length<=160,'Keep the note under 160 characters.')
 valid(['Opening','Income','Extra','Expense','Transfer','Allocate','Close','Reverse'].includes(type),'Invalid entry.')
 valid((rows.length===0)===(type==='Opening'),'Check your opening count first.')
 if(['Opening','Extra','Allocate','Close'].includes(type)){amount(x.austria);amount(x.travel)}
 if(type==='Opening'){
 amount(x.rate,1);valid(x.rate<1000,'Check the rate.')
 for(const k of accounts)amount(x.balances[k])
 }
 if(['Income','Expense','Transfer','Extra'].includes(type)){
 valid(accounts.includes(account),'Choose an account.');amount(n,.01)
 }
 if(type==='Income')valid(pay.includes(category),'Choose an income source.')
 if(type==='Extra')valid(extras.includes(category)&&round(x.austria+x.travel)<=value(account,n,b.rate),'Split only the extra amount you received.')
 if(type==='Expense')valid(categories.includes(category)&&(['Spending','Travel'].includes(x.source)||x.source==='Austria'&&category==='Relocation'),'Austria funds are for relocation only.')
 if(type==='Transfer'){valid(accounts.includes(x.to)&&x.to!==account,'Choose a different account.');amount(x.received,.01);valid(euro(account)!==euro(x.to)||n===x.received,'Same-currency transfers must balance.')}
 if(type==='Allocate')valid(x.austria+x.travel>0,'Enter an allocation.')
 if(type==='Close')valid((m<month(now)||new Date(Date.parse(date)+86400000).toISOString().slice(0,7)!==m)&&(!due||x.acceptShort===true),'Close at month end and acknowledge any shortfall.')
 if(type==='Reverse'){
 const old=rows[x.ref-1]
 valid(Number.isInteger(x.ref)&&old&&['Income','Expense','Extra','Transfer','Allocate'].includes(old.type)&&!b.voided.has(x.ref)&&!b.months[month(old.date)].closed&&x.note.trim(),'Select an open entry and give a reason.')
 }
 const next=ledger([...rows,x])
 if(type==='Reverse')for(const item of Object.values(next.months))valid(item.pay>=item.locked,'That salary already funds a lock.')
 return next
}
