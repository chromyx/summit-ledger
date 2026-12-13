import assert from 'node:assert/strict'
import worker from './worker.mjs'
const base='https://test.example'
const env={LEDGER_PASSWORD:crypto.randomUUID(),OPENING:'{"n":10}',ASSETS:{fetch:()=>new Response('signed in')}}
const call=(path,opts={})=>worker.fetch(new Request(base+path,opts),env)
const unlock=password=>call('/unlock',{method:'POST',headers:{Origin:base},body:new URLSearchParams({password})})
assert.equal((await call('/api')).status,401)
assert.equal((await call('/dashboard.mjs')).status,401)
assert.equal((await call('/api/preview')).status,401)
assert.equal((await unlock('wrong')).status,401)
const res=await unlock(env.LEDGER_PASSWORD)
assert.equal(res.status,303)
const cookie=res.headers.get('set-cookie').split(';')[0]
assert.equal(await (await call('/',{headers:{cookie}})).text(),'signed in')
assert.deepEqual(await (await call('/api/preview',{headers:{cookie}})).json(),{n:10})
assert.equal((await call('/api',{headers:{cookie:cookie.slice(0,-4)+'foo='}})).status,401)
assert.equal((await call('/api',{method:'POST',headers:{cookie,Origin:'https://other.example'}})).status,403)
console.log('Access checks passed')
const page=await call('/')
assert.equal(page.headers.get('referrer-policy'),'same-origin')
assert.equal((await call('/unlock',{method:'POST',headers:{Origin:'https://other.example'}})).status,403)
assert.equal((await call('/unlock',{method:'POST',headers:{Origin:'null'}})).status,403)
