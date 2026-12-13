// Smoke test the browser module with the same API handler and minimal DOM doubles.
import test from 'node:test'
import assert from 'node:assert/strict'
process.env.UI_TEST='1'
const {request}=await import('./server.test.js')
test('admin routes, publish button and storefront cart render',async()=>{
 const {raw}=await request('/api/create?store=ui',{name:'UI Shop'})
 const {token}=JSON.parse(raw)
 await request('/api/products',{products:[{name:'Shirt',sku:'A',price:7999,stock:3,category:'Tops'}]},token)
 await request('/api/profile',{name:'UI Shop',whatsapp:'85212345678',profile:{Instagram:'https://instagram.com/test',terms:'Terms test',Monday:'closed',website:'https://example.com'}},token)
 await request('/api/hk',{method:'fps',payee:'Demo',identifier:'DEMO'},token)
 await request('/api/plugins',{methods:['cash','fps']},token)
 const elements=new Map()
 const element=selector=>{
 if(!elements.has(selector))elements.set(selector,{innerHTML:'',querySelector:element,showModal(){},close(){}})
 return elements.get(selector)
 }
 globalThis.window={}
 const prefs=new Map()
 globalThis.localStorage={getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)}
 globalThis.document={querySelector:element}
 globalThis.location={pathname:'/admin',hostname:'localhost',origin:'http://localhost',assign(path){this.pathname=path}}
 globalThis.history={pushState(a,b,path){location.pathname=path}}
 globalThis.fetch=async(url,options)=>{
 const {raw,status}=await request(url,options.body&&JSON.parse(options.body),token)
 return new Response(raw,{status})
 }
 const click=action=>document.onclick({target:{closest:()=>({dataset:{action}})}})
 await import('./app.js?admin')
 const main=element('main')
 assert.match(main.innerHTML,/簡易模式/)
 assert.match(main.innerHTML,/Cartweft/)
 assert.doesNotMatch(main.innerHTML,/E-Press/)
 for(const [tab,label] of Object.entries({Customers:'顧客管理',Plugins:'外掛',Profile:'商店資料',Products:'商品',Design:'設計',Publish:'發布',Services:'支援服務',Migration:'資料搬遷',Orders:'訂單',Overview:'總覽'})){
 await click('tab:'+tab)
 assert.ok(main.innerHTML.includes('<h2>'+label+'</h2>'),label)
 }
 await click('lang')
 assert.match(main.innerHTML,/EASY MODE/)
 for(const tab of ['Customers','Plugins','Profile','Products','Design','Orders','Migration','GitHub','Services','Publish']){
 await click('tab:'+tab)
 assert.ok(main.innerHTML.includes('<h2>'+tab+'</h2>'),tab)
 if(tab==='Plugins')for(const method of ['FPS','PayMe','AlipayHK'])assert.ok(main.innerHTML.includes(method))
 }
 assert.match(main.innerHTML,/Publish & open/)
 await click('publish')
 assert.equal(location.pathname,'/s/ui')
 await import('./app.js?shop')
 assert.match(element('#results').innerHTML,/Shirt/)
 assert.match(main.innerHTML,/Cart/)
 assert.match(main.innerHTML,/Terms test/)
 assert.ok(main.innerHTML.includes('https://wa.me/85212345678')); assert.ok(main.innerHTML.includes('https://instagram.com/test'))
 await click('buy:0')
 await click('lang')
 assert.match(main.innerHTML,/購物車（1）/)
 assert.match(element('#results').innerHTML,/Shirt/)
 await click('cart')
 assert.match(element('dialog').innerHTML,/結帳/)
 assert.match(element('dialog').innerHTML,/轉數快 FPS（商戶核對）/)
 assert.doesNotMatch(element('dialog').innerHTML,/DEMO/)
 assert.match(element('dialog').innerHTML,/條款及細則/)
 await click('close')
 await click('lang')
 await click('cart')
 assert.match(element('dialog').innerHTML,/HK\$79.99/)
 await click('more:0')
 assert.match(element('dialog').innerHTML,/HK\$159.98/)
 await click('clear')
 assert.match(main.innerHTML,/Cart \(0\)/)
})
