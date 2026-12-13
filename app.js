import {hkMethods} from './hk.js'
import {profileEditor,profileView,wireProfile} from './profile.js'
import {github} from './github.js'
import {translate} from './i18n.js'
let lang='zh-HK'
try{if(localStorage.getItem('epress.lang')==='en')lang='en'}catch{}
const tr=key=>translate(key,lang)
function applyLanguage(){
 if(document.documentElement)document.documentElement.lang=lang
 document.title=lang==='en'?'Cartweft · Open-source commerce':'Cartweft · 開源網店平台'
}
applyLanguage()
const main=document.querySelector('main'), dialog=document.querySelector('dialog')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=n=>'HK$'+(n/100).toFixed(2)
const btn=(action,label,cls='')=>`<button class="${cls}" data-action="${action}">${label}</button>`
const field=(name,label,value='',extra='')=>`<label>${label}<input name="${name}" value="${esc(value)}" required ${extra}></label>`
const brand='<a class="brand" href="/#home"><i aria-hidden="true">C</i> Cartweft</a>'
const language=()=>btn('lang',lang==='en'?'繁中':'English','outline language')
let pending=0
const mode=await api('config').catch(e=>{main.textContent=tr('Unable to reach Cartweft. Start the server and reload.');throw e})
let data,tab='Overview',cart=new Map(),timer
async function api(path,body,key){
 pending++
 if(document.documentElement)document.documentElement.classList.add('loading')
 try{
 const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body)})
 const result=await r.json()
 if(!r.ok)throw Object.assign(Error(tr(result.error)),{status:r.status})
 return result
 }finally{
 if(!--pending&&document.documentElement)document.documentElement.classList.remove('loading')
 }
}
let challengeScript
function challengeBox(action){
 if(!mode.siteKey)return
 const form=dialog.querySelector('form')
 const slot=document.createElement('div')
 slot.className='verifyBox'
 form.querySelector('[role=alert]').before(slot)
 const input=document.createElement('input')
 input.type='hidden';input.name='challenge';form.append(input)
 if(!challengeScript)challengeScript=new Promise((resolve,reject)=>{
 const s=document.createElement('script')
 s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
 s.onload=resolve;s.onerror=reject;document.head.append(s)
 })
 challengeScript.then(()=>{
 if(!slot.isConnected)return
 const widget=window.turnstile.render(slot,{sitekey:mode.siteKey,action,size:'flexible','response-field':false,
 callback:value=>input.value=value,'expired-callback':()=>input.value=''})
 form.resetChallenge=()=>{input.value='';window.turnstile.reset(widget)}
 dialog.addEventListener('close',()=>window.turnstile.remove(widget),{once:true})
 }).catch(()=>{challengeScript=null;form.querySelector('[role=alert]').textContent=tr('Verification failed')})
}
let attempt=null
async function checkout(payload){
 const signature=JSON.stringify({...payload,challenge:undefined})
 if(attempt?.signature!==signature)attempt={signature,requestId:Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('')}
 const body={...payload,requestId:attempt.requestId}
 const form=dialog.querySelector('form'),status=form.querySelector('[role=alert]')
 const controls=Array.from(form.elements)
 const disabled=controls.map(x=>x.disabled)
 const prevent=e=>e.preventDefault()
 dialog.addEventListener('cancel',prevent)
 try{
 controls.forEach(x=>x.disabled=true)
 status.classList.add('queueStatus')
 for(;;){
 status.textContent=text('正在確認訂單，請勿重新載入…','Checking your order. Please keep this page open…')
 const result=await api('order?store='+data.slug,body)
 if(result.position===undefined){attempt=null;return result}
 status.textContent=result.position?text('結帳排隊中 · 第 '+result.position+' 位。尚未留貨，請保持此頁開啟。','Checkout queue · position '+result.position+'. Stock is not reserved. Stay on this page.'):text('正在建立付款，請稍候…','Preparing payment…')
 const cancel=form.querySelector('[data-action=close]')
 if(result.position)cancel.disabled=false
 await new Promise(resolve=>setTimeout(resolve,2000+Math.random()*350))
 if(!dialog.open||!form.isConnected)throw Error('Cancelled')
 cancel.disabled=true
 }
 }catch(e){
 if(e.status===502)attempt=null
 throw e
 }finally{
 dialog.removeEventListener('cancel',prevent)
 controls.forEach((el,i)=>el.disabled=disabled[i])
 status.classList.remove('queueStatus')
 }
}
function notice(msg){
 const el=document.querySelector('#notice')
 el.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>el.textContent='',5000)
}
function popup(title,fields,submit,fn){
 dialog.innerHTML=`<form><h2>${title}</h2>${fields}<p role="alert"></p><div class="row"><button>${submit}</button><button type="button" class="light" data-action="close">${tr('Cancel')}</button></div></form>`
 dialog.showModal()
 dialog.querySelector('form').onsubmit=async e=>{
 e.preventDefault()
 const form=e.target,button=form.querySelector('button:not([type=button])')
 button.disabled=true
 try{
 const values=Object.fromEntries(new FormData(form))
 if(values.challenge==='')throw Error('Verification failed')
 await fn(values);dialog.close()
 }
 catch(err){form.resetChallenge?.();form.querySelector('[role=alert]').textContent=tr(err.message)}
 finally{button.disabled=false}
 }
}
function home(){
 main.className=""
 main.innerHTML=`<header>${brand}${language()}<nav><a href="#features">${tr('Features')}</a><a href="#hosting">${tr('Hosting')}</a><a href="#services">${tr('Services')}</a></nav>${btn('admin',tr('Store admin ↗'),'outline')}</header>
 <section class="hero"><div><small><b>✦</b> ${tr('OPEN-SOURCE COMMERCE')}</small>
 <h1>${tr('Your store.')}<br><em>${tr('Your rules.')}</em></h1>
 <p>${tr('Build a shop on your own server or run it on Cartweft Cloud. Keep your products, orders and customer data with you wherever you go.')}</p>
 <div class="row">${btn(mode.available?'create':'admin',mode.available?tr('Create your store →'):tr('Open dashboard →'))}<a class="light" href="#hosting">${tr('Explore hosting')}</a></div></div>
 <img src="/shop.svg" alt="${tr('Illustrated blue shop with a striped awning and parcels')}"></section>
 <section id="features"><small>${tr('THE TOOLKIT')}</small><h2>${tr('Everything starts with your store.')}</h2>
 <div class="grid">${[['▦',tr('Product catalogue'),tr('Manage prices and stock, add photos and edit products by SKU.')],['◫',tr('Storefront editor'),tr('Choose your colours and write a welcome message for your customers.')],['↗',tr('Order management'),tr('Take pickup orders, reserve stock and track fulfilment.')]].map(([icon,title,copy])=>`<article><i>${icon}</i><h3>${title}</h3><p>${copy}</p></article>`).join('')}</div></section>
 <section id="hosting"><small>${tr('HOSTING')}</small><h2>${tr('Choose where you run.')}</h2><div class="grid">${[tr('Self-hosted'),tr('Cartweft Cloud')].map((v,i)=>`<article><h3>${v}</h3><p>${i?tr('Run multiple independent shops on a shared Cartweft installation.'):tr('Run one store on your own server with the MIT-licensed source.')}</p>${i===Number(mode.cloud)?btn(mode.available?'create':'admin',mode.available?tr('Create store →'):tr('Open dashboard →')):btn('setup',tr('Setup instructions'),'light')}</article>`).join('')}</div></section>
 <section id="services"><small>${tr('SERVICES')}</small><h2>${tr('Bring your shop with you.')}</h2><p>${tr('Import products from a CSV file, connect third-party tools via the API and request new features. Submit support tickets 24/7. Reply times depend on your host.')}</p>${btn('admin',tr('Open store admin →'))}</section><footer>${brand} MIT License · v0.7.1</footer>`
}
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
const shopUrl=()=>location.origin+'/s/'+data.slug
let ghKey='',filter='',category=''
function optional(name,label,value='',type='text'){
 return '<label>'+label+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'"></label>'
}
function choose(name,label,values,value){
 return '<label>'+label+'<select name="'+name+'">'+values.map(t=>'<option value="'+t+'" '+(t===value?'selected':'')+'>'+tr(t)+'</option>').join('')+'</select></label>'
}
function welcome(d){
 return `<div class="welcome">${d.banner?'<img src="'+esc(d.banner)+'" alt="">':''}<div><small>${esc(d.name)} · HKD</small><h2>${esc(d.intro)}</h2><p>${esc(d.pickup||tr('Pay on pickup'))}</p></div></div>`
}
function catalogue(d,preview=false){
 return '<div class="catalogue '+(d.layout==='List'?'list':'')+'">'+d.products.map((p,i)=>({p,i})).filter(({p})=>preview||((!category||category===p.category)&&[p.name,p.description,p.sku].join(' ').toLowerCase().includes(filter.toLowerCase()))).map(({p,i})=>`<article>
 ${p.image?'<img loading="lazy" decoding="async" alt="'+esc(p.name)+'" src="'+esc(p.image)+'">':'<div class="placeholder">'+esc(p.name[0])+'</div>'}
 <div><small>${esc(p.category)}</small><h3>${esc(p.name)}</h3><strong>${money(p.price)}</strong>
 ${p.description?'<p>'+esc(p.description)+'</p>':''}
 <div class="row">${!p.stock?tr('Sold out'):preview?p.stock+tr(' in stock'):btn('buy:'+i,tr('Add to cart +'))}</div></div></article>`).join('')+'</div>'
}
const tabs=['Overview','Orders','Customers','Products','Design','Profile','Plugins','Publish','Migration','GitHub','Services']
const text=(zh,en)=>lang==='en'?en:zh
const blockKeys=['announcement','welcome','social','catalogue','profile']
const blocks=d=>d.blocks||blockKeys.map(key=>({key,show:true}))
const shown=(d,key)=>blocks(d).some(b=>b.key===key&&b.show)
function socialLinks(d){
 const links=[['WhatsApp',d.whatsapp?'https://wa.me/'+d.whatsapp:null],...['Instagram','Facebook','Threads','YouTube','TikTok','X','LinkedIn','other'].map(k=>[k,d.profile?.[k]])]
 const html=links.filter(([,url])=>url?.startsWith('https://')).map(([k,url])=>`<a class="network ${k}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${k==='other'?text('其他連結','More'):k} ↗</a>`).join('')
 return html?'<div class="networks">'+html+'</div>':''
}
function storefront(d,products){
 return blocks(d).filter(b=>b.show).map(({key,title,image,body,link,label})=>{
 if(key==='custom')return `<article class="customCard">${image?'<img loading="lazy" alt="" src="'+esc(image)+'">':''}<div><h3>${esc(title)}</h3><p>${esc(body)}</p>${link?'<a class="light" rel="noopener noreferrer" target="_blank" href="'+esc(link)+'">'+esc(label||text('了解更多','Learn more'))+' ↗</a>':''}</div></article>`
 if(key==='welcome')return welcome(d)
 if(key==='social')return socialLinks(d)
 if(key==='announcement')return d.announcement?'<div class="announcement">'+esc(d.announcement)+'</div>':''
 if(key==='profile'){
 const profile={...d.profile}
 for(const k of ['Instagram','Facebook','Threads','YouTube','TikTok','X','LinkedIn','other'])delete profile[k]
 return profileView({profile},lang)
 }
 return products
 }).join('')
}
function editor(d){
 const labels={welcome:text('封面及標題','Cover and headline'),social:text('社交按鈕','Social buttons'),announcement:text('公告','Announcement'),catalogue:tr('Products'),profile:tr('Profile')}
 return `<div class="tools">${blocks(d).length<25?btn('card',text('＋ 新增圖文','＋ Add content')):''}${btn('settings',tr('Customise shop'))}${btn('tab:Profile',text('設定聯絡連結','Contact links'),'light')}</div>
 <div class="builder"><article><h3>${text('首頁區塊','Store sections')}</h3>
 <p>${text('按箭嘴排序，剔選要顯示的區塊。空白內容會自動隱藏。修改會儲存為草稿。','Reorder and toggle sections. Empty sections stay hidden. Changes save as drafts.')}</p>
 ${blocks(d).map(({key,show,title},i)=>`<div class="blockRow"><label><input type="checkbox" data-action="toggle:${i}" ${show?'checked':''} ${key==='catalogue'?'disabled':''}> ${labels[key]||esc(title)}</label>
 ${key==='custom'?btn('card:'+i,tr('Edit'),'light')+btn('dropCard:'+i,tr('Remove'),'outline'):''}
 ${i?btn('up:'+i,'↑','light'):''}${i<blocks(d).length-1?btn('down:'+i,'↓','light'):''}</div>`).join('')}
 ${btn('announcement',text('編輯公告','Edit announcement'),'light')}</article>
 <div><small>${tr('Draft preview')}</small>${preview(d)}</div></div>`
}
function buyers(d){
 const byEmail=new Map()
 for(const o of d.orders){
 if(o.status==='Failed'||o.test)continue
 const email=o.email.toLowerCase()
 if(!byEmail.has(email))byEmail.set(email,{email,orders:[],...d.customers?.find(x=>x.email===email)})
 byEmail.get(email).orders.push(o)
 }
 return [...byEmail.values()]
}
function customers(d){
 const list=buyers(d)
 return `<p>${text('按訂單電郵整理。備註只限商戶查看。','Grouped by order email. Notes are private.')}</p>
 <input type="search" id="findCustomer" placeholder="${text('搜尋顧客或電郵','Search name or email')}">
 ${list.map((c,i)=>`<article data-buyer><small>${c.vip?'★ VIP · ':''}${c.orders.length} ${tr('Orders')} · ${tr('Ordered value')} ${money(c.orders.reduce((n,o)=>n+o.total,0))}</small>
 <h3>${esc(c.name||c.email)}</h3><a href="mailto:${esc(encodeURIComponent(c.email))}">${esc(c.email)}</a>
 <p>${esc(c.note)}</p><details><summary>${tr('Orders')}</summary>${c.orders.map(o=>'<p>#'+o.id+' · '+money(o.total)+' · '+tr(o.status)+'</p>').join('')}</details>
 ${btn('buyer:'+i,tr('Edit'),'light')}</article>`).join('')||'<p>'+text('收到訂單後會顯示顧客。','Customers appear after their first order.')+'</p>'}`
}
function qrImage(qr){
 return qr?'<img class="paymentQR" src="'+esc(qr)+'" alt="'+text('商戶收款碼','Merchant QR code')+'">':''
}
function editHK(method){
 const current=data.collectionVersions?.[data.draftHK?.[method]]||{}
 popup(methodName(method),'<p>'+text('請使用獲准用於網店的商戶收款資料。只用可重複使用、由顧客輸入金額的收款碼或連結。','Use merchant details approved for online sales. Use reusable codes or links where the buyer enters the amount.')+'</p>'+
 field('payee',text('收款人名稱','Payee name'),current.payee)+
 (method==='fps'?optional('identifier',text('轉數快識別碼、電話或電郵','FPS ID, phone or email'),current.identifier):'')+
 '<label>'+text('收款碼圖片（PNG / JPEG，最多 500 KB）','QR image (PNG / JPEG, up to 500 KB)')+'<input name="file" type="file" accept="image/jpeg,image/png"></label>'+
 qrImage(current.qr)+(current.qr?'<label><input type="checkbox" name="removeQR">'+text('移除舊收款碼','Remove old code')+'</label>':'')+
 optional('link',text('商戶付款連結（HTTPS）','Merchant payment link (HTTPS)'),current.link,'url')+
 optional('note',text('付款指引（選填）','Instructions (optional)'),current.note),tr('Save draft'),async b=>{
 let qr=b.removeQR?'':current.qr
 if(b.file?.size){
 if(b.file.size>512000||!['image/jpeg','image/png'].includes(b.file.type))throw Error('Invalid QR image')
 qr=await new Promise((resolve,reject)=>{
 const reader=new FileReader()
 reader.onload=()=>resolve(reader.result)
 reader.onerror=()=>reject(Error('Invalid QR image'))
 reader.readAsDataURL(b.file)
 })
 }
 const selected=Array.from(document.querySelectorAll('.payOption:checked'),el=>el.value)
 await update('hk',{method,qr,payee:b.payee,identifier:b.identifier,link:b.link,note:b.note})
 for(const box of document.querySelectorAll('.payOption'))box.checked=selected.includes(box.value)
 notice(text('收款資料已儲存。請勾選付款方式、儲存草稿並發布。','Details saved. Select the method, save the draft and publish.'))
 })
}
function confirmHK(o){
 const c=data.collectionVersions[o.collection]
 popup(methodName(o.payment)+' #'+o.id,'<h3>'+money(o.total)+'</h3><strong>'+esc(c.payee)+'</strong><p>'+text('顧客提供的交易編號','Customer reference')+' · '+esc(o.claim||'—')+'</p>'+
 field('transaction',text('實際入帳交易編號','Transaction ID on statement'),'','maxlength="100"')+
 '<label><input type="checkbox" name="verified" required>'+text('我已在銀行或商戶平台核對收款人、交易編號及全額入帳。','I verified the payee, transaction ID and full payment in the bank or merchant account.')+'</label>',text('確認已收款','Confirm receipt'),b=>update('confirmHK',{id:o.id,total:o.total,transaction:b.transaction,verified:!!b.verified}))
}
let activeReceipt=''
function receiptKey(){return 'epress.pending.'+location.pathname}
async function showHK(secret){
 const slug=encodeURIComponent(location.pathname.slice(3))
 const r=await api('receipt?store='+slug,{secret})
 const c=r.details
 const title=methodName(r.method)+' · #'+r.id
 const intro='<h3>'+money(r.total)+'</h3>'
 if(r.paid){
 activeReceipt=''
 try{sessionStorage.removeItem(receiptKey())}catch{}
 if(data)shop()
 dialog.innerHTML='<h2>'+title+'</h2>'+intro+'<p>'+text('商戶已確認收款。','The merchant has confirmed payment.')+'</p>'+btn('close',tr('Done'))
 dialog.showModal()
 return
 }
 const url=c.link?new URL(c.link):null
 const details=intro+'<p>'+text('收款人','Payee')+' · <strong>'+esc(c.payee)+'</strong></p>'+
 (r.submitted?'<p>'+text('已提交交易編號，等候商戶核對。請勿重複付款。','Reference submitted. Awaiting merchant verification. Do not pay again.')+'</p>':
 '<p>'+text('付款前請核對收款人及金額。如可填寫備註，請填訂單編號。','Check the payee and amount. Include the order number if possible.')+'</p>'+
 (c.identifier?'<code>'+esc(c.identifier)+'</code>':'')+qrImage(c.qr)+
 (url?'<a class="light payLink" target="_blank" rel="noopener noreferrer" href="'+esc(c.link)+'">'+text('前往付款','Pay at')+' · '+esc(url.hostname)+' ↗</a>':'')+
 '<p>'+esc(c.note)+'</p>')
 if(r.submitted){
 dialog.innerHTML='<h2>'+title+'</h2>'+details+btn('receipt',text('更新狀態','Refresh status'))+' '+btn('close',tr('Done'),'light')
 if(!dialog.open)dialog.showModal()
 }else{
 popup(title,details+field('claim',text('付款後輸入交易編號','Enter transaction ID after payment'),'','maxlength="100"')+
 '<p>'+text('只填交易編號，切勿輸入密碼或一次性驗證碼。','Never enter passwords or one-time codes.')+'</p>',text('提交商戶核對','Submit for review'),async b=>{
 await api('receipt?store='+slug,{secret,claim:b.claim})
 notice(text('交易編號已提交，等候商戶核實。','Reference sent for verification.'))
 })
 }
}

const methodName=k=>({fps:text('轉數快 FPS','FPS'),payme:'PayMe',alipayhk:'AlipayHK',cash:tr('Pay on receipt'),stripe:'Stripe',paypal:'PayPal'})[k]
function plugins(d){
 return `<article><h3>${text('付款外掛','Payment plugins')}</h3><p>${text('選擇結帳方式，發布後生效。線上付款密鑰只可在伺服器設定。','Select payment options and publish to apply. Configure online credentials on the server.')}</p>
 <p>${text('香港收款方式需由商戶人手核對。先設定收款資料，再勾選、儲存及發布。','Hong Kong methods require manual reconciliation. Configure, select, save and publish.')}</p>
 ${['cash',...hkMethods,'stripe','paypal'].map(k=>{
 if(hkMethods.includes(k)){
 const c=d.collectionVersions?.[d.draftHK?.[k]]
 return `<div class="blockRow"><strong>${methodName(k)}</strong><span>${c?esc(c.payee):text('未設定','Setup needed')}</span>${btn('hk:'+k,text('設定','Set up'),'light')}<input type="checkbox" class="payOption" aria-label="${methodName(k)}" value="${k}" ${c?'':'disabled'} ${d.methods?.includes(k)?'checked':''}></div>`
 }
 const ready=k==='cash'||d.providers[k]
 return `<div class="blockRow"><strong>${methodName(k)}</strong><span>${k==='cash'?'':!ready?text('尚未設定','Setup needed'):d.providers.live?text('正式','Live'):text('測試','Test')}</span><input aria-label="${methodName(k)}" class="payOption" type="checkbox" value="${k}" ${ready&&(d.methods||['cash']).includes(k)?'checked':''} ${!ready?'disabled':''}></div>`
 }).join('')}
 <details><summary>${tr('Setup instructions')}</summary><p>${text('請主機管理員依 README 設定 PUBLIC_ORIGIN 及 PAYMENT_ACCOUNTS。先用測試帳戶，切勿把密鑰貼到商店資料或支援訊息。','Ask the host to configure PUBLIC_ORIGIN and PAYMENT_ACCOUNTS using the README. Start in test mode. Never paste keys into your profile or tickets.')}</p><code>${esc(d.slug)}</code></details>
 ${btn('savePayments',tr('Save draft'))}</article><article><h3>WhatsApp · Instagram</h3>${btn('tab:Profile',tr('Profile'),'light')} ${btn('tab:Design',tr('Design'),'light')}</article>`
}
function paymentOptions(d){
 return '<label>'+text('付款方式','Payment method')+'<select required name="payment">'+(d.methods||['cash']).map(k=>'<option value="'+k+'">'+methodName(k)+(hkMethods.includes(k)?text('（商戶核對）',' (manual verification)'):k!=='cash'&&d.test?text('（測試，不會收款）',' (test only)'):'')+'</option>').join('')+'</select></label>'
}
function orderControls(o){
 if(hkMethods.includes(o.payment)){
 const status=o.paid?text('已收款','Paid'):o.claim?text('待核對','Review payment'):text('待付款','Awaiting payment')
 return '<p>'+methodName(o.payment)+' · '+status+' · '+esc(o.transaction||o.claim||'—')+'</p>'+
 (o.status!=='Pending'?'':o.paid?btn('fulfill:'+o.id,tr('Mark fulfilled')):btn('confirmHK:'+o.id,text('核對入帳','Verify receipt')))
 }
 const online=o.payment&&o.payment!=='cash'
 return '<p>'+methodName(o.payment||'cash')+(online?' · '+(o.test?text('測試 · ','Test · '):'')+(o.paid?text('已付款','Paid'):text('未確認付款','Unconfirmed')):'')+'</p>'+
 (o.status!=='Pending'?'':online&&!o.paid?btn('recheck:'+o.id,o.payment==='paypal'?text('核對並收取已授權款項','Check and capture approved payment'):text('核對付款','Check payment')):o.test?'':btn('fulfill:'+o.id,tr('Mark fulfilled')))
}

function preview(d){
 const products=d.products.length?catalogue(d,true):'<p>'+tr('Add your first product to see it here.')+'</p>'
 return '<div class="preview '+d.theme+'">'+storefront(d,products)+'</div>'
}
function publishing(d){
 const ready=d.products.some(p=>p.stock)
 return `<article class="publish"><small>${d.live?tr('OPEN')+(d.changed?tr(' · UNPUBLISHED CHANGES'):''):tr('PRIVATE DRAFT')}</small>
 <h3>${d.live?tr('Your shop is open'):tr('Ready to open?')}</h3>
 <p>${local?tr('Local only. This link works on this Mac. Deploy Cartweft to a public host to share it with customers.'):tr('Publishing makes your shop available to visitors on this host.')}</p>
 ${d.live?'<a target="_blank" href="/s/'+d.slug+'">'+esc(shopUrl())+' ↗</a>':''}
 <div class="row">${!ready?btn('add',tr('Add stocked product')):!d.live||d.changed?btn('publish',d.live?tr('Publish changes'):tr('Publish & open shop')):''}
 ${d.live?btn('copy',tr('Copy link'),'light')+btn('pause',tr('Close shop'),'outline'):''}</div></article>`
}
function easy(d){
 const steps=[[tr('Add your products'),tr('Set prices and available quantities.'),'add',d.products.some(p=>p.stock)],[tr('Customise your shop'),tr('Choose colours, layout and pickup instructions.'),'settings',d.styled],[tr('Preview and publish'),tr('See the customer view before opening.'),'tab:Publish',d.live&&!d.changed]]
 return `<div class="split"><div><small>${tr('EASY MODE')} · ${steps.filter(x=>x[3]).length}${tr(' OF 3')}</small>${steps.map(([title,help,action,done],i)=>`<button class="step" data-action="${action}"><i>${done?'✓':i+1}</i><span>${title}<span>${help}</span></span>→</button>`).join('')}</div><div>${publishing(d)}</div></div>`
}
function integration(d){
 return `<article><small>GITHUB</small><h3>${esc(d.repo||tr('Connect a repository'))}</h3><p>${tr('Save a version of the published catalogue and design as JSON in your chosen repository. Orders, customers, owner keys and support tickets stay private. Each export creates a file on the default branch.')}</p>
 ${d.repo?'<a target="_blank" rel="noreferrer" href="https://github.com/'+esc(d.repo)+'">' +tr('View repository ↗')+'</a>':''}
 <div class="row">${btn('connect',d.repo?tr('Reconnect GitHub'):tr('Connect GitHub'))}${d.repo&&d.live?btn('push',tr('Export published shop'),'light'):''}${d.repo?btn('disconnect',tr('Disconnect'),'outline'):''}</div>
 ${!d.live?'<p>' +tr('Publish your shop to enable export.')+'</p>':''}</article>`
}
function customise(){
 popup(tr('Customise your shop'),field('name',tr('Shop name'),data.name)+field('intro',tr('Headline'),data.intro)+choose('theme',tr('Colour'),['Ocean','Forest','Plum','Ember','Ink'],data.theme)+choose('layout',tr('Product layout'),['Grid','List'],data.layout)+optional('banner',tr('Banner image URL (HTTPS)'),data.banner,'url')+optional('pickup',tr('Pickup instructions'),data.pickup)+optional('shipping',tr('Delivery fee HKD'),data.shipping==null?'':(data.shipping/100).toFixed(2))+optional('whatsapp','WhatsApp · 852XXXXXXXX',data.whatsapp)+'<div id="sample"></div>',tr('Save draft'),async b=>{b.shipping=b.shipping.trim()?cents(b.shipping):null;await update('settings',b);notice(tr('Saved to draft'))})
 const form=dialog.querySelector('form')
 form.oninput=()=>{
 const b=Object.fromEntries(new FormData(form))
 if(!b.banner.startsWith('https://'))b.banner=''
 dialog.querySelector('#sample').innerHTML=preview({...b,products:data.products.slice(0,2)})
 }
 form.oninput()
}

function dirtyProfile(){
 return document.querySelector('#profileForm')?.dataset?.dirty==='yes'
}
window.onbeforeunload=e=>{
 if(dirtyProfile()){e.preventDefault();e.returnValue=''}
}
function admin(){
 const d=data
 let body=''
 if(tab==='Profile')body=profileEditor(d,lang)
 if(tab==='Publish')body=publishing(d)+'<h3>' +tr('Draft preview')+'</h3>'+preview(d)
 if(tab==='Design')body=editor(d)
 if(tab==='Customers')body=customers(d)
 if(tab==='Plugins')body=plugins(d)
 if(tab==='GitHub')body=integration(d)
 if(tab==='Overview')body='<div class="queueSummary">'+text('每單每款上限','Limit per SKU')+' · '+mode.purchaseLimit+'  /  Turnstile · '+(mode.siteKey?text('已啟用','On'):text('未啟用','Off'))+'  /  '+text('目前等候結帳','Waiting for checkout')+' · '+d.queueSize+'</div>'+easy(d)+`<div class="grid">${[['Products',d.products.length],[tr('Pending orders'),d.orders.filter(o=>o.status==='Pending'&&!o.test).length],[tr('Ordered value'),money(d.orders.filter(o=>!o.test&&o.status!=='Failed').reduce((n,o)=>n+o.total,0))]].map(([a,b])=>`<article>${tr(a)}<h2>${b}</h2></article>`).join('')}</div><article><h3>${esc(d.name)}</h3><p>${esc(d.intro)}</p><div class="row">${btn('add',tr('Add product +'))}${btn('settings',tr('Edit storefront'),'light')}${btn('tab:Profile',tr('Profile'),'light')}</div></article>`
 if(tab==='Products')body='<p>' +tr('Product changes are saved as drafts. Publish to update your shop.')+'</p>'+`<div class="row">${btn('add',tr('Add product +'))}${btn('import',tr('Import CSV'),'light')}${btn('export',tr('Export CSV'),'light')}</div>`+d.products.map((p,i)=>`<article class="line"><div><strong>${esc(p.name)}</strong><p>${esc(p.sku)} · ${money(p.price)} · ${p.stock}${tr(' in stock')}</p></div>${btn('edit:'+i,tr('Edit'),'light')}${btn('remove:'+i,tr('Remove'),'outline')}</article>`).join('')
 if(tab==='Orders')body=d.orders.slice().reverse().map(o=>`<article><small>#${o.id} · ${tr(o.status)} · ${new Date(o.created).toLocaleString(lang==='en'?'en-HK':'zh-HK',{timeZone:'Asia/Hong_Kong'})}</small><h3>${money(o.total)}</h3>${esc(o.email)}<p>${tr(o.method||'Pickup')} · ${esc(o.address)} ${o.shipping?' · '+money(o.shipping):''}</p><p>${o.items.map(i=>i.qty+' × '+esc(i.name)).join(', ')}</p>${orderControls(o)}</article>`).join('')||'<p>' +tr('Orders will appear here.')+'</p>'
 if(tab==='Services')body=`<p>${tr('Submit requests 24/7. Replies appear here when your host responds.')}</p>${btn('ticket',tr('New request +'))}`+d.tickets.slice().reverse().map(t=>`<article><small>#${t.id} · ${tr(t.kind)}</small><p>${esc(t.message)}</p><strong>${esc(t.reply||tr('Awaiting reply'))}</strong></article>`).join('')
 if(tab==='Migration')body=`<article><h3>${tr('Move your catalogue')}</h3><p>${tr('Import up to 1,000 rows. Matching SKUs are replaced. Use HKD prices and optional HTTPS image links.')}</p><code>sku,name,price,stock,image</code><div class="row">${btn('import',tr('Import CSV'))}${btn('export',tr('Export CSV'),'light')}</div></article><article><h3>${tr('Data & integrations')}</h3><p>${tr('Download store data including customer emails and tickets. Keep this file private. See README for API access.')}</p>${btn('backup',tr('Download JSON'),'light')}</article>`
 main.className='dashboard'
 document.title=tr(tab)+' · '+d.name+' · Cartweft'
 main.innerHTML=`<aside>${brand}<div class="sideLinks">${tabs.map((t,i)=>btn('tab:'+t,'<span aria-hidden="true">'+['⌂','▤','♧','▦','◩','◎','⊞','↗','⇄','⑂','?'][i]+'</span>'+tr(t),t===tab?'current':'')).join('')}</div></aside>
 <div class="workspace"><header><strong>${esc(d.name)}</strong><small>${d.live?tr('OPEN'):tr('PRIVATE DRAFT')}${d.changed?' •':''}</small>${language()}${d.live?'<a href="/s/'+d.slug+'" target="_blank">'+tr('View shop ↗')+'</a>':''}${btn('logout',tr('Sign out'),'outline')}</header>
 <section><div class="pageHead"><h2>${tr(tab)}</h2>${tab==='Publish'?'':btn('tab:Publish',tr('Publish')+' ↗')}</div>${body}</section></div>`
 if(tab==='Customers')document.querySelector('#findCustomer').oninput=e=>{
 for(const row of document.querySelectorAll('[data-buyer]'))row.hidden=!row.textContent.toLowerCase().includes(e.target.value.toLowerCase())
 }
 if(tab==='Profile'){
 const form=document.querySelector('#profileForm')
 if(form?.elements)wireProfile(form,async values=>{
  const {name,whatsapp,...profile}=values
  await api('profile',{profile,name,whatsapp,lang})
  form.dataset.dirty='no'
  await refresh()
  notice(tr('Profile saved. Publish to update your shop.'))
 })
 }
}
function shop(){
 const d=data
 document.title=d.name
 const categories=[...new Set(d.products.map(p=>p.category).filter(Boolean))]
 main.className=d.theme
 const products=`<input type="search" id="search" placeholder="${tr('Search products')}" aria-label="${tr('Search products')}" value="${esc(filter)}"><div class="row categories">${['',...categories].map((c,i)=>btn('category:'+i,esc(c||tr('All')),category===c?'':'light')).join('')}</div><div id="results"></div>`
 main.innerHTML=`<header>${language()}<strong>${esc(d.name)}</strong>${shown(d,'profile')&&Object.keys(d.profile||{}).some(k=>!['Instagram','Facebook','Threads','YouTube','TikTok','X','LinkedIn','other'].includes(k))?'<a href="#store-info">'+tr('Profile')+'</a>':''}${mode.owner===d.slug?'<a href="/admin">' +tr('Manage shop')+'</a>':''}${btn('cart',tr('Cart (')+[...cart.values()].reduce((a,b)=>a+b,0)+(lang==='en'?')':'）'))}</header><section>${activeReceipt?btn('receipt',text('查看付款資料及狀態','View payment details and status'),'light'):''}${storefront(d,products)}</section><footer>${tr('Powered by ')}${brand}</footer>`
 const render=()=>{const el=document.querySelector('#results');el.innerHTML=catalogue(d);if(!el.querySelector('article'))el.textContent=tr('No matching products')}
 document.querySelector('#search').oninput=e=>{filter=e.target.value;render()}
 render()
}
function download(name,content){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function cents(v){
 if(!/^\d+(\.\d{1,2})?$/.test(v))throw Error(tr('Enter an HKD price with up to two decimals'))
 return Math.round(Number(v)*100)
}
function csv(text){
 const rows=[];let row=[],value='',quoted=false
 for(let i=0;i<text.length;i++){
 const c=text[i]
 if(c==='"'){
 if(quoted&&text[i+1]==='"'){value+='"';i++}else quoted=!quoted
 }else if(!quoted&&(c===','||c==='\n')){
 row.push(value.trim());value=''
 if(c==='\n'){rows.push(row);row=[]}
 }else value+=c
 }
 row.push(value.trim());rows.push(row)
 if(quoted||!/^sku,name,price,stock(,image)?$/.test(rows.shift().join(',').toLowerCase()))throw Error(tr('Check CSV header and quotes'))
 return rows.filter(r=>r.some(Boolean)).map(([sku,name,price,stock,image,...extra])=>{
 if(extra.length||!/^\d+$/.test(stock))throw Error(tr('Check CSV columns and stock'))
 return {sku,name,price:cents(price),stock:Number(stock),image}
 })
}
async function refresh(){
 const next=await api('admin')
 if(data?.slug!==next.slug)ghKey=''
 data=next
 const path='/admin/'+tab.toLowerCase()
 if(location.pathname!==path)history.pushState({},'',path)
 admin()
}
async function update(path,body){await api(path,body);await refresh()}
async function act(action){
 const [a,id]=action.split(':'),p=data?.products[id]
 if(['tab','lang','logout'].includes(a)&&dirtyProfile()){
 if(!confirm(tr('Discard unsaved changes?')))return
 document.querySelector('#profileForm').dataset.dirty='no'
 }
 if(a==='lang'){
 lang=lang==='en'?'zh-HK':'en'
 try{localStorage.setItem('epress.lang',lang)}catch{}
 applyLanguage()
 if(location.pathname.startsWith('/s/')){if(data)shop();else location.reload()}
 else if(data)admin()
 else home()
 return
 }
 if(a==='card'||a==='dropCard'){
 const list=structuredClone(blocks(data)),c=list[id]||{}
 const save=()=>update('blocks',{blocks:list,announcement:data.announcement})
 if(a==='dropCard'){
 if(confirm(tr('Remove ')+c.title+'?')){list.splice(Number(id),1);await save()}
 return
 }
 return popup(text('自訂圖文','Custom content'),field('title',tr('Headline'),c.title)+optional('image',tr('Image URL (optional)'),c.image,'url')+
 '<label>'+tr('Description')+'<textarea name="body" maxlength="3000">'+esc(c.body)+'</textarea></label>'+
 optional('label',text('按鈕文字','Button label'),c.label)+optional('link',text('按鈕網址（HTTPS）','Button URL (HTTPS)'),c.link,'url'),tr('Save draft'),async b=>{
 const card={...b,key:'custom',show:c.show??true}
 if(id===undefined)list.splice(list.findIndex(x=>x.key==='catalogue'),0,card)
 else list[id]=card
 await save()
 })
 }
 if(['up','down','toggle'].includes(a)){
 const list=structuredClone(blocks(data)),i=Number(id)
 if(a==='toggle')list[i].show=!list[i].show
 else list.splice(i+(a==='up'?-1:1),0,...list.splice(i,1))
 try{await update('blocks',{blocks:list,announcement:data.announcement})}catch(e){admin();throw e}
 return
 }
 if(a==='announcement')return popup(text('店面公告','Announcement'),'<textarea name="announcement" maxlength="500">'+esc(data.announcement)+'</textarea>',tr('Save draft'),b=>update('blocks',{blocks:blocks(data),announcement:b.announcement.trim()}))
 if(a==='buyer'){
 const c=buyers(data)[id]
 return popup(esc(c.email),optional('name',text('顧客姓名','Customer name'),c.name)+'<label>'+text('內部備註','Private note')+'<textarea name="note" maxlength="1500">'+esc(c.note)+'</textarea></label><label><input type="checkbox" name="vip" '+(c.vip?'checked':'')+'> VIP</label>',text('儲存','Save'),b=>update('customer',{...b,email:c.email,vip:!!b.vip}))
 }
 if(a==='hk')return editHK(id)
 if(a==='receipt')return showHK(activeReceipt)
 if(a==='confirmHK')return confirmHK(data.orders.find(o=>o.id===Number(id)))
 if(a==='savePayments'){
 const methods=[...document.querySelectorAll('.payOption:checked')].map(x=>x.value)
 if(!methods.length)return notice(text('請選擇至少一種付款方式','Select at least one method'))
 await update('plugins',{methods});return notice(tr('Saved to draft'))
 }
 if(a==='recheck'){await api('recheck',{id:Number(id)});return refresh()}
 if(a==='close')return dialog.close()
 if(a==='setup')return popup(tr('Run Cartweft'),'<p>' +tr('From the source folder using Node 22.18+ on macOS or Linux, start a separate instance with a fresh database.')+'</p><code>DB=new.sqlite PORT=3101 MODE='+(mode.cloud?'self':'cloud')+' npm start</code>',tr('Done'),()=>{})
 if(a==='create'){popup(tr('Create your store'),field('name',tr('Store name'))+field('slug',tr('Shop address · /s/'),'','pattern="[a-z0-9][a-z0-9\\-]{1,39}" placeholder="my-shop"'),tr('Create store'),async b=>{
 const {token}=await api('create?store='+encodeURIComponent(b.slug),{...b,lang})
 await refresh()
 setTimeout(()=>{dialog.innerHTML='<h2>' +tr('Save your owner key')+'</h2><p>' +tr('This is your only sign-in credential. Save it privately now.')+'</p><code>'+token+'</code>'+btn('close',tr('I saved my key'));dialog.showModal()},0)
 })
 challengeBox('register')
 const name=dialog.querySelector('[name=name]'),slug=dialog.querySelector('[name=slug]')
 const fallback='store-'+Math.random().toString(36).slice(2,9)
 let auto=true
 slug.oninput=()=>auto=false
 name.oninput=()=>{if(auto){const v=name.value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40);slug.value=v.length>1?v:fallback}}
 return
 }
 if(a==='admin'){try{await refresh()}catch{popup(tr('Store admin'),field('key',tr('Owner key'),'','type="password"'),tr('Sign in'),async b=>{await api('login',{},b.key);await refresh()})}}
 if(a==='logout'){await api('logout',{});location.href='/'}
 if(a==='tab'){tab=id;await refresh()}
 if(a==='settings')return customise()
 if(a==='publish'){
 await update('publish',{})
 notice(tr('Shop published'))
 return location.assign('/s/'+data.slug)
 }
 if(a==='pause'&&confirm(tr('Close the shop and stop new orders? Your data will be kept.')))await update('close',{})
 if(a==='copy'){await navigator.clipboard.writeText(shopUrl());notice(tr('Shop link copied'))}
 if(a==='connect'||a==='push'){
 if(!isSecureContext)throw Error(tr('Use HTTPS or localhost to connect to GitHub'))
 const push=a==='push'
 if(push&&ghKey){
 if(!confirm(tr('Commit your published catalogue and design to ')+data.repo+'?'))return
 await github(data.repo,ghKey,data.live)
 return notice(tr('Published shop exported to GitHub'))
 }
 return popup(push?tr('Export to GitHub'):tr('Connect GitHub'),field('repo',tr('Repository'),data.repo||'',push?'readonly':'placeholder="owner/shop"')+'<p>' +tr('Use a fine-grained token for just this repository with Contents read and write. The token goes directly to GitHub and stays in memory until you disconnect or reload.')+'</p><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">' +tr('Create token on GitHub ↗')+'</a>'+field('token',tr('GitHub token'),'','type="password" autocomplete="off"'),push?tr('Commit export'):tr('Verify and connect'),async b=>{
 await github(b.repo,b.token,push?data.live:null)
 if(!push)await update('repo',{repo:b.repo})
 ghKey=b.token
 notice(push?tr('Export complete'):tr('Repository connected'))
 })
 }
 if(a==='disconnect'){ghKey='';await update('repo',{repo:''})}
 if(a==='add'||a==='edit')popup(p?tr('Edit product'):tr('Add product'),field('sku',tr('SKU'),p?.sku||'CW-'+Date.now().toString(36).toUpperCase(),p?'readonly':'')+field('name',tr('Name'),p?.name)+optional('category',tr('Category'),p?.category)+optional('description',tr('Description'),p?.description)+field('price',tr('Price (HKD)'),p?(p.price/100).toFixed(2):'')+field('stock',tr('Stock'),p?.stock,'type="number" min="0"')+'<label>' +tr('Photo')+'<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label><label>' +tr('Image URL (optional)')+'<input name="image" type="url" value="'+esc(p?.image?.startsWith('data:')?'':p?.image)+'"></label>',tr('Save product'),async b=>{
 if(b.photo?.size){
 if(b.photo.size>12000000)throw Error(tr('Choose a photo under 12 MB'))
 const bitmap=await createImageBitmap(b.photo)
 const canvas=document.createElement('canvas'),ratio=Math.min(1,850/Math.max(bitmap.width,bitmap.height))
 canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio))
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close()
 b.image=canvas.toDataURL('image/jpeg',.73)
 if(b.image.length>=350000)throw Error(tr('Try a smaller photo'))
 }else if(!b.image&&p?.image?.startsWith('data:'))b.image=p.image
 delete b.photo
 if(p)b.previousStock=p.stock
 if(!p&&data.products.some(x=>x.sku===b.sku.trim()))throw Error(tr('SKU already exists'))
 tab='Products';return update('products',{previousStock:b.previousStock,products:[{...b,price:cents(b.price),stock:Number(b.stock)}]})
 })
 if(a==='remove'&&confirm(tr('Remove ')+p.name+'?'))await update('remove',{sku:p.sku})
 if(a==='fulfill')await update('fulfill',{id:Number(id)})
 if(a==='ticket')popup(tr('New request'),choose('kind',tr('Type'),['Support','Migration','Feature request','Integration'],'Support')+'<label>' +tr('Details')+'<textarea name="message" required maxlength="2000"></textarea></label>',tr('Submit'),b=>update('ticket',b))
 if(a==='backup')download('store.json',JSON.stringify(data,null,2))
 if(a==='export')download('products.csv','sku,name,price,stock,image\n'+data.products.map(p=>[p.sku,p.name,(p.price/100).toFixed(2),p.stock,p.image].map(v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\n'))
 if(a==='import')popup(tr('Import CSV'),'<code>sku,name,price,stock,image</code><p>' +tr('Matching SKUs will be overwritten.')+'</p><input type="file" name="file" required accept=".csv">',tr('Import'),async b=>{
 const products=csv(await b.file.text())
 if(!confirm(tr('Import ')+products.length+tr(' rows and replace matching SKUs?')))throw Error(tr('Import cancelled'))
 tab='Products';await update('products',{products})
 })
 if(a==='category'){
 category=['',...new Set(data.products.map(p=>p.category).filter(Boolean))][Number(id)]
 shop()
 }
 if(a==='buy'){
 const n=cart.get(id)||0
 if(n>=Math.min(p.stock,mode.purchaseLimit||999))return notice(tr('Maximum available quantity reached'))
 cart.set(id,n+1);shop();notice(tr('Added to cart'))
 }
 if(a==='less'||a==='more'){
 const qty=cart.get(id)+(a==='less'?-1:1)
 if(qty>Math.min(p.stock,mode.purchaseLimit||999))return dialog.querySelector('[role=alert]').textContent=tr('Maximum available quantity reached')
 if(qty)cart.set(id,qty);else cart.delete(id)
 dialog.close();shop()
 if(cart.size)await act('cart')
 return
 }
 if(a==='clear'){cart.clear();dialog.close();shop()}
 if(a==='cart'){
 if(!cart.size)return notice(tr('Your cart is empty'))
 if(data.methods?.length===0)return notice(tr('Payment unavailable'))
 const items=[...cart].map(([i,qty])=>({...data.products[i],qty}))
 const subtotal=items.reduce((s,i)=>s+i.price*i.qty,0)
 const options=data.shipping==null?'':'<label>' +tr('Fulfilment')+'<select name="method"><option value="pickup">' +tr('Pickup')+'</option><option value="delivery">' +tr('Delivery + ')+''+money(data.shipping)+'</option></select></label><label hidden id="destination">' +tr('Address')+'<input name="address" maxlength="400"></label>'
 popup(tr('Checkout'),items.map((i,n)=>'<div class="row">'+btn('less:'+Array.from(cart.keys())[n],'−','light').replace('<button','<button type="button"')+i.qty+btn('more:'+Array.from(cart.keys())[n],'+','light').replace('<button','<button type="button"')+esc(i.name)+' · '+money(i.qty*i.price)+'</div>').join('')+btn('clear',tr('Empty cart'),'light').replace('<button','<button type="button"')+'<input class="botfield" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">'+options+paymentOptions(data)+field('email',tr('Email'),'','type="email"')+profileView(data,lang,true),tr('Place order · ')+money(subtotal),async b=>{
 const o=await checkout({...b,shipping:data.shipping,items:items.map(({sku,price,qty})=>({sku,price,qty}))})
 if(o.redirect){location.assign(o.redirect);return}
 if(o.secret){
 activeReceipt=o.secret
 try{sessionStorage.setItem(receiptKey(),o.secret)}catch{}
 }
 cart.clear()
 for(const item of items)data.products.find(p=>p.sku===item.sku).stock-=item.qty
 shop()
 if(o.secret){setTimeout(()=>showHK(o.secret).catch(e=>notice(e.message)),0);return}
 setTimeout(()=>{dialog.innerHTML='<h2>' +tr('Order #')+''+o.id+'' +tr(' received')+'</h2><p>'+money(o.total)+' · '+tr('Pay on receipt')+'</p><p>'+esc(b.method==='delivery'?tr('Delivery to ')+b.address:data.pickup||tr('The seller will arrange collection by email.'))+'</p>'+btn('close',tr('Continue shopping'));dialog.showModal()},0)
 })
 challengeBox('checkout')
 const method=dialog.querySelector('[name=method]')
 if(method)method.onchange=()=>{
 const delivery=method.value==='delivery'
 dialog.querySelector('#destination').hidden=!delivery
 dialog.querySelector('[name=address]').required=delivery
 dialog.querySelector('button:not([type=button])').textContent=tr('Place order · ')+money(subtotal+(delivery?data.shipping:0))
 }
 }
}
document.onclick=async e=>{
 const el=e.target.closest('[data-action]')
 if(!el||el.disabled)return
 el.disabled=true
 try{await act(el.dataset.action)}catch(error){notice(tr(error.message))}
 finally{el.disabled=false}
}
if(location.pathname.startsWith('/s/')){
 try{activeReceipt=sessionStorage.getItem(receiptKey())||''}catch{}
 const ref=new URLSearchParams(location.search).get('payment')
 if(ref){
 const slug=encodeURIComponent(location.pathname.slice(3))
 try{
 const r=await api('verify?store='+slug,{reference:ref})
 notice((r.test?'TEST · ':'')+text('付款已確認','Payment confirmed')+' #'+r.id)
 history.replaceState({},'',location.pathname)
 }catch{notice(text('付款尚未確認，請勿重複付款，請聯絡商戶。','Payment unconfirmed. Contact the store before paying again.'))}
 }
 try{data=await api('shop?store='+encodeURIComponent(location.pathname.slice(3)));shop()}catch(e){main.innerHTML=language()+'<p>'+esc(tr(e.message))+'</p>'}
}else if(location.pathname.startsWith('/admin')){
 tab=tabs.find(t=>t.toLowerCase()===location.pathname.split('/')[2])||'Overview'
 home();await act('admin')
 }else if(mode.owner&&location.pathname==='/'&&!location.hash)await act('admin')
 else home()
window.onpopstate=()=>{
 if(location.pathname==='/'&&location.hash&&main.className!=='dashboard')return
 if(location.pathname.startsWith('/s/')&&data?.slug&&location.pathname==='/s/'+data.slug)return
 location.reload()
}
