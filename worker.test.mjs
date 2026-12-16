import assert from 'node:assert/strict'
import worker from './worker.mjs'
const base='https://test.example'
const env={LEDGER_PASSWORD:crypto.randomUUID(),SUMMIT_OPENING:'{"all":800,"eur":100}',DB:{prepare:()=>({all:()=>({results:[]})})},ASSETS:{fetch:()=>new Response('signed in')}}
const call=(path,opts={})=>worker.fetch(new Request(base+path,opts),env)
const unlock=password=>call('/unlock',{method:'POST',headers:{Origin:base},body:new URLSearchParams({password})})
assert.equal((await call('/api')).status,401)
assert.equal((await call('/dashboard.mjs')).status,401)
assert.equal((await call('/ocr/worker.min.js')).status,401)
assert.equal((await unlock('wrong')).headers.get('location'),'/?retry=password')
const res=await unlock(env.LEDGER_PASSWORD)
assert.equal(res.status,303)
const cookie=res.headers.get('set-cookie').split(';')[0]
assert.equal(await (await call('/',{headers:{cookie}})).text(),'signed in')
assert.deepEqual(await (await call('/api',{headers:{cookie,'X-Summit':'1'}})).json(),{rows:[],opening:{all:800,eur:100}})
assert.equal((await call('/api',{headers:{cookie:cookie.slice(0,-4)+'foo='}})).status,401)
assert.equal((await call('/api',{method:'POST',headers:{cookie,Origin:'https://other.example'}})).status,403)
console.log('Access checks passed')
const page=await call('/')
assert.equal(page.headers.get('referrer-policy'),'same-origin')
for(const Origin of ['https://other.example','null']){
 const refused=await call('/unlock',{method:'POST',headers:{Origin},body:new URLSearchParams({password:env.LEDGER_PASSWORD})})
 assert.equal(refused.status,303)
 assert.equal(refused.headers.get('location'),'/?retry=form')
 assert.equal(refused.headers.has('set-cookie'),false)
}
assert.equal((await call('/unlock')).headers.get('location'),'/')
assert.match(await (await call('/?retry=password')).text(),/Incorrect password/)
assert.match(await (await call('/?retry=form')).text(),/sign in again/)
console.log('Retry checks passed')
