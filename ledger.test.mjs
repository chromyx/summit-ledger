import assert from 'node:assert/strict'
import {leftover,accounts,ledger,status,validate,forecast,pending} from './public/ledger.mjs'
import {sync} from './api.mjs'
let date='2026-12-14'
const rows=[],store={all:async()=>[...rows],append:async(i,s)=>{if(i!==rows.length+1)return false;rows.push(JSON.parse(s));return true}}
function add(type,data){
 const x={date,type,note:'',...data};const next=validate(rows,x,date);rows.push(x);return next
}
const [bank,rai,eu,cash,coins]=accounts
let b=add('Opening',{rate:90.1,balances:{[bank]:0,[rai]:500000,[eu]:1000,[cash]:59900,[coins]:0},austria:600000,travel:0})
assert.equal(b.total,650000)
assert.equal(forecast(b,date).base,1300000)
assert.equal(status(b,'2026-12').safe,50000)
assert.equal(add('Transfer',{account:cash,to:rai,n:50000,received:50000}).total,650000)
assert.equal(add('Transfer',{account:eu,to:coins,n:25,received:25}).total,650000)
assert.equal(add('Transfer',{account:rai,to:eu,n:9010,received:100}).free,50000)
assert.throws(()=>add('Expense',{account:rai,n:50,category:'Travel',source:'Austria'}))
date='2027-01-10'
b=add('Income',{account:bank,n:40000,category:'FREDI'})
assert.equal(pending(b,date),0)
date='2027-01-11'
await Promise.all([sync(store,date),sync(store,date)])
assert.equal(ledger(rows).fund,640000)
add('Income',{account:rai,n:50000,category:'Eda Dental'})
await sync(store,date);await sync(store,date)
b=ledger(rows)
assert.equal(b.fund,650000);assert.equal(forecast(b,date).base,1300000)
assert.equal(b.months['2027-01'].locked,50000)
assert.equal(status(b,'2027-01').safe,90000)
add('Expense',{account:bank,n:1500,category:'Fuel',source:'Spending'})
b=add('Extra',{account:rai,n:20000,austria:10000,travel:8000,category:'Bonus'})
assert.equal(b.travel,8000);assert.equal(b.free,90500)
assert.throws(()=>add('Expense',{account:rai,n:8100,source:'Travel',category:'Travel'}))
assert.throws(()=>add('Close',{austria:0,travel:0}))
assert.equal(status(b,'2027-01').estimate,38500)
assert.equal(leftover(b,'2027-01'),40500)
const income=b.months['2027-01'].income
const before=b.wallet[rai]
add('Extra',{account:cash,n:3000,austria:0,travel:0,category:'Bonus'})
b=add('Transfer',{account:cash,to:rai,n:3000,received:3000})
assert.equal(b.months['2027-01'].income,income+3000)
assert.equal(b.wallet[rai],before+3000)
b=add('Expense',{account:rai,n:2000,category:'Food',source:'Spending',note:'Lunch'})
assert.equal(status(b,'2027-01').estimate,36500)
assert.equal(leftover(b,'2027-01'),41500)
date='2027-01-31'
add('Close',{austria:5000,travel:5000})
assert.throws(()=>add('Income',{account:rai,n:100,category:'FREDI'}))
date='2027-02-11'
await sync(store,date)
assert.equal(ledger(rows).fund,665000)
assert.equal(ledger(rows).travel,13000)
console.log('Wallet, transfer, monthly lock, salary, bonus, travel, forecast and close checks passed')

const previous=b=ledger(rows)
b=add('Travel to spending',{n:3000})
assert.equal(b.travel,10000)
assert.equal(b.free,previous.free+3000)
assert.equal(b.fund,previous.fund)
assert.equal(b.total,previous.total)
assert.equal(b.months['2027-02'].income,0)
assert.throws(()=>add('Travel to spending',{n:10001}))
const beforeBills=b.free
for(const [category,n] of [['Phone',950],['Phone',950],['Motorcycle',5200],['Fuel',200]]){
 b=add('Expense',{category,n,account:rai,source:'Spending'})
}
assert.equal(b.free,beforeBills-7300)
assert.equal(status(b,'2027-02').estimate,32700)
console.log('Actual bills and travel reallocation passed')
