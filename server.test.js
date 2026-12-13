import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
Object.assign(process.env,{NODE_ENV:'test',DB:':memory:',MODE:'cloud',SUPPORT_KEY:'operator'})
const {server}=await import('./server.js')
let serial=0
export function request(url,body,key,cookie,ip='test-'+(++serial),extra={}){
 if(url.startsWith('/api/order?')&&body&&!body.requestId)body={...body,requestId:crypto.randomUUID().replaceAll('-','')}
 return new Promise(resolve=>{
 const req=Object.assign(Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]),{url,socket:{remoteAddress:ip},method:body?'POST':'GET',headers:{'content-type':'application/json',authorization:key?'Bearer '+key:'',cookie,...extra}})
 const headers={}
 server.emit('request',req,{statusCode:200,setHeader(k,v){headers[k.toLowerCase()]=v},end(raw){resolve({status:this.statusCode,headers,raw})}})
 })
}
async function call(path,body,key,status=200){
 const r=await request('/api/'+path,body,key)
 assert.equal(r.status,status,r.raw)
 return JSON.parse(r.raw)
}
if(!process.env.UI_TEST)test('cloud shops, migration, order integrity, permissions and support',async()=>{
 const {token:a}=await call('create?store=one',{name:'One'})
 const {token:b}=await call('create?store=two',{name:'Two'})
 await call('create?store=one',{name:'Three'},null,400)
 await call('admin',null,null,401)
 const p={sku:'A',name:'Bag',price:5999,stock:2}
 await call('products',{products:[p]},a)
 await call('publish',{},a)
 await call('products',{products:[p,{...p,stock:-1}]},a,400)
 assert.equal((await call('admin',null,b)).products.length,0)
 const order={email:'buyer@example.com',items:[{...p,qty:2}]}
 await call('order?store=one',{...order,items:[{...p,qty:1,price:1}]},null,400)
 assert.equal((await call('order?store=one',order)).total,11998)
 await call('order?store=one',order,null,400)
 const shop=await call('shop?store=one')
 assert.equal(shop.products[0].stock,0)
 assert.equal(shop.orders,undefined)
 await call('fulfill',{id:1},b,400)
 await call('fulfill',{id:1},a)
 await call('ticket',{kind:'Migration',message:'Help'},a)
 await call('support',null,b,403)
 await call('support?store=one',{id:1,reply:'Ready'},'operator')
 assert.equal((await call('admin',null,a)).tickets[0].reply,'Ready')
})

import {github} from './github.js'
if(!process.env.UI_TEST)test('private drafts, storefront releases, delivery, closure and reopening',async()=>{
 const {token}=await call('create?store=hk',{name:'茶室'})
 const item={sku:'T',price:1000,name:'茶',stock:3,category:'飲品',description:'綠茶'}
 const order={email:'test@example.com',items:[{...item,qty:1}],method:'delivery',address:'Kowloon',shipping:2500}
 await call('publish',{},token,400)
 await call('products',{products:[item]},token)
 await call('settings',{name:'茶室',intro:'歡迎',layout:'List',theme:'Ember',whatsapp:'85212345678',shipping:2500},token)
 await call('shop?store=hk',null,null,404)
 await call('order?store=hk',order,null,404)
 await call('publish',{},token)
 await call('products',{products:[{...item,name:'new',price:5000}]},token)
 const shop=await call('shop?store=hk')
 assert.equal(shop.products[0].name,'茶')
 assert.equal(shop.theme,'Ember')
 assert.equal(shop.products[0].category,'飲品')
 await call('order?store=hk',{...order,shipping:0},null,400)
 await call('order?store=hk',{...order,address:''},null,400)
 const result=await call('order?store=hk',order)
 assert.equal(result.total,3500)
 const d=await call('admin',null,token)
 assert.equal(d.products[0].stock,2)
 assert.equal(d.orders[0].address,'Kowloon')
 await call('close',{},token)
 await call('shop?store=hk',null,null,404)
 await call('order?store=hk',order,null,404)
 await call('publish',{},token)
 const current=await call('shop?store=hk')
 assert.equal(current.products[0].price,5000)
 assert.equal(current.products[0].stock,2)
 assert.equal(current.orders,undefined)
 await call('repo',{repo:'../other'},token,400)
 await call('repo',{repo:'owner/test'},token)
 assert.equal((await call('admin',null,token)).repo,'owner/test')
})
if(!process.env.UI_TEST)test('GitHub request uses only a storefront snapshot, supports Unicode and rejects bad permissions',async()=>{
 const shop=await call('shop?store=hk')
 const mock=async(url,options)=>{
 assert.ok(url.startsWith('https://api.github.com/repos/owner/shop'))
 if(options.method==='GET')return Response.json({permissions:{push:true},full_name:'owner/shop'})
 const payload=JSON.parse(options.body)
 assert.deepEqual(JSON.parse(Buffer.from(payload.content,'base64').toString()),shop)
 return Response.json({content:{html_url:'ok'}})
 }
 assert.equal(await github('owner/shop','fake',shop,mock),'ok')
 await assert.rejects(github('owner/shop','fake',null,async()=>Response.json({permissions:{push:false}})))
 await assert.rejects(github('owner/../x','fake',null,mock))
})

import {profileView,profileEditor,cleanProfile} from './profile.js'
if(!process.env.UI_TEST)test('profile validation and published policy lifecycle',async()=>{
 const {token}=await call('create?store=bookstore',{name:'Bookstore'})
 const save=(profile,status=200)=>call('profile',{name:'書店',profile,whatsapp:'85212345678',lang:'zh-HK'},token,status)
 await call('profile',{profile:{}},null,401)
 await call('products',{products:[{name:'Book',sku:'B',price:1200,stock:2}]},token)
 await call('publish',{},token)
 const profile={Monday:'open',Monday_start:'20:00',Monday_end:'02:00',Tuesday:'allDay',Sunday:'closed',note:'假期休息',phone:'+852 1234 5678',email:'hi@example.com',Instagram:'https://instagram.com/test',terms:'第一行\n第二行',privacy:'<script>Test</script>',address:'九龍',secret:'omit'}
 await save(profile)
 const get=()=>call('shop?store=bookstore')
 assert.deepEqual((await get()).profile,{})
 for(const invalid of [{website:'javascript:alert(1)'},{Instagram:'http://example.org'},{Monday:'open'},{Monday:'open',Monday_start:'24:00',Monday_end:'02:00'},{email:'bad'},{terms:'A'.repeat(20001)}])await save(invalid,400)
 await call('publish',{},token)
 const shop=await get()
 assert.equal(shop.profile.secret,undefined)
 assert.equal(shop.profile.terms,profile.terms)
 const html=profileView(shop,'zh-HK')
 assert.match(html,/翌日 02:00/)
 assert.match(html,/全日營業/)
 assert.match(html,/tel:\+85212345678/)
 assert.match(html,/&lt;script&gt;/)
 assert.doesNotMatch(html,/<script>/)
 const checkout=profileView(shop,'en',true)
 assert.match(checkout,/Terms and conditions/)
 assert.doesNotMatch(checkout,/Instagram|九龍/)
 assert.match(profileEditor(shop,'zh-HK'),/星期日/)
 assert.deepEqual(cleanProfile({Sunday:'hidden',Sunday_start:'09:30'}),{})
 await save({})
 assert.equal((await get()).profile.terms,profile.terms)
 await call('publish',{},token)
 assert.equal(profileView(await get(),'zh-HK'),'')
})

if(!process.env.UI_TEST)test('private customers, blocks, payment toggles, hosted payment integrity',async t=>{
 const original=globalThis.fetch
 process.env.PUBLIC_ORIGIN='https://shop.example.org'
 process.env.PAYMENT_ACCOUNTS=JSON.stringify({merchant:{stripe:'sk_test_example',paypalId:'fixture',paypalSecret:'demo'}})
 t.after(()=>{globalThis.fetch=original;delete process.env.PUBLIC_ORIGIN;delete process.env.PAYMENT_ACCOUNTS})
 const {token}=await call('create?store=merchant',{name:'Test'})
 const item={name:'A',sku:'A',price:1000,stock:8}
 await call('products',{products:[item]},token)
 const blocks=['social','welcome','announcement','catalogue','profile'].map(key=>({key,show:key!=='profile'}))
 const card={key:'custom',show:true,title:'Special',link:'https://example.org/sale'}
 await call('blocks',{blocks:[...blocks,{...card,link:'javascript:alert(1)'}]},token,400)
 await call('blocks',{blocks:[...blocks,card,{...card,show:false,title:'Hidden'}],announcement:'Hello'},token)
 await call('blocks',{blocks:blocks.slice(1)},token,400)
 await call('plugins',{methods:['other']},token,400)
 await call('plugins',{methods:['cash','stripe','paypal']},token)
 await call('publish',{},token)
 await call('blocks',{blocks,announcement:'Draft'},token)
 const order={items:[{...item,qty:1}],email:'buyer@example.org'}
 await call('order?store=merchant',order)
 await call('customer',{email:order.email,note:'private note',vip:true},token)
 const shop=await call('shop?store=merchant')
 assert.equal(shop.announcement,'Hello')
 assert.equal(shop.blocks[0].key,'social')
 assert.equal(shop.blocks.at(-1).title,'Special')
 assert.ok(!JSON.stringify(shop).includes('Hidden'))
 assert.equal(shop.customers,undefined)
 const admin=await call('admin',null,token)
 assert.equal(admin.customers[0].vip,true)
 assert.ok(!JSON.stringify(admin).includes('sk_test_example'))
 let reference,amount=999,pp,captures=0
 globalThis.fetch=async(url,opts)=>{
 if(url.endsWith('/sessions')){
 reference=opts.body.get('client_reference_id')
 assert.equal(opts.body.get('line_items[0][price_data][unit_amount]'),'1000')
 return Response.json({id:'cs_mock',url:'https://checkout.stripe.com/test'})
 }
 if(url.endsWith('/cs_mock'))return Response.json({id:'cs_mock',client_reference_id:reference,livemode:false,currency:'hkd',amount_total:amount,payment_status:'paid'})
 if(url.endsWith('/token'))return Response.json({access_token:'mock'})
 if(url.endsWith('/orders')){
 pp=JSON.parse(opts.body).purchase_units[0]
 return Response.json({id:'order1',links:[{rel:'payer-action',href:'https://www.sandbox.paypal.com/test'}]})
 }
 if(url.endsWith('/order1'))return Response.json({id:'order1',purchase_units:[pp],status:'APPROVED'})
 if(url.endsWith('/capture')){
 captures++
 return Response.json({id:'order1',status:'COMPLETED',purchase_units:[{payments:{captures:[{status:'COMPLETED',amount:pp.amount}]}}]})
 }
 throw Error('unexpected request')
 }
 const stripe=await call('order?store=merchant',{...order,payment:'stripe'})
 assert.ok(stripe.redirect.startsWith('https://checkout.stripe.com/'))
 await call('verify?store=merchant',{reference},null,409)
 await call('fulfill',{id:stripe.id},token,400)
 amount=1000
 assert.equal((await call('verify?store=merchant',{reference})).paid,true)
 await call('fulfill',{id:stripe.id},token,400)
 const paypal=await call('order?store=merchant',{...order,payment:'paypal'})
 assert.ok(paypal.redirect.includes('sandbox.paypal.com'))
 await call('recheck',{id:paypal.id},token)
 await call('recheck',{id:paypal.id},token)
 assert.equal(captures,1)
 globalThis.fetch=async()=>Response.json({},{status:503})
 const stock=(await call('shop?store=merchant')).products[0].stock
 await call('order?store=merchant',{...order,payment:'stripe'},null,502)
 assert.equal((await call('shop?store=merchant')).products[0].stock,stock)
})

if(!process.env.UI_TEST)test('FPS, PayMe and AlipayHK configuration, checkout, receipt isolation and manual reconciliation',async()=>{
 const {token}=await call('create?store=localpay',{name:'Local payments'})
 const {token:other}=await call('create?store=another',{name:'Other'})
 const methods=['fps','payme','alipayhk']
 await call('plugins',{methods},token,400)
 await call('hk',{method:'fps',payee:'A'},token,400)
 await call('hk',{method:'payme',payee:'A',link:'javascript:bad'},token,400)
 await call('hk',{method:'alipayhk',payee:'A',qr:'data:text/html;base64,AA'},token,400)
 const item={sku:'HK',name:'Gift',price:3900,stock:15}
 await call('products',{products:[item]},token)
 const config={
 fps:{identifier:'FPS-EXAMPLE'},
 payme:{link:'https://example.org/pay'},
 alipayhk:{qr:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII='}
 }
 for(const method of methods)await call('hk',{method,payee:'Old payee',...config[method]},token)
 await call('plugins',{methods},token)
 await call('publish',{},token)
 const shop=await call('shop?store=localpay')
 assert.deepEqual(shop.methods,methods)
 assert.ok(!JSON.stringify(shop).includes('Old payee'))
 const checkout={items:[{...item,qty:2}],email:'hk@example.org'}
 await call('order?store=localpay',checkout,null,400)
 for(const payment of methods){
 const {secret,id,total}=await call('order?store=localpay',{...checkout,payment,paid:true})
 assert.equal(total,7800)
 await call('hk',{method:payment,payee:'New payee',...config[payment]},token)
 await call('publish',{},token)
 const receipt=await call('receipt?store=localpay',{secret})
 assert.equal(receipt.details.payee,'Old payee')
 assert.equal(receipt.paid,false)
 assert.equal(receipt.email,undefined)
 await call('receipt?store=another',{secret},null,404)
 await call('receipt?store=localpay',{secret:'0'.repeat(48)},null,404)
 const claim=await call('receipt?store=localpay',{secret,claim:'ABC'})
 assert.ok(claim.submitted&&!claim.paid)
 await call('fulfill',{id},token,400)
 const confirm={id,total,verified:true,transaction:'ref-1'}
 await call('confirmHK',confirm,null,401)
 await call('confirmHK',confirm,other,409)
 await call('confirmHK',{...confirm,total:500},token,409)
 await call('confirmHK',confirm,token)
 assert.equal((await call('receipt?store=localpay',{secret})).paid,true)
 await call('fulfill',{id},token)
 const second=await call('order?store=localpay',{...checkout,payment})
 await call('confirmHK',{...confirm,id:second.id},token,409)
 }
})
