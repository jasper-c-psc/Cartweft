import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
Object.assign(process.env,{UI_TEST:'1',MAX_PER_SKU:'2',CHECKOUT_RATE:'8',TURNSTILE_SITE_KEY:'',TURNSTILE_SECRET:''})
const {request}=await import('./server.test.js')
const {WaitingRoom,rooms}=await import('./traffic.js')
async function setup(slug,stock){
 const {token}=JSON.parse((await request('/api/create?store='+slug,{name:slug})).raw)
 const product={sku:'bag',price:9000,name:'Bag',stock,image:'data:image/jpeg;base64,/9j/2Q=='}
 assert.equal((await request('/api/products',{products:[product]},token)).status,200)
 assert.equal((await request('/api/publish',{},token)).status,200)
 return token
}
const order=i=>({requestId:i.toString(16).padStart(32,'0'),email:'person'+i+'@example.org',items:[{sku:'bag',qty:1,price:9000}]})
test('100 concurrent buyers for 17 units, FIFO batches, no oversell or duplicate orders',async()=>{
 const owner=await setup('sale',17)
 const path='/api/order?store=sale'
 let buyers=Array.from({length:100},(_,i)=>i),sold=[],lost=0
 for(let round=0;buyers.length&&round<20;round++){
 if(round)rooms.get('sale').window=0 // advance the admission window without sleeping
 const responses=await Promise.all(buyers.map(i=>request(path,order(i),null,null,'buyer-'+i)))
 const waiting=[]
 responses.forEach(({status,raw},idx)=>{
 const r=JSON.parse(raw)
 if(status===200)sold.push(buyers[idx])
 else if(status===202){assert.ok(r.position>0);waiting.push(buyers[idx])}
 else{assert.equal(status,400);assert.match(r.error,/stock/);lost++}
 })
 if(!round)assert.equal(waiting.length,92)
 buyers=waiting
 }
 assert.equal(lost,83)
 assert.deepEqual(sold,Array.from({length:17},(_,i)=>i))
 const replay=await Promise.all(Array.from({length:10},()=>request(path,order(0))))
 assert.ok(replay.every(r=>JSON.parse(r.raw).id===1))
 assert.equal((await request(path,{...order(0),email:'new@example.org'})).status,409)
 const store=JSON.parse((await request('/api/admin',null,owner)).raw)
 assert.equal(store.orders.length,17)
 assert.equal(store.products[0].stock,0)
 assert.equal(store.live.products[0].stock,0)
})
test('bounded queue, expiry and admission slots',()=>{
 const q=new WaitingRoom(1,2)
 assert.ok(q.enter('a',1).admit)
 assert.equal(q.enter('b',2).position,1)
 assert.equal(q.enter('c',3).position,2)
 assert.ok(q.enter('d',4).full)
 q.inFlight--
 assert.equal(q.enter('c',1100).position,2)
 assert.ok(q.enter('b',1100).admit)
 q.inFlight--
 assert.ok(q.enter('d',25000).admit)
})
test('limits, origin checks, duplicate SKU cap and payload boundaries',async()=>{
 await setup('caps',10)
 const path='/api/order?store=caps'
 const b=order(123)
 b.items.push(...b.items,...b.items)
 assert.match((await request(path,b)).raw,/Purchase limit/)
 assert.equal((await request(path,{...b,website:'test'})).status,400)
 assert.equal((await request(path,{...b,note:'x'.repeat(33000)})).status,413)
 assert.equal((await request(path,b,null,null,'peer',{'sec-fetch-site':'cross-site'})).status,403)
 for(let i=0;i<10;i++)assert.equal((await request('/api/login',{},null,null,'ip')).status,401)
 const blocked=await request('/api/login',{},null,null,'ip')
 assert.equal(blocked.status,429)
 assert.equal(blocked.headers['retry-after'],'60')
})
test('compressed assets, revalidation and fresh catalogue after sale and closure',async()=>{
 const token=await setup('cache',5)
 const asset=await request('/app.js',null,null,null,'image',{'accept-encoding':'gzip'})
 assert.ok(gunzipSync(asset.raw).length>asset.raw.length)
 assert.equal((await request('/app.js',null,null,null,'image',{'accept-encoding':'gzip','if-none-match':asset.headers.etag})).status,304)
 const path='/api/shop?store=cache'
 const product=JSON.parse((await request(path)).raw).products[0]
 assert.match(product.image,/^\/media\/cache\//)
 assert.equal((await request(product.image)).headers['content-type'],'image/jpeg')
 assert.equal((await request('/api/order?store=cache',order(99))).status,200)
 assert.equal(JSON.parse((await request(path)).raw).products[0].stock,4)
 await request('/api/close',{},token)
 assert.equal((await request(path)).status,404)
 assert.equal((await request(product.image)).status,404)
})
test('cookie is separate from permanent owner key and logout revokes it',async()=>{
 const r=await request('/api/create?store=login',{name:'Login'})
 const cookie=r.headers['set-cookie'].split(';')[0]
 assert.equal(cookie.includes(JSON.parse(r.raw).token),false)
 assert.equal((await request('/api/admin',null,null,cookie)).status,200)
 await request('/api/logout',{},null,cookie)
 assert.equal((await request('/api/admin',null,null,cookie)).status,401)
 const login=await request('/api/login',{},JSON.parse(r.raw).token)
 assert.equal(login.status,200)
 assert.notEqual(cookie,login.headers['set-cookie'].split(';')[0])
})
test('Turnstile rejects missing responses and verifies the site and action before queue reuse',async t=>{
 process.env.TURNSTILE_SITE_KEY='mock'
 process.env.TURNSTILE_SECRET='mock-secret'
 process.env.PUBLIC_ORIGIN='https://store.example.org'
 const prev=globalThis.fetch
 t.after(()=>{globalThis.fetch=prev;delete process.env.TURNSTILE_SITE_KEY;delete process.env.TURNSTILE_SECRET;delete process.env.PUBLIC_ORIGIN})
 const {passedChallenge}=await import('./traffic.js?test')
 assert.equal(await passedChallenge('one','','checkout'),false)
 let calls=0
 globalThis.fetch=async()=>{calls++;return Response.json({success:true,action:'checkout',hostname:'store.example.org'})}
 assert.equal(await passedChallenge('one','response','register'),false)
 assert.equal(await passedChallenge('one','response','checkout'),true)
 assert.equal(await passedChallenge('one','response','checkout'),true)
 assert.equal(calls,2)
})
