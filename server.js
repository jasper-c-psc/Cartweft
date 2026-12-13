import {hkMethods,validateHK} from './hk.js'
import {available,startPayment,verifyPayment} from './payments.js'
import {cleanProfile} from './profile.js'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {asset} from './assets.js'
import {limits,source,rooms,roomFor,siteKey,passedChallenge} from './traffic.js'
import {gzipSync} from 'node:zlib'
import {randomBytes, createHash} from 'node:crypto'
const db=new DatabaseSync(process.env.DB||'epress.sqlite')
db.exec('PRAGMA busy_timeout=2500; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS stores(slug TEXT PRIMARY KEY, hash TEXT UNIQUE, data TEXT)')
db.exec('CREATE TABLE IF NOT EXISTS publicImages(store TEXT, digest TEXT, body BLOB, PRIMARY KEY(store,digest))')
const putImage=db.prepare('INSERT OR IGNORE INTO publicImages VALUES(?,?,?)')
function publicProduct(slug,p){
 if(!p.image?.startsWith('data:image/jpeg;base64,'))return p
 const digest=hash(p.image)
 putImage.run(slug,digest,Buffer.from(p.image.split(',')[1],'base64'))
 return {...p,image:'/media/'+slug+'/'+digest+'.jpg'}
}
db.exec('CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY, owner TEXT, expires INTEGER); CREATE INDEX IF NOT EXISTS sessionExpiry ON sessions(expires)')
const cloud=process.env.MODE==='cloud'
const hash=s=>createHash('sha256').update(s).digest('hex')
const check=(ok,msg='Invalid input',code=400)=>{if(!ok) throw Object.assign(new Error(msg),{code})}
function clean(x,max=100){
 check(typeof x==='string'&&x.trim()&&x.length<=max)
 return x.trim()
}
function number(x,max){
 check(Number.isSafeInteger(x)&&x>=0&&x<=max,'Invalid quantity or price')
 return x
}
function product(p){
 check(p&&typeof p==='object')
 const image=p.image||''
 check(typeof image==='string'&&(!image||(image.length<350000&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(image))||/^https:\/\/[^\s]{1,1500}$/.test(image)),'Use an HTTPS image URL')
 return {category:p.category?clean(p.category,50):'',description:p.description?clean(p.description,1000):'',sku:clean(p.sku,60),name:clean(p.name),price:number(p.price,100000000),stock:number(p.stock,1000000),image}
}
function snapshot({slug,name,intro,theme,products,layout='Grid',pickup='',banner='',shipping=null,whatsapp='',profile={},blocks,announcement='',methods=['cash']}) {
 const visible=k=>!blocks||blocks.some(x=>x.key===k&&x.show)
 const social=['Instagram','Facebook','Threads','YouTube','TikTok','X','LinkedIn','other']
 const policies=['terms','privacy','returns','delivery','payment','faq']
 const publicProfile=Object.fromEntries(Object.entries(profile).filter(([key])=>social.includes(key)?visible('social'):visible('profile')||policies.includes(key)))
 return {slug,name,intro:visible('welcome')?intro:'',theme,products,layout,pickup,banner:visible('welcome')?banner:'',shipping,whatsapp:visible('social')?whatsapp:'',profile:publicProfile,blocks:blocks?.filter(x=>x.show||x.key!=='custom'),announcement:visible('announcement')?announcement:'',methods}
}
const cache=new Map()
let cacheBytes=0
function forget(slug){
 const old=cache.get(slug)
 if(old){cacheBytes-=old.size;cache.delete(slug)}
}
function cachedShop(req,res,entry){
 const compressed=/(^|, *)gzip(,|$)/.test(req.headers['accept-encoding']||'')
 res.setHeader('Content-Type','application/json')
 res.setHeader('Vary','Accept-Encoding')
 if(compressed)res.setHeader('Content-Encoding','gzip')
 return res.end(compressed?entry.zip:entry.raw)
}
const purchaseLimit=Number(process.env.MAX_PER_SKU||999)
if(!Number.isInteger(purchaseLimit)||purchaseLimit<1||purchaseLimit>999)throw Error('Invalid MAX_PER_SKU')
const rules={'/api/login':10,'/api/create':6,'/api/support':40,'/api/ticket':6,'/api/verify':40,'/api/receipt':60,'/api/recheck':30,'/api/admin':120}
export const server=createServer({requestTimeout:20000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
 let admitted=null,queued=null
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
 if(process.env.SECURE==='1')res.setHeader('Strict-Transport-Security','max-age=31536000')
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; connect-src 'self' https://api.github.com https://challenges.cloudflare.com; img-src 'self' https: data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 res.setHeader('Referrer-Policy','no-referrer')
 const send=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
 try{
 const url=new URL(req.url,'http://localhost'), path=url.pathname
 const ip=source(req)
 const throttle=(seconds=60)=>{
 res.statusCode=429;res.setHeader('Retry-After',String(seconds))
 return send({error:'Too many requests',retry:seconds})
 }
 if(!limits.allow('all:'+ip,600))return throttle()
 if(path.startsWith('/media/')){
 const match=/^\/media\/([a-z0-9-]{2,40})\/([a-f0-9]{64})\.jpg$/.exec(path)
 check(match&&req.method==='GET','Invalid request',404)
 const image=db.prepare('SELECT body FROM publicImages WHERE store=? AND digest=?').get(match[1],match[2])
 check(image,'Invalid request',404)
 res.setHeader('Cache-Control','public, max-age=86400, immutable')
 res.setHeader('Content-Type','image/jpeg')
 return res.end(Buffer.from(image.body))
 }
 if(!path.startsWith('/api/')){
 check(['GET','HEAD'].includes(req.method),'Invalid request',405)
 return asset(req,res,path)
 }
 if(!limits.allow('api:'+ip,240))return throttle()
 if(rules[path]&&!limits.allow(path+':'+ip,rules[path]))return throttle()
 if(req.method==='POST'){
 check(!['cross-site','same-site'].includes(req.headers['sec-fetch-site']),'Invalid request',403)
 if(req.headers.origin){
 const origin=process.env.PUBLIC_ORIGIN||((process.env.SECURE==='1'?'https://':'http://')+req.headers.host)
 check(req.headers.origin===origin,'Invalid request',403)
 }
 }
 const post=req.method==='POST'
 check(post||req.method==='GET')
 let b={}
 if(post){
 check(req.headers['content-type']==='application/json')
 const cap=['/api/products','/api/profile','/api/hk','/api/blocks'].includes(path)?2000000:path==='/api/order'?32768:8192
 check(!req.headers['content-length']||Number(req.headers['content-length'])<=cap,'Request too large',413)
 let size=0,chunks=[]
 for await(const chunk of req){size+=chunk.length;check(size<=cap,'Request too large',413);chunks.push(chunk)}
 try{b=JSON.parse(Buffer.concat(chunks))}catch{check(false)}
 check(b&&typeof b==='object')
 }
 const slug=url.searchParams.get('store')||''
 const key=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]||''
 const session=req.headers.cookie?.match(/(?:^|; )ep=([a-f0-9]{64})(?:;|$)/)?.[1]
 const sessionHash=session?hash(session):''
 const owner=key?hash(key):sessionHash?db.prepare('SELECT owner FROM sessions WHERE digest=? AND expires>?').get(sessionHash,Date.now())?.owner||'':''
 const cookie=ownerDigest=>{
 const id=ownerDigest?randomBytes(32).toString('hex'):''
 if(sessionHash)db.prepare('DELETE FROM sessions WHERE digest=?').run(sessionHash)
 if(id){
 db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(id),ownerDigest,Date.now()+604800000)
 }
 res.setHeader('Set-Cookie','ep='+id+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(id?604800:0)+(process.env.SECURE==='1'?'; Secure':''))
 }
 const rows=()=>db.prepare('SELECT slug,data FROM stores').all()
 if(path==='/api/config')return send({cloud,siteKey,purchaseLimit,owner:db.prepare('SELECT slug FROM stores WHERE hash=?').get(owner)?.slug,available:cloud||!db.prepare('SELECT 1 FROM stores').get()})
 if(post&&siteKey&&['/api/create','/api/order'].includes(path)){
 const token=b.challenge
 delete b.challenge
 const action=path==='/api/order'?'checkout':'register'
 if(action==='checkout')check(!b.website&&typeof b.requestId==='string'&&/^[a-f0-9]{32,64}$/.test(b.requestId),'Reload checkout')
 const id=hash(JSON.stringify([slug,b]))
 if(!await passedChallenge(id,token,action).catch(()=>false))check(false,'Verification failed',403)
 }
 if(path==='/api/logout'&&post){cookie('');return send({})}
 if(path==='/api/create'&&post){
 check(cloud||!db.prepare('SELECT 1 FROM stores').get(),'Self-hosted store already configured')
 check(/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug),'Use 2–40 lowercase letters, digits or hyphens')
 const token=randomBytes(32).toString('hex')
 const data={slug,name:clean(b.name),intro:b.lang==='zh-HK'?'歡迎光臨本店':'Welcome to our shop',theme:'Ocean',live:null,products:[],orders:[],tickets:[]}
 check(db.prepare('INSERT OR IGNORE INTO stores VALUES(?,?,?)').run(slug,hash(token),JSON.stringify(data)).changes,'Store address taken')
 cookie(hash(token));return send({token,slug})
 }
 let expected
 const save=d=>{
 const next=JSON.stringify(d)
 check(db.prepare('UPDATE stores SET data=? WHERE slug=? AND data=?').run(next,d.slug,expected).changes===1,'Store changed. Please retry.',409)
 expected=next;forget(d.slug)
 if(path==='/api/close')rooms.delete(d.slug)
 if(path==='/api/publish'||path==='/api/close')db.prepare('DELETE FROM publicImages WHERE store=?').run(d.slug)
 }
 if(path==='/api/support'){
 check(process.env.SUPPORT_KEY&&key===process.env.SUPPORT_KEY,'Operator access required',403)
 if(!post)return send(rows().flatMap(r=>JSON.parse(r.data).tickets.map(t=>({...t,slug:r.slug}))))
 const row=db.prepare('SELECT data FROM stores WHERE slug=?').get(slug)
 check(row)
 expected=row.data
 const d=JSON.parse(row.data),t=d.tickets.find(t=>t.id===b.id)
 check(t);t.reply=clean(b.reply,2000);save(d);return send(t)
 }
 const pub=['/api/shop','/api/order','/api/verify','/api/receipt'].includes(path)
 if(path==='/api/shop'&&cache.has(slug))return cachedShop(req,res,cache.get(slug))
 if(path==='/api/order'){
 check(post&&typeof b.requestId==='string'&&/^[a-f0-9]{32,64}$/.test(b.requestId),'Reload checkout',400)
 check(!b.website,'Invalid request',400)
 const room=rooms.get(slug)
 if(room?.waiting.has(hash(b.requestId))){
 room.sweep(Date.now())
 const id=hash(b.requestId),position=[...room.waiting.keys()].indexOf(id)+1
 if(position>0&&position>Math.min(room.rate-room.used,room.rate-room.inFlight)){
 room.waiting.set(id,Date.now()+20000)
 res.statusCode=202;res.setHeader('Retry-After','2')
 return send({position,retry:2})
 }
 queued={room,id}
 }
 }
 const row=pub?db.prepare('SELECT * FROM stores WHERE slug=?').get(slug):db.prepare('SELECT * FROM stores WHERE hash=?').get(owner)
 check(row,pub?'Shop unavailable':'Enter your owner key',pub?404:401)
 expected=row.data
 const d=JSON.parse(row.data)
 // Preserve the visibility of shops made before draft mode existed.
 if(!('live' in d))d.live=structuredClone(snapshot(d))
 const latest=()=>JSON.parse(expected=db.prepare('SELECT data FROM stores WHERE slug=?').get(d.slug).data)
 if(path==='/api/verify'||path==='/api/recheck'){
 check(post)
 const o=d.orders.find(x=>path==='/api/recheck'?x.id===b.id:typeof b.reference==='string'&&x.reference===b.reference)
 check(o?.providerId,'Payment unavailable')
 if(!o.paid){
 let confirmed=false
 try{confirmed=await verifyPayment(d.slug,o)}catch{check(false,'Payment unavailable',502)}
 check(confirmed,'Payment not confirmed',409)
 const fresh=latest()
 fresh.orders.find(x=>x.reference===o.reference).paid=true
 save(fresh)
 }
 return send({paid:true,test:o.test,id:o.id})
 }
 if(path==='/api/receipt'){
 check(post&&typeof b.secret==='string'&&b.secret.length===48,'Payment unavailable',404)
 const o=d.orders.find(x=>x.receiptHash===hash(b.secret))
 check(o&&hkMethods.includes(o.payment),'Payment unavailable',404)
 if(b.claim!==undefined){
 check(!o.paid&&!o.claim,'Payment not confirmed',409)
 o.claim=clean(b.claim,100)
 save(d)
 }
 return send({id:o.id,total:o.total,method:o.payment,paid:o.paid,submitted:!!o.claim,details:o.paid?undefined:d.collectionVersions[o.collection]})
 }
 if(pub)check(d.live,'This shop is currently closed',404)
 if(path==='/api/shop'){
 const providers=available(d.slug)
 const raw=JSON.stringify({...d.live,products:d.live.products.map(p=>publicProduct(slug,p)),test:!providers.live,methods:(d.live.methods||['cash']).filter(k=>k==='cash'||providers[k]||(hkMethods.includes(k)&&d.publishedHK?.[k]))})
 const zip=gzipSync(raw,{level:1}),size=2*raw.length+zip.length,entry={raw,zip,size}
 if(size<=16000000){
 while(cache.size>=64||cacheBytes+size>32000000)forget(cache.keys().next().value)
 cache.set(slug,entry);cacheBytes+=size
 }
 return cachedShop(req,res,entry)
 }
 if(path==='/api/order'&&post){
 const requestHash=hash(b.requestId),bodyHash=hash(JSON.stringify(b))
 const existing=d.orders.find(o=>o.requestHash===requestHash)
 if(existing){
 check(existing.bodyHash===bodyHash,'Order details changed',409)
 check(existing.status!=='Failed','Payment unavailable',502)
 const result={id:existing.id,total:existing.total}
 if(hkMethods.includes(existing.payment))result.secret=hash('receipt:'+b.requestId).slice(0,48)
 else if(existing.payment!=='cash'&&!existing.paid){
 if(!existing.redirect){res.statusCode=202;return send({position:0,retry:2})}
 result.redirect=existing.redirect
 }
 return send(result)
 }
 check(Array.isArray(b.items)&&b.items.length&&b.items.length<=100,'Check your cart')
 const quantities=new Map()
 const items=b.items.map(i=>{
 const p=d.live.products.find(p=>p.sku===i?.sku)
 check(p&&number(i.qty,999)>0&&p.stock>=i.qty&&p.price===i.price,'Price or stock changed. Refresh the shop.')
 const qty=(quantities.get(p.sku)||0)+i.qty
 check(qty<=purchaseLimit,'Purchase limit exceeded',400)
 quantities.set(p.sku,qty)
 p.stock-=i.qty
 const draft=d.products.find(x=>x.sku===p.sku)
 if(draft)draft.stock=Math.max(0,draft.stock-i.qty)
 return {sku:p.sku,name:p.name,price:p.price,qty:i.qty}
 })
 const email=clean(b.email,200)
 check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Invalid email')
 const delivery=b.method==='delivery'
 check(!delivery||(d.live.shipping!=null&&b.shipping===d.live.shipping),'Delivery option changed. Refresh your shop.')
 const shipping=delivery?d.live.shipping:0
 const address=delivery?clean(b.address,400):''
 const order={method:delivery?'Delivery':'Pickup',address,shipping,id:d.orders.length+1,created:new Date(),email,items,total:shipping+items.reduce((a,i)=>a+i.qty*i.price,0),status:'Pending'}
 const method=b.payment??'cash'
 check((d.live.methods||['cash']).includes(method),'Payment unavailable')
 const room=roomFor(slug)
 if(!room)return throttle(10)
 if(!queued&&!room.waiting.has(requestHash)&&!limits.allow('orders:'+ip,15))return throttle()
 const admission=room.enter(requestHash)
 if(admission.full)return throttle(10)
 if(!admission.admit){
 res.statusCode=202;res.setHeader('Retry-After','2')
 return send(admission)
 }
 admitted=room
 Object.assign(order,{payment:method,requestHash,bodyHash})
 if(hkMethods.includes(method)){
 const collection=d.publishedHK?.[method]
 check(collection&&d.collectionVersions?.[collection]&&order.total>0,'Payment unavailable')
 const secret=hash('receipt:'+b.requestId).slice(0,48)
 Object.assign(order,{collection,receiptHash:hash(secret),paid:false})
 d.orders.push(order);save(d)
 return send({id:order.id,total:order.total,secret})
 }
 if(method==='cash'){d.orders.push(order);save(d);return send({id:order.id,total:order.total})}
 const providers=available(d.slug)
 check(providers[method]&&order.total>0&&order.total<=99999999,'Payment unavailable')
 Object.assign(order,{test:!providers.live,reference:randomBytes(16).toString('hex'),paid:false})
 d.orders.push(order);save(d)
 let session
 try{session=await startPayment(d.slug,order)}catch{
 const fresh=latest()
 const failed=fresh.orders.find(x=>x.reference===order.reference)
 failed.status='Failed'
 for(const target of [fresh,fresh.live]){
 if(!target)continue
 for(const item of order.items){
 const p=target.products.find(x=>x.sku===item.sku)
 if(p)p.stock+=item.qty
 }
 }
 save(fresh);check(false,'Payment unavailable',502)
 }
 const fresh=latest()
 Object.assign(fresh.orders.find(x=>x.reference===order.reference),{providerId:session.id,redirect:session.url})
 save(fresh)
 return send({id:order.id,total:order.total,redirect:session.url})
 }
 if(path==='/api/login'&&post){cookie(owner);return send({})}
 if(path==='/api/admin'&&!post)return send({...d,providers:available(d.slug),queueSize:rooms.get(d.slug)?.waiting.size||0})
 check(post)
 switch(path){
 case '/api/customer':{
 const email=clean(b.email,200).toLowerCase()
 check(d.orders.some(o=>o.email.toLowerCase()===email))
 d.customers??=[]
 d.customers=d.customers.filter(x=>x.email!==email)
 d.customers.push({email,name:b.name?clean(b.name):'',note:b.note?clean(b.note,1500):'',vip:b.vip===true})
 break
 }
 case '/api/blocks':{
 const keys=['welcome','social','announcement','catalogue','profile']
 check(Array.isArray(b.blocks)&&b.blocks.length<=25&&keys.every(k=>b.blocks.filter(x=>x.key===k).length===1))
 d.blocks=b.blocks.map(x=>{
 if(keys.includes(x.key))return {key:x.key,show:x.key==='catalogue'||x.show===true}
 check(x.key==='custom')
 const card={key:'custom',show:x.show===true,title:clean(x.title)}
 for(const field of ['image','link','body','label']){
 card[field]=x[field]?clean(x[field],field==='body'?3000:field==='label'?80:1500):''
 if(card[field]&&['image','link'].includes(field)){
 const u=new URL(card[field])
 check(u.protocol==='https:'&&!u.username&&!u.password,'Use an HTTPS image URL')
 card[field]=u.href
 }
 }
 return card
 })
 d.announcement=b.announcement?clean(b.announcement,500):''
 d.changed=true;break
 }
 case '/api/hk':{
 const details=validateHK(b.method,b)
 const version=randomBytes(12).toString('hex')
 d.collectionVersions??={}
 d.collectionVersions[version]=details
 d.draftHK??={}
 d.draftHK[b.method]=version
 const used=new Set([...Object.values(d.draftHK),...Object.values(d.publishedHK||{}),...d.orders.map(o=>o.collection)])
 for(const k of Object.keys(d.collectionVersions))if(!used.has(k))delete d.collectionVersions[k]
 d.changed=true;break
 }
 case '/api/confirmHK':{
 const o=d.orders.find(x=>x.id===b.id)
 check(o&&hkMethods.includes(o.payment)&&o.status==='Pending'&&!o.paid&&b.total===o.total&&b.verified===true,'Payment not confirmed',409)
 const transaction=clean(b.transaction,100)
 check(!d.orders.some(x=>x.payment===o.payment&&x.transaction?.toLowerCase()===transaction.toLowerCase()),'Transaction already used',409)
 Object.assign(o,{paid:true,transaction,confirmedAt:new Date()})
 break
 }
 case '/api/plugins':{
 const providers=available(d.slug)
 check(Array.isArray(b.methods)&&b.methods.length&&b.methods.every(k=>k==='cash'||(hkMethods.includes(k)&&d.draftHK?.[k])||(['stripe','paypal'].includes(k)&&providers[k])),'Payment unavailable')
 d.methods=[...new Set(b.methods)]
 d.changed=true;break
 }
 case '/api/publish':
 check(d.products.some(p=>p.stock>0),'Add at least one product with stock before publishing')
 d.publishedHK={...d.draftHK};d.live=snapshot(d);d.publishedAt=new Date();d.changed=false;break
 case '/api/close':d.live=null;break
 case '/api/repo':
 check(typeof b.repo==='string'&&(!b.repo||/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(b.repo)),'Enter owner/repository')
 d.repo=b.repo;break
 case '/api/profile':{
 check(b.profile&&typeof b.profile==='object'&&!Array.isArray(b.profile))
 try{d.profile=cleanProfile(b.profile,b.lang)}
 catch(error){check(false,error.message)}
 d.name=clean(b.name)
 d.whatsapp=b.whatsapp?clean(b.whatsapp,15):''
 check(!d.whatsapp||/^[0-9]{8,15}$/.test(d.whatsapp),'Enter WhatsApp number with country code and digits only')
 d.changed=true
 break
 }
 case '/api/settings':
 check(['Grid','List'].includes(b.layout||'Grid'))
 d.layout=b.layout||'Grid'
 d.pickup=b.pickup?clean(b.pickup,400):''
 d.banner=b.banner?clean(b.banner,1500):''
 check(!d.banner||/^https:\/\/[^\s]+$/.test(d.banner),'Use an HTTPS banner URL')
 d.shipping=b.shipping==null?null:number(b.shipping,10000000)
 d.whatsapp=b.whatsapp?clean(b.whatsapp,15):''
 check(!d.whatsapp||/^[0-9]{8,15}$/.test(d.whatsapp),'Enter WhatsApp number with country code and digits only')
 d.styled=true
 check(['Ocean','Forest','Plum','Ember','Ink'].includes(b.theme))
 d.name=clean(b.name);d.intro=clean(b.intro,500);d.theme=b.theme;break
 case '/api/products':{
 check(Array.isArray(b.products)&&b.products.length>0&&b.products.length<=1000,'Import 1–1000 products')
 const list=b.products.map(product)
 check(new Set(list.map(p=>p.sku)).size===list.length,'Duplicate SKU')
 const map=new Map(d.products.map(p=>[p.sku,p]))
 if(b.previousStock!==undefined)check(map.get(list[0].sku)?.stock===b.previousStock,'Stock changed. Reopen Products before editing.',409)
 for(const p of list)map.set(p.sku,p)
 d.products=[...map.values()];break}
 case '/api/remove':d.products=d.products.filter(p=>p.sku!==b.sku);break
 case '/api/fulfill':{
 const o=d.orders.find(o=>o.id===b.id);check(o&&o.status==='Pending'&&(!o.payment||o.payment==='cash'||(o.paid&&!o.test)),'Payment not confirmed');o.status='Fulfilled';break}
 case '/api/ticket':
 check(['Support','Migration','Feature request','Integration'].includes(b.kind))
 d.tickets.push({id:d.tickets.length+1,created:new Date(),kind:b.kind,message:clean(b.message,2000)});break
 default:check(false,'Unknown endpoint',404)
 }
 if(['/api/products','/api/remove','/api/settings'].includes(path))d.changed=true
 save(d);send({ok:true})
 }catch(e){if(queued)queued.room.waiting.delete(queued.id);res.statusCode=Number.isInteger(e.code)?e.code:400;send({error:Number.isInteger(e.code)?e.message:'Invalid request'})}finally{if(admitted)admitted.inFlight--}
})
server.maxConnections=512
server.maxRequestsPerSocket=100
if(process.env.NODE_ENV!=='test')server.listen(Number(process.env.PORT||3100),process.env.HOST||'127.0.0.1',()=>console.log('Cartweft listening',server.address()))
