import {accounts,categories,pay,extras,leftover,today,month as ym,euro,value,round,target,ledger,status,forecast,validate} from './ledger.mjs'
const $=s=>document.querySelector(s),app=$('#app'),modal=$('#modal')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num=n=>n.toLocaleString('en-US',{maximumFractionDigits:2}),lek=n=>num(n)+' ALL',eur=n=>'€'+(n/b.rate).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
let quote=null;let rows=[],b,tab='Overview',month=today().slice(0,7),end='2028-03',draft,filter='',busy=false
const btn=(label,act,cls='')=>'<button class="'+cls+'" data-act="'+act+'">'+label+'</button>'
const line=(label,value,sub='')=>'<div class="line"><span>'+label+'<small>'+sub+'</small></span><b>'+value+'</b></div>'
const panel=(title,body)=>'<section><h2>'+title+'</h2>'+body+'</section>'
const bar=(x,y)=>'<div class="track"><div style="width:'+Math.min(100,x/(y||1)*100)+'%"></div></div>'
const card=(title,value,desc)=>'<section><span>'+title+'</span><b>'+lek(value)+'</b><small>'+desc+'</small></section>'
const options=(list,v)=>list.map(t=>'<option '+(v===t?'selected':'')+'>'+esc(t)+'</option>').join('')
const logo='<svg width="36" height="36" viewBox="0 0 40 40"><rect width="40" height="40" rx="12" fill="#125746"/><path d="M6 29L18 9L23 18L26 14L35 29H29L26 24L23 29L18 19L12 29Z" fill="#c4f8be"/></svg>'
const art=`<svg viewBox="0 0 680 285" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#809fa7"/><stop offset=".58" stop-color="#ffdaa8"/></linearGradient>
<linearGradient id="shade"><stop stop-color="#093e38"/><stop offset=".62" stop-color="#093e38" stop-opacity="0"/></linearGradient>
<path id="pine" d="M0 0l-6 17h3l-7 13h5l-9 16h28L5 30h5L3 17h3Z"/></defs>
<path fill="url(#sky)" d="M0 0H680V285H0Z"/><circle cx="505" cy="88" r="47" fill="#fff1be"/>
<path fill="#839898" d="M0 170L200 90L302 164L412 111L473 145L594 71L674 122L680 116V285H0"/>
<path fill="#426771" d="M0 220L250 156L303 105L324 109L385 38L418 80L434 78L532 182L624 101L680 134V285H0"/>
<path fill="#fff3d8" d="M256 150L303 105L324 109L385 38L418 80L434 78L486 134L441 103L449 126L403 88L413 121L384 74L372 106L361 91L333 134L309 119Z"/>
<path fill="#244c53" d="M385 38L354 123L322 140L301 172L407 143L444 170L483 153L576 204L680 133V285H0V191L220 120L286 152Z"/>
<path fill="#558984" d="M208 195L430 186L680 196V285H0"/><path fill="#afcbc1" d="M398 200L568 202L444 204ZM317 218L497 220L390 223Z"/>
<g fill="#123f3c"><path d="M0 146L339 203L487 251L680 184V285H0"/>${Array.from({length:40},(_,i)=>'<use href="#pine" transform="translate('+(400+i*8)+' '+(250-Math.abs(i-10)*2-((i*7)%19)) +') scale(.67)"/>').join('')}</g>
<g fill="#092f2e">${[490,510,535,559,598,630,657,679].map((x,i)=>'<use href="#pine" transform="translate('+x+' '+(255-i*15-(i%3)*13)+') scale('+(1+i*.3)+')"/>').join('')}</g>
<path fill="url(#shade)" d="M0 0H680V285H0Z"/></svg>`
async function request(entry){
 const r=await fetch('/api',{headers:{'X-Summit':'1','Content-Type':'application/json'},method:entry?'POST':'GET',body:entry?JSON.stringify({version:rows.length,entry}):undefined})
 if(r.status===401){location.reload();throw Error('Unlock Summit again.')}
 const data=await r.json()
 if(!r.ok)throw Error(data)
 rows=data
}
const local=location.hostname==='127.0.0.1'
const native=(key,n)=>euro(key)?'€'+num(n):lek(n)
const tabs=['Overview','Accounts','Austria','History']
const title=m=>new Date(m+'-01T12:00:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'})
const money=x=>x.type==='Opening'?lek(Object.entries(x.balances).reduce((s,[k,v])=>s+value(k,v,x.rate),0)):x.account?native(x.account,x.n):lek(x.n??round((x.austria||0)+(x.travel||0)))
let revision=0
async function load(){
 if(busy||modal.open)return
 const token=++revision
 try{
 const r=await fetch('/api',{headers:{'X-Summit':'1'}})
 if(r.status===401)return location.reload()
 if(!r.ok)throw Error()
 const data=await r.json()
 if(!data.length)draft=await fetch(local?'/preview':'/api/preview').then(r=>r.json())
 if(token!==revision||busy||modal.open)return
 rows=data;render()
 }catch{app.innerHTML='<p>Could not load your ledger. Check your connection.</p>'+btn('Retry','retry')}
}
function render(){
 b=ledger(rows)
 const setup=!rows.length
 if(setup){b.fund=draft.fund;b.total=draft.n;b.free=round(b.total-b.fund)}
 const m=ym(today()),live=status(b,m),{a,due,estimate}=status(b,month)
 const rate=quote?.sell||b.rate
 const euros=n=>'€'+num(round(n/rate))
 const f=forecast(b,today(),end)
 const start=setup?'<div class="muted row"><span>Provisional · '+lek(b.total)+' total. Confirm your account split before logging.</span>'+btn('Count accounts','Opening','primary')+'</div>':''
 const quick='<div class="quick">'+btn('− Expense','Expense','primary')+btn('+ Income','Income')+btn('+ Bonus','Extra')+btn('Set aside','Allocate')+'</div><div class="quick cashActions">'+btn('Cash received','CashBonus')+btn('Deposit cash','Deposit')+'</div>'
 const head='<header><strong class="logo">'+logo+' Summit</strong><nav>'+tabs.map(t=>btn(t,t,t===tab?'active':'')).join('')+'</nav>'+(local?'Preview':'<form action="/logout" method="post"><button>Lock</button></form>')+'</header>'
 const home=()=>{
 const cap=Math.max(90000,a.income,a.out,a.saved)
 return '<div class="hero">'+art+'<article><b>Safe to spend today</b><div class="amount">'+num(live.safe)+' <span>ALL</span></div><small>'+euros(live.safe)+' · Spending balance '+lek(b.free)+'</small>'+bar(live.safe,b.free)+'<small>'+(live.hold?lek(live.hold)+' pending for Austria':'No pending Austria lock')+'</small></article></div>'+quick+
 '<div class="cards">'+card('Austria · March 2028',forecast(b).base,euros(forecast(b).base)+' projected at 50,000 / month')+card('Protected today',b.fund,euros(b.fund)+' in Austria savings')+card('Travel fund',b.travel,euros(b.travel)+' · Rolls over each month')+'</div>'+
 '<div class="grid">'+panel('Cash flow · '+title(month),[['Money in',a.income],['Money out',a.out],['Saved for Austria',a.saved]].map(([k,v])=>'<div class="row"><span>'+k+'</span><b>'+lek(v)+'</b></div>'+bar(v,cap)).join('')+line('Monthly lock',lek(a.locked),target(month)?lek(due)+' remaining · 11th, Tirana time':'Starts January 2027')+(a.closed?'<span class="tag">Closed</span>':btn('Close month','Close')))+
 panel('Savings plan',line('Austria each month',lek(50000),'From January · locks on the 11th')+(target(month)?line('Travel estimate',lek(estimate),'90,000 pay less 50,000 savings and actual non-trip spending.'):line('December pay remaining',lek(0),'Monthly savings start in January 2027.'))+line('Added to travel',lek(a.travelAdded))+line('Back to spending',lek(a.returned||0))+line('Travel spent',lek(a.spent.Travel||0))+line('Other spending',lek(round(a.out-(a.spent.Travel||0)-(a.spent.Relocation||0))))+btn('Move travel to spending','Travel to spending'))+'</div>'+
 panel('Recent entries',history(4))
 }
 function history(limit){
 let list=rows.map((x,i)=>({...x,id:i+1})).filter(x=>ym(x.date)===month).reverse()
 if(limit)list=list.slice(0,limit)
 return list.map(x=>{
 const reversed=b.voided.has(x.id)
 const detail=[x.date,x.account,x.to&&'to '+x.to+' · '+native(x.to,x.received),x.source,x.note,x.ref&&'#'+x.ref].filter(Boolean).map(esc).join(' · ')
 const split=['Extra','Close','Allocate','Opening'].includes(x.type)?'<br>Austria '+lek(x.austria)+' · Travel '+lek(x.travel):''
 return line('#'+x.id+' '+esc(x.category||x.type)+(reversed?' · reversed':''),(x.type==='Reverse'?'':money(x))+(!limit&&!reversed&&!a.closed&&['Expense','Extra','Income','Allocate','Transfer','Travel to spending'].includes(x.type)?'<br>'+btn('Correct','Reverse-'+x.id):''),detail+split)
 }).join('')||'<small>No entries this month.</small>'
 }
 const accountsPage=()=>panel('Where your money is',accounts.map(k=>line(k,setup?'Pending':native(k,b.wallet[k]))).join('')+line('Total at book rate',lek(b.total),'1 EUR = '+b.rate.toFixed(2)+' ALL')+'<div class="row">'+btn('Transfer / deposit','Transfer','primary')+btn('Check balances','Check')+'</div>')+panel('How it is allocated',line('Austria',lek(b.fund))+line('Travel',lek(b.travel))+line('Spending & bills',lek(b.free))+'<small>Allocations stay in the same accounts. A cash deposit moves funds between accounts once.</small>')
 const plan=()=>'<div class="row muted">Departure<select id="end" aria-label="Departure">'+options(['2028-03','2028-09'],end)+'</select></div>'+panel('Austria readiness',line('Protected now',euros(b.fund),lek(b.fund))+bar(b.fund,22000*rate)+line('At 50,000 / month',euros(f.base),f.count+' open contribution months')+line('At 65,000 / month',euros(f.stretch),'Includes 15,000 extra each month if saved')+line('Base gap to €22,000',euros(Math.max(0,22000*rate-f.base)))+'<p class="muted">No future bonuses or family cash counted. Parents cover German courses. IELTS, tuition and living support remain estimates.</p>')+
 panel('Weekend calculator','<label>Trip cost in euros<input id="price" type="number" min="0" value="120"></label><div id="impact"></div>'+btn('Log travel','Trip'))+
 panel('Moving estimates',line('Documents and permit','€700')+line('IELTS and first tuition','€1,223')+line('Flight and freight','€1,000')+line('Housing and setup','€2,100')+line('Total estimate','€5,023','Before any family support. No emergency allocation.'))
 app.innerHTML=head+'<div class="row"><h1>'+({Overview:'Your money',Accounts:'Accounts',Austria:'Moving to Austria',History:'Activity'}[tab])+'</h1>'+(['Overview','History'].includes(tab)?'<input id="month" type="month" min="2026-12" max="'+m+'" value="'+month+'" aria-label="Reporting month">':'')+'</div>'+start+
 (tab==='Overview'?home():tab==='Accounts'?accountsPage():tab==='Austria'?plan():panel(title(month),history()+btn('Export ledger','Export')))+
 '<footer><small>1 EUR = '+rate.toFixed(2)+' ALL · '+(quote?'Iliria 98 via kursikembimit.al · '+esc(quote.date):'Book rate · live quote unavailable')+'</small></footer>'
 if($('#price')){
 const calc=()=>{const cost=Math.ceil(Math.max(0,Number($('#price').value))*rate)
 $('#impact').innerHTML=line('Trip cost',lek(cost))+line('After trip',lek(round(b.travel+live.safe-cost)),'Travel plus safe spending. A negative amount is a shortfall.')}
 $('#price').oninput=calc;calc()
 }
}
const input=(label,name,v='',type='number')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(v)+'" '+(type==='number'?'min="0" step="0.01" inputmode="decimal" required':type==='date'?'required max="'+today()+'"':'maxlength="160"')+'></label>'
const choose=(label,name,list,v)=>'<label>'+label+'<select name="'+name+'">'+options(list,v)+'</select></label>'
function openForm(action){
 const [kind,id]=action.split('-'),type=kind==='CashBonus'?'Extra':kind==='Deposit'?'Transfer':kind==='Trip'?'Expense':kind
 const pick=(name,v)=>choose(name==='to'?'To':'Account',name,accounts,v)
 const alloc=(n=0,t=0)=>input('Austria · ALL','austria',n)+input('Travel · ALL','travel',t)
 let body='',heading=type
 if(type==='Opening'||type==='Check'){
 const opening=type==='Opening'
 heading=opening?'Confirm opening count':'Balance check'
 body='<small>Enter each account in its own currency. '+(opening?'Your estimated total is '+lek(draft.n)+'.':'This check leaves your ledger unchanged.')+'</small>'+accounts.map((k,i)=>input(k,'bal'+i,opening?0:b.wallet[k])).join('')+(opening?input('Book rate · ALL per euro','rate',90.1)+alloc(draft.fund):'')
 }else if(type==='Close'){
 const {a,due}=status(b,month)
 heading='Close '+title(month)
 body=line('Income',lek(a.income))+line('Expenses',lek(a.out))+line('Austria saved',lek(a.saved))+line('Available balance now',lek(b.free))+'<small>Unallocated income from this month defaults to travel. Adjust before closing. Closing freezes this month.</small>'+alloc(0,leftover(b,month))+(due?'<label class="ack"><input name="acceptShort" type="checkbox" required> Close with a '+lek(due)+' shortfall</label>':'')
 }else if(type==='Reverse'){
 heading='Reverse entry #'+id;body='<p>Keep the original visible, undo its effect and add a corrected entry separately.</p>'
 }else if(type==='Travel to spending'){
 body=line('Travel available',lek(b.travel))+input('Move to spending · ALL','n')
 }else if(type==='Allocate'){
 heading='Set aside extra money';body=line('Spending balance',lek(b.free),'Extra allocations are separate from the monthly lock.')+alloc()
 }else{
 if(type==='Income')body=choose('Received from','category',pay)+'<small>FREDI · 40,000 ALL to BKT. Eda · 50,000 ALL. Record only the amount received.</small>'
 if(type==='Expense')body=choose('Category','category',categories,kind==='Trip'?'Travel':'Food')
 if(type==='Extra'){heading=kind==='CashBonus'?'Cash received':'Bonus or extra income';body=choose('Source','category',extras)}
 if(kind==='Deposit')heading='Deposit cash'
 body+=input('Amount · account currency','n')+(['CashBonus','Deposit'].includes(kind)?choose('Cash received / held','account',accounts.slice(3)):pick('account',type==='Income'?accounts[0]:type==='Transfer'?accounts[3]:accounts[1]))
 if(type==='Transfer')body+=(kind==='Deposit'?choose('Deposit into','to',accounts.slice(0,3),accounts[1]):pick('to',accounts[1]))+'<div id="exchange"></div>'
 if(type==='Expense')body+='<div id="source"></div>'
 if(type==='Extra')body+=choose('Allocate to','destination',['Spending','Travel','Austria','Split'])+'<div id="split" hidden><small>Split in ALL. The remainder stays in spending.</small>'+alloc()+'</div>'
 body+=input('Date','date',today(),'date')
 }
 if(!['Opening','Check'].includes(type))body+=input(type==='Reverse'?'Reason':type==='Expense'?'What did you pay for?':'Note (optional)','note','','text')
 modal.innerHTML='<form><div class="row"><h2>'+heading+'</h2><button type="button" id="cancel" aria-label="Cancel">×</button></div>'+body+'<div class="muted" id="summary"></div><div id="error" role="alert"></div><button class="primary">'+({Opening:'Confirm opening balances',Check:'Done',Close:'Close month',Reverse:'Confirm reversal'}[type]||'Save entry')+'</button></form>'
 const form=modal.querySelector('form'),el=form.elements
 $('#cancel').onclick=()=>modal.close()
 function controls(){
 if(type==='Transfer')$('#exchange').innerHTML=euro(el.account.value)!==euro(el.to.value)?input('Actual amount received · destination currency','received'):''
 if(type==='Expense'){
 const cat=el.category.value
 $('#source').innerHTML=choose('Pay from','source',cat==='Relocation'?['Austria','Spending']:cat==='Travel'?['Travel','Spending']:['Spending'],cat==='Travel'&&b.travel===0?'Spending':undefined)
 }
 }
 function collect(){
 const x={date:today(),type,note:'',...Object.fromEntries(new FormData(form))}
 for(const key of ['n','austria','travel','rate','received'])if(key in x)x[key]=Number(x[key])
 if(type==='Opening'||type==='Check'){
 x.balances={};accounts.forEach((k,i)=>{x.balances[k]=Number(x['bal'+i]);delete x['bal'+i]})
 }
 if(type==='Extra'){
 const total=value(x.account,x.n,b.rate)
 if(x.destination!=='Split'){x.travel=x.destination==='Travel'?total:0;x.austria=x.destination==='Austria'?total:0}
 delete x.destination
 }
 if(type==='Transfer'&&!el.received)x.received=x.n
 if(type==='Reverse')x.ref=Number(id)
 if(type==='Close'){x.date=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10);x.acceptShort=!!el.acceptShort?.checked}
 return x
 }
 function summary(){
 const x=collect(),v=x.account?value(x.account,x.n,b.rate):0
 let msg=''
 if(x.balances){
 const total=round(accounts.reduce((s,k)=>s+value(k,x.balances[k],x.rate||b.rate),0))
 msg='Counted '+lek(total)+' · Difference '+lek(round(total-b.total))
 if(type==='Opening')msg+=' · Left for spending '+lek(round(total-x.austria-x.travel))
 else msg+=accounts.map(k=>'<br>'+k+' · '+native(k,round(x.balances[k]-b.wallet[k]))).join('')
 }else if('austria' in x)msg='Left for spending · '+lek(round((type==='Extra'?v:b.free)-x.austria-x.travel))
 else if(type==='Travel to spending')msg='Travel left '+lek(round(b.travel-x.n))+' · Spending balance '+lek(round(b.free+x.n))
 else if(type==='Transfer')msg='Bank and cash balances change. Income stays the same.'+(el.received?' Conversion difference · '+lek(round(value(x.to,x.received,b.rate)-v)):'')
 else if(type==='Expense')msg='Account · '+native(x.account,b.wallet[x.account])+' · '+x.source+' left after entry '+lek(round((x.source==='Travel'?b.travel:x.source==='Austria'?b.fund:b.free)-v))
 else if(x.account)msg='Account balance · '+native(x.account,b.wallet[x.account])+' · Entry '+lek(v)
 $('#summary').innerHTML=msg;$('#summary').hidden=!msg
 }
 controls();summary()
 form.oninput=summary
 form.onchange=e=>{
 if(type==='Extra'){
 const hidden=el.destination.value!=='Split'
 $('#split').hidden=hidden;el.austria.disabled=hidden;el.travel.disabled=hidden
 }
 if(e.target.name==='category'&&type==='Income')el.account.value=el.category.value==='FREDI'?accounts[0]:accounts[1]
 if(kind==='Deposit'&&e.target.name==='account')el.to.value=euro(el.account.value)?accounts[2]:accounts[1]
 if(e.target.name==='category'||type==='Transfer'&&['account','to'].includes(e.target.name))controls()
 summary()
 }
 form.onsubmit=async e=>{
 e.preventDefault()
 if(busy)return
 if(type==='Check'){modal.close();return}
 const x=collect()
 busy=true;revision++
 try{
 validate(rows,x);await request(x)
 month=ym(x.date);modal.close();render()
 }catch(err){$('#error').textContent=err.message}
 finally{busy=false}
 }
 modal.showModal()
}
app.onclick=e=>{
 const act=e.target.closest('button')?.dataset.act
 if(!act)return
 if(act==='retry')return load()
 if(tabs.includes(act)){tab=act;render();window.scrollTo(0,0);return}
 if(act==='Export'){
 const a=document.createElement('a');a.download='summit-'+today()+'.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);return
 }
 openForm(rows.length?act:'Opening')
}
app.onchange=e=>{if(e.target.id==='month'&&e.target.value){month=e.target.value;render()}if(e.target.id==='end'){end=e.target.value;render()}}
async function updateQuote(){
 if(local)return
 try{const r=await fetch('/api/rate');quote=r.ok?await r.json():null}catch{quote=null}
 if(b&&!modal.open)render()
}
load();updateQuote();setInterval(updateQuote,1800000)
window.addEventListener('focus',load)
setInterval(()=>{if(!document.hidden&&!$('#price'))load()},60000)
