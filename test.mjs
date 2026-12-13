import assert from 'node:assert/strict'
import {book,check,forecast,today} from './public/book.mjs'
const rows=[]
function add(type,n=0,data={}){
 const x={date:today(),type,n,note:'',...data}
 const b=check(rows,x);rows.push(x);return b
}
let b=add('Opening',150000,{fund:111500,one:18500,two:20000,travel:0})
assert.equal(b.cash,0)
assert.deepEqual(forecast(b,'2028-03','2026-12'),{base:1091500,stretch:1162900,count:14})
assert.throws(()=>add('Travel expense',1))
assert.throws(()=>add('Austria deposit',1))
assert.equal(add('German B1.1',18500).fund,111500)
assert.throws(()=>add('German B1.1',1))
add('Fredi salary',40000)
add('Austria deposit',30000)
add('Travel deposit',8000)
assert.equal(add('Travel expense',3000).travel,5000)
assert.equal(add('Phone',950).cash,1050)
assert.equal(add('Correction',0,{ref:7,note:'error'}).cash,2000)
assert.throws(()=>add('Correction',0,{ref:7,note:'duplicate'}))
assert.equal(add('Bonus',1000).fund,142500)
add('Close month')
assert.throws(()=>add('Food',1))
assert.equal(book(rows).cash,2000)
console.log('Ledger checks passed')
