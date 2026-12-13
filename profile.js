// Only these fields can enter a public profile.
const contact=['company','about','phone','email','address','map','website']
const social=['Instagram','Facebook','Threads','YouTube','TikTok','X','LinkedIn','other']
const policies=['terms','privacy','returns','delivery','payment','faq']
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const modes=['hidden','open','closed','allDay']
const labels={
 company:['公司名稱','Company name'],about:['商店介紹','About us'],phone:['聯絡電話','Phone'],email:['客服電郵','Customer service email'],address:['門市地址','Store address'],map:['地圖連結','Map'],website:['官方網站','Website'],other:['其他連結','Other link'],
 terms:['條款及細則','Terms and conditions'],privacy:['私隱政策','Privacy policy'],returns:['退換貨及退款政策','Returns and refunds'],delivery:['送貨及自取政策','Shipping and pickup'],payment:['付款方式','Payment methods'],faq:['常見問題','FAQs'],
 hidden:['不顯示','Hidden'],open:['指定時間','Set hours'],closed:['休息','Closed'],allDay:['全日營業','Open 24 hours'],
 hours:['營業時間（香港時間）','Opening hours (Hong Kong time)'],note:['假期及特別安排','Holiday hours and exceptions'],social:['社交平台','Social media'],contact:['商店及聯絡資料','Store and contact details'],policies:['條款、政策及常見問題','Terms, policies and FAQs'],
 start:['開始','Opens'],end:['結束','Closes'],next:['翌日 ','Next day '],copy:['套用星期一至所有日子','Copy Monday to all days'],
 hint:['只填寫希望公開的資料。留空可隱藏欄位。發布後，資料亦會包含在 GitHub 網店匯出檔案內。','Only enter public information. Leave fields blank to hide them. Published details are included in GitHub storefront exports.'],
 policyHint:['請填寫適用於你商店的內容。顧客可在網店及結帳時閱讀。','Enter your own policies. Customers can read them in your shop and at checkout.'],
 save:['儲存草稿','Save draft'],title:['商店資料','Store information'],name:['網店名稱','Shop name'],whatsapp:['WhatsApp 號碼（包括地區碼）','WhatsApp including country code'],
 bad:['請檢查此欄位','Check this field'],timeError:['請填寫不同的開始及結束時間。全日營業請選「全日營業」。','Choose different opening and closing times or select Open 24 hours.'],
 linkError:['請輸入有效的 HTTPS 網址','Enter a valid HTTPS URL']
}
days.forEach((day,i)=>labels[day]=['星期'+'一二三四五六日'[i],day])
const label=(k,lang)=>labels[k]?.[lang==='en'?1:0]??k
const urlKeys=['map','website',...social]
const fields=[...contact,...social,...policies,'note']
const limit=k=>policies.includes(k)?20000:k==='about'?3000:urlKeys.includes(k)?1500:k==='phone'?40:500
const isUrl=x=>{
 try{const u=new URL(x);return /^https:\/\//i.test(x)&&!/[\s\\]/.test(x)&&!u.username&&!u.password&&u.protocol==='https:'}
 catch{return false}
}
export function cleanProfile(input,lang='zh-HK'){
 const out={}
 function fail(k,error='bad'){
  const name=k.split('_')[0]
  throw new Error(label(name,lang)+' · '+label(error,lang))
 }
 for(const k of fields){
  const v=input[k]??''
  if(typeof v!=='string'||v.length>limit(k))fail(k)
  const value=v.trim()
  if(!value)continue
  if(urlKeys.includes(k)&&!isUrl(value))fail(k,'linkError')
  if(k==='email'&&!/^[^\s@?#]+@[^\s@?#]+\.[^\s@?#]+$/.test(value))fail(k)
  if(k==='phone'&&(!/^[+\d ().-]+$/.test(value)||!/[0-9]/.test(value)))fail(k)
  out[k]=value
 }
 for(const day of days){
  const mode=input[day]??'hidden'
  if(!modes.includes(mode))fail(day)
  if(mode==='hidden')continue
  out[day]=mode
  if(mode==='open'){
   const a=input[day+'_start'],b=input[day+'_end']
   if(a===b||![a,b].every(x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x)))fail(day,'timeError')
   out[day+'_start']=a;out[day+'_end']=b
  }
 }
 return out
}
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function profileEditor(d,lang){
 const p=d.profile||{},t=k=>label(k,lang)
 const field=k=>{
  const v=esc(p[k]),url=urlKeys.includes(k)
  const box=['about','address','note',...policies].includes(k)
  return `<label>${t(k)}${box?`<textarea rows="${policies.includes(k)?6:3}" name="${k}" maxlength="${limit(k)}">${v}</textarea>`:`<input type="${url?'url':k==='email'?'email':k==='phone'?'tel':'text'}" maxlength="${limit(k)}" name="${k}" value="${v}" ${url?'placeholder="https://"':''}>`}</label>`
 }
 const group=(title,body)=>`<article><h3>${t(title)}</h3>${body}</article>`
 const grid=keys=>'<div class="profileGrid">'+keys.map(field).join('')+'</div>'
 const schedule=days.map(day=>{
  const mode=p[day]||'hidden'
  return `<div class="day"><label>${t(day)}<select name="${day}">${modes.map(m=>`<option value="${m}" ${m===mode?'selected':''}>${t(m)}</option>`).join('')}</select></label>
  ${['start','end'].map((key,i)=>`<label ${mode==='open'?'':'hidden'}>${t(key)}<input aria-label="${t(day)} ${t(key)}" type="time" name="${day}_${key}" value="${esc(p[day+'_'+key]||(i?'18:00':'09:00'))}"></label>`).join('')}</div>`
 }).join('')
 return `<form id="profileForm"><p>${t('hint')}</p>
 ${group('contact',`<label>${t('name')}<input name="name" maxlength="100" required value="${esc(d.name)}"></label>`+grid(contact))}
 ${group('hours','<button type="button" class="light" id="repeatHours">'+t('copy')+'</button>'+schedule+field('note'))}
 ${group('social',`<label>${t('whatsapp')}<input name="whatsapp" inputmode="numeric" pattern="[0-9]{8,15}" placeholder="852XXXXXXXX" value="${esc(d.whatsapp)}"></label>`+grid(social))}
 ${group('policies','<p>'+t('policyHint')+'</p>'+policies.map(field).join(''))}
 <div class="profileSave"><span role="status"></span><button type="submit">${t('save')}</button></div></form>`
}
export function wireProfile(form,save){
 function sync(day){
  const active=form.elements[day].value==='open'
  for(const key of ['start','end']){
   const input=form.elements[day+'_'+key]
   input.parentElement.hidden=!active
   input.required=active
  }
 }
 for(const day of days){
  sync(day)
  form.elements[day].onchange=()=>sync(day)
 }
 form.querySelector('#repeatHours').onclick=()=>{
  for(const day of days.slice(1)){
   for(const suffix of ['','_start','_end'])form.elements[day+suffix].value=form.elements['Monday'+suffix].value
   sync(day)
  }
  form.dispatchEvent(new Event('input'))
 }
 const submit=form.querySelector('[type=submit]'),status=form.querySelector('[role=status]')
 form.oninput=()=>{form.dataset.dirty='yes';status.textContent=''}
 form.onsubmit=async event=>{
  event.preventDefault()
  if(submit.disabled)return
  submit.disabled=true
  const values=Object.fromEntries(new FormData(form))
  try{await save(values)}
  catch(error){status.textContent=error.message}
  finally{submit.disabled=false}
 }
}
export function profileView(d,lang,onlyPolicies=false){
 const p=d.profile||{},t=k=>label(k,lang)
 const link=k=>isUrl(p[k])?`<a target="_blank" rel="noopener noreferrer" href="${esc(p[k])}">${t(k)} ↗</a>`:''
 const info=k=>p[k]?`<p>${esc(p[k])}</p>`:''
 const policy=policies.filter(k=>p[k]).map(k=>`<details><summary>${t(k)}</summary>${info(k)}</details>`).join('')
 if(onlyPolicies)return policy?'<div class="shopInfo">'+policy+'</div>':''
 if(!Object.keys(p).length)return ''
 const contactBox=info('company')+info('about')+info('address')+
 (p.phone?'<a href="tel:'+esc(p.phone.replace(/[^0-9+]/g,''))+'">'+esc(p.phone)+'</a>':'')+
 (p.email?'<a href="mailto:'+esc(p.email)+'">'+esc(p.email)+'</a>':'')+link('map')+link('website')
 const hours=days.filter(day=>p[day]).map(day=>{
  const a=p[day+'_start'],b=p[day+'_end']
  return `<div class="hoursRow"><span>${t(day)}</span><strong>${p[day]==='open'?a+' – '+(b<a?t('next'):'')+b:t(p[day])}</strong></div>`
 }).join('')+info('note')
 const group=(key,html)=>html?'<div><h3>'+t(key)+'</h3>'+html+'</div>':''
 return `<div class="shopInfo" id="store-info"><h2>${t('title')}</h2><div class="grid">${group('contact',contactBox)}${group('hours',hours)}${group('social',social.map(link).join(''))}</div>${policy}</div>`
}
