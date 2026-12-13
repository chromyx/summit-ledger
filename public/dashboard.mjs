import {types,costs,tasks,defaults,today,book,check,forecast} from './book.mjs'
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
async function load(){
 await request()
 if(!rows.length)draft=await fetch(location.hostname==='127.0.0.1'?'/preview':'/api/preview').then(r=>r.ok?r.json():null)
 render()
}
function render(){
 b=book(rows.length?rows:draft?[draft]:[])
 if(quote)b.rate=quote.sell;const a=b.months[month]||{income:0,save:0,trip:0,extra:0,spend:0,travel:0,buffer:0}
 const limits={...defaults,...b.limits[month]},goal=22000*b.rate,total=b.cash+b.fund+b.travel+b.reserve
 const entries=rows.map((x,i)=>({...x,id:i+1})).filter(x=>!b.voided.has(x.id))
 const actual=t=>entries.filter(x=>x.date.startsWith(month)&&x.type===t).reduce((s,x)=>s+x.n,0)
 const tabs=['Overview','Budget','Travel','Austria','History']
 app.innerHTML='<header><strong class="logo">'+logo+' Summit</strong><nav>'+tabs.map(t=>btn(t,t,tab===t?'active':'')).join('')+'</nav>'+btn(rows.length?'＋ Add entry':'Set balances',rows.length?'add':'open','primary')+'</header><div class="row"><h1>'+({Overview:'Your money',Budget:'Monthly budget',Travel:'Travel fund',Austria:'Move to Austria',History:'Activity log'}[tab])+'</h1>'+(tab==='Austria'?'<select aria-label="Departure" id="end">'+options(['2028-03','2028-09'],end)+'</select>':'<input aria-label="Budget month" type="month" id="month" min="2026-12" value="'+month+'">')+'</div>'+
 (!rows.length?'<div class="muted row"><span>'+(draft?'Provisional balances · Confirm after Monday’s count.':'Start with what you have today.')+'</span>'+btn('Review balances','open')+'</div>':'')+
 (tab==='Overview'?overview():tab==='Budget'?budget():tab==='Travel'?travel():tab==='Austria'?plan():history())+
 '<footer class="row"><small>'+(location.hostname==='127.0.0.1'?'Local preview · This PC only':'Private ledger')+' · 1 EUR = '+b.rate.toFixed(2)+' ALL · '+(quote?'Iliria 98 via kursikembimit.al · '+quote.date:'Fallback · live quote unavailable')+'</small>'+btn('Update fallback','rate')+(location.hostname==='127.0.0.1'?'':'<form method=post action=/logout><button>Lock</button></form>')+'</footer>'
 if(tab==='Travel'){
 const calc=()=>{const cost=Math.ceil(Math.max(0,+$('#price').value)*Math.max(1,+$('#times').value)*b.rate)
 const spare=78000-cost
 $('#impact').textContent=lek(cost)+' for trips · '+(spare>=0?lek(spare)+' left to save':'Short by '+lek(-spare))+' · '+lek(Math.max(0,cost-b.travel))+' still needed in travel. If repeated monthly from January 2027, March 2028 would be '+eur(b.fund+forecast(b,'2028-03').count*spare)+' including this month if still open, before adjusting for current deposits.'}
 $('#price').oninput=$('#times').oninput=calc;calc()
 }
 function overview(){
 const f=forecast(b,end)
 const incoming=a.income+a.extra+entries.filter(x=>x.date.startsWith(month)&&types[x.type]==='extra'&&x.destination==='Travel').reduce((s,x)=>s+x.n,0)
 const outgoing=a.spend+a.travel+entries.filter(x=>x.date.startsWith(month)&&['course','move'].includes(types[x.type])).reduce((s,x)=>s+x.n,0)
 const cap=Math.max(90000,incoming,outgoing,a.save+a.extra)
 return '<div class="hero">'+art+'<article><div class="row"><b>Austria fund</b><span class="tag">'+(end==='2028-03'?'March':'September')+' 2028</span></div><div class="amount">'+num(b.fund)+' <span>ALL</span></div>'+eur(b.fund)+bar(b.fund,goal)+'<div class="row"><small>'+num(100*b.fund/goal)+'% of €22,000</small><small>'+eur(Math.max(0,goal-b.fund))+' to go</small></div></article></div>'+
 '<div class="cards">'+card('Spendable',b.cash,'After all allocations')+card('Travel',b.travel,'Separate from Austria')+card('German courses',b.reserve,'Reserved until paid')+'</div>'+
 '<div class="grid">'+panel('Cash flow · '+month,[['In',incoming],['Out',outgoing],['Saved for Austria',a.save+a.extra]].map(([t,v])=>'<div class="row"><span>'+t+'</span><b>'+lek(v)+'</b></div>'+bar(v,cap)).join('')+line('Total held today',lek(total))+'<div class="row">'+btn('Income','cash')+btn('Expense','spend')+btn('Bonus','bonus','primary')+btn('Save','save')+'</div>')+
 panel('Departure forecast',line('Base plan',eur(f.base),f.count+' contribution months')+line('Stretch plan',eur(f.stretch),'If all remaining buffer is saved')+'<p class="muted">'+(f.base<goal?lek(Math.ceil(goal-f.base))+' short of €22,000 on the base plan.':'Base plan reaches €22,000.')+' Estimates exclude unconfirmed extras.</p><br>'+btn('See Austria plan','Austria'))+'</div>'
 }

 function budget(){
 const closed=b.closed.has(month)
 const list=names=>names.map(t=>{
 const v=actual(t),l=limits[t]
 return line(t,lek(v)+' / '+num(l),v>l&&types[t]==='spend'?'<span class="warn">Over by '+lek(v-l)+'</span>':'')+bar(v,l)
 }).join('')
 const left=limits['Fredi salary']+limits['Eda salary']-Object.entries(limits).filter(([t])=>types[t]!=='cash').reduce((s,[,v])=>s+v,0)
 return '<div class="muted row"><span>Actual / planned · ALL · '+(left<0?'Overallocated by ':'Unallocated ')+lek(Math.abs(left))+(month==='2026-12'?' · December is for setup. Targets start in January.':'')+'</span>'+(closed?'Closed':btn('Edit budget','budget'))+'</div><div class="grid">'+panel('Income & allocations',list(['Fredi salary','Eda salary','Austria deposit','Travel deposit'])+line('Buffer transferred',lek(a.buffer))+line('Extras to Austria',lek(a.extra)))+panel('Expenses',list(['Phone','Fuel','Food','Motorcycle service','Personal'])+line('Total spent',lek(a.spend))+'<small>Service averages 450 ALL per month, or 5,400 per year. Record actual bills when paid.</small>')+'</div>'+panel('Month end',line('Unused personal budget',lek(Math.max(0,limits.Personal-actual('Personal')-a.buffer)),'Transfer only if the cash is still available.')+'<div class="row">'+(closed?'Month closed':btn('Transfer buffer','buffer')+btn('Close month','close'))+'</div>')
 }
 function travel(){
 let remaining=b.travel
 return '<div class="cards">'+card('Available now',b.travel,eur(b.travel))+card('Added this month',a.trip,'From your cash')+card('Spent this month',a.travel,'Travel only')+'</div>'+panel('Weekend calculator','<label>Trip price in euros<input type="number" min="0" id="price" value="120"></label><label>Trips this month<input type="number" min="1" max="31" id="times" value="1"></label><div class="muted" id="impact"></div><small>Assumes 90,000 ALL salary and 12,000 ALL for living and buffer. No family money assumed.</small>')+panel('Upcoming trips','<div class="row">'+btn('Plan a trip','plan','primary')+btn('Add travel money','trip')+btn('Log expense','travel')+'</div>'+b.plans.sort((a,b)=>a.date.localeCompare(b.date)).map(x=>{
 const spent=entries.filter(e=>e.type==='Travel expense'&&e.trip===x.id).reduce((s,e)=>s+e.n,0)
 remaining-=Math.max(0,x.n-spent)
 return line(esc(x.note),lek(spent)+' / '+lek(x.n),x.date+' · '+(spent>x.n?'Over budget by '+lek(spent-x.n):spent===x.n?'Paid':remaining<0?'Cumulative shortfall '+lek(-remaining):'Covered'))
 }).join('')+'<p class="muted">Plans reserve no real money. Trips are checked in date order against today’s travel balance. A €120 trip needs '+lek(Math.ceil(120*b.rate))+' in this fund.</p>')
 }
 function plan(){
 const f=forecast(b,end),cost=Object.values(costs).reduce((s,n)=>s+n,0),rem=Object.entries(costs).reduce((s,[t,n])=>s+Math.max(0,n*b.rate-(b.paid[t]||0)),0)
 return '<div class="grid">'+panel('Savings outlook',line('Base',eur(f.base),lek(f.base))+line('Stretch',eur(f.stretch),lek(f.stretch))+[22000,25000].map(v=>line('Gap to €'+num(v),eur(Math.max(0,v*b.rate-f.base)),f.count?lek(Math.max(0,Math.ceil((v*b.rate-f.base)/f.count)))+' extra per month':'No months left')).join('')+line('After remaining costs',eur(f.base-rem),'Base less reserves and unpaid estimates')+'<div class="muted">'+f.count+' eligible months from January 2027. Stretch assumes unused personal budgets are saved. No Austrian wages, future sales or bonuses included.</div>')+panel('Expected family help','German courses, IELTS and tuition, plus possible living support. No support is counted until received. Keep the course reserve until payment is confirmed.')+panel('Preparation · '+b.done.size+' / '+tasks.length,tasks.map((t,i)=>'<div class="line"><label><input type="checkbox" data-task="'+i+'" '+(b.done.has(t)?'checked':'')+'>'+t+'</label></div>').join(''))+'</div>'+panel('Provisional costs · €'+num(cost),Object.entries(costs).map(([t,n])=>line(t,'€'+num(n),lek(b.paid[t]||0)+' paid')).join('')+btn('Record relocation payment','move'))+panel('German course reserves',['German B1.1','German B1.2'].map((t,i)=>line(t,lek((i?20000:18500)-(b.paid[t]||0)),'Remaining')).join(''))
 }
 function history(){
 return panel('All dates','<div class="row"><select aria-label="Filter history" id="filter">'+options(['All entries',...Object.keys(types)],filter)+'</select>'+btn('Export JSON','export')+'</div>'+rows.map((x,i)=>{
 if(filter&&filter!=='All entries'&&filter!==x.type)return ''
 const voided=b.voided.has(i+1)
 return line('#'+(i+1)+' · '+x.type+(x.ref?' #'+x.ref:'')+(voided?' · Reversed':''),(x.n?x.type==='Exchange rate'?num(x.n):lek(x.n):'')+(!voided&&!['Preparation','Opening','Correction','Close month'].includes(x.type)?' '+btn('Correct','reverse-'+(i+1)):''),x.date+' · '+esc(x.note))
 }).reverse().join(''))
 }
}
const field=(label,name,value='',type='number',extra='')=>'<label>'+label+'<input required name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>'
const select=(label,name,opts,v)=>'<label>'+label+'<select name="'+name+'">'+options(opts,v)+'</select></label>'
function show(act){
 const start=month===today().slice(0,7)?today():month+'-01'
 const kind=act.split('-')[0]
 const type=kind==='bonus'?'Bonus':Object.keys(types).find(t=>types[t]===kind)
 const d=draft||{fund:0,travel:0,n:0,one:18500,two:20000}
 const note='<label>Note<input name="note" maxlength="160"></label>'
 let title=kind==='buffer'?'Transfer buffer':type||'Add entry',body='',submit='Save entry'
 const amount=field('Amount · ALL','n','','number','min="1" inputmode="numeric"')
 if(kind==='open'){
 title='Opening balances';submit='Confirm balances'
 body='<small>Count cash and bank balances once. Moving existing cash into a bank changes nothing here.</small>'+field('Total held · ALL','n',d.n)+field('Austria fund','fund',d.fund)+field('Travel fund','travel',d.travel)+field('Unpaid B1.1','one',d.one)+field('Unpaid B1.2','two',d.two)+'<div id="left" class="muted"></div><small>Opening balances become a permanent record. Confirm only after counting.</small>'
 }else if(kind==='close'){
 body='<p>Close '+month+'? New transactions for this month will be blocked. Corrections remain visible. No funds will move.</p>';submit='Close '+month
 }else if(kind==='reverse'){
 title='Reverse #'+act.split('-')[1];body='Keep the original and record a reversal. Add the corrected transaction separately.'+field('Reason','note','','text');submit='Record correction'
 }else if(kind==='rate')body=field('Iliria · ALL per euro','n',b.rate,'number','step="0.01"')
 else if(kind==='budget')body=select('Category · '+month,'note',Object.keys(defaults))+field('New monthly amount · ALL','n','','number','min="0"')
 else if(kind==='plan')body=field('Destination or trip','note','','text')+field('Departure','date',today(),'date')+amount
 else{
 body=select('Entry type','type',Object.keys(types).filter(t=>['cash','save','trip','spend','travel','course','extra','move'].includes(types[t])),kind==='buffer'?'Buffer to Austria':type)+field('Date received or spent','date',start,'date','max="'+today()+'"')+amount+'<div id="details"></div>'
 }
 modal.innerHTML='<form><div class="row"><h2>'+title+'</h2><button type="button" aria-label="Cancel" id="cancel">×</button></div>'+body+'<div role="alert" id="error"></div><button class="primary">'+submit+'</button></form>'
 const form=modal.querySelector('form')
 $('#cancel').onclick=()=>modal.close()
 function update(){
 if(kind==='open'){
 const data=new FormData(form)
 const left=+data.get('n')-['one','two','fund','travel'].reduce((s,k)=>s+Number(data.get(k)),0)
 $('#left').textContent='Spendable after allocations · '+lek(left)
 }
 if($('#details')){
 const k=types[form.elements.type.value]
 $('#details').innerHTML='<small>'+({cash:'Adds to spendable cash. Only enter money received since your opening count.',extra:'Only record a bonus once received.',save:'Moves cash into Austria. Saved entries stay in history.',trip:'Moves cash to travel.',spend:'Paid from spendable cash.',travel:'Paid only from travel.',move:'Paid from the Austria fund.',course:'Uses your course reserve once.'}[k])+'</small>'+(k==='move'?select('Cost','note',Object.keys(costs)):note)+(k==='extra'?select('Send to','destination',['Austria','Travel']):'')+(k==='travel'?'<label>Trip<select name="trip"><option value="0">Unplanned</option>'+b.plans.map(p=>'<option value="'+p.id+'">'+esc(p.note)+'</option>').join('')+'</select></label>':'')
 }
 }
 if(kind==='open')form.oninput=update
 if($('#details'))form.elements.type.onchange=update
 update()
 form.onsubmit=async e=>{
 e.preventDefault()
 const data=Object.fromEntries(new FormData(form))
 for(const k of ['n','one','two','fund','travel','trip'])if(k in data)data[k]=Number(data[k])
 const x={date:['budget','close'].includes(kind)?start:today(),type,n:0,note:'',...data}
 if(kind==='reverse')x.ref=Number(act.split('-')[1])
 await save(x)
 }
 modal.showModal()
}
async function save(x){
 if(busy)return
 busy=true
 try{
 check(rows,x)
 await request(x)
 modal.close();render()
 }catch(e){if(modal.open)$('#error').textContent=e.message
 else{render();app.insertAdjacentHTML('afterbegin','<p class="warn">'+esc(e.message)+'</p>');window.scrollTo(0,0)}}
 finally{busy=false}
}
app.onclick=e=>{
 const act=e.target.closest('button')?.dataset.act
 if(!act)return
 if(['Overview','Travel','Budget','History','Austria'].includes(act)){tab=act;render();window.scrollTo(0,0);return}
 if(act==='export'){
 const a=document.createElement('a');a.download='summit-'+today()+'.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);return
 }
 show(!rows.length?'open':act)
}
app.onchange=e=>{if(['times','price'].includes(e.target.id))return;
 const t=e.target
 if(t.id==='month'&&t.value)month=t.value
 if(t.id==='end')end=t.value
 if(t.id==='filter')filter=t.value
 if(t.dataset.task!==undefined){if(!rows.length){render();show('open');return}save({date:today(),type:'Preparation',note:tasks[+t.dataset.task],n:0});return}
 render()
}
function refresh(){if(!busy&&!modal.open)load().catch(()=>{app.innerHTML='<p>Unable to load balances. Check your connection and reload.</p>'})}
window.addEventListener('focus',refresh)
refresh()




async function updateQuote(){
 if(location.hostname==='127.0.0.1')return
 try{const r=await fetch('/api/rate');quote=r.ok?await r.json():null}catch{quote=null}
 if(b&&!modal.open)render()
}
updateQuote();setInterval(updateQuote,1800000)

