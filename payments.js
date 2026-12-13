// Credentials are provisioned per store by the host. Never return them to a client.
function config(slug){
 const accounts=JSON.parse(process.env.PAYMENT_ACCOUNTS||'{}')
 return Object.hasOwn(accounts,slug)?accounts[slug]:{}
}
export function available(slug){
 const c=config(slug),live=c.live===true
 const ready=/^https:\/\/[\w.-]+(:\d+)?$/.test(process.env.PUBLIC_ORIGIN||'')
 return {live,stripe:ready&&!!c.stripe?.startsWith(live?'sk_live_':'sk_test_'),paypal:ready&&!!(c.paypalId&&c.paypalSecret)}
}
async function json(url,headers,body){
 const r=await fetch(url,{method:body?'POST':'GET',headers,body,redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error('Provider unavailable')
 return r.json()
}
async function paypal(c){
 const base=c.live===true?'https://api-m.paypal.com':'https://api-m.sandbox.paypal.com'
 const token=await json(base+'/v1/oauth2/token',{Authorization:'Basic '+Buffer.from(c.paypalId+':'+c.paypalSecret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},'grant_type=client_credentials')
 return (path,body,requestId)=>json(base+'/v2/checkout/orders'+path,{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json',Prefer:'return=representation',...(requestId?{'PayPal-Request-Id':requestId}:{})},body&&JSON.stringify(body))
}
export async function startPayment(slug,o){
 const c=config(slug),back=process.env.PUBLIC_ORIGIN+'/s/'+slug
 const success=back+'?payment='+o.reference
 if(o.payment==='stripe'){
  const s=await json('https://api.stripe.com/v1/checkout/sessions',{Authorization:'Bearer '+c.stripe,'Idempotency-Key':o.reference,'Content-Type':'application/x-www-form-urlencoded'},new URLSearchParams({
   mode:'payment',success_url:success,cancel_url:back,client_reference_id:o.reference,
   'line_items[0][price_data][currency]':'hkd','line_items[0][price_data][unit_amount]':String(o.total),
   'line_items[0][price_data][product_data][name]':slug+' #'+o.id,'line_items[0][quantity]':'1'
  }))
  if(s.id&&s.url?.startsWith('https://checkout.stripe.com/'))return {id:s.id,url:s.url}
 }else{
  const call=await paypal(c)
  const s=await call('',{intent:'CAPTURE',purchase_units:[{reference_id:o.reference,amount:{currency_code:'HKD',value:(o.total/100).toFixed(2)}}],payment_source:{paypal:{experience_context:{return_url:success,cancel_url:back,user_action:'PAY_NOW',shipping_preference:'NO_SHIPPING'}}}},o.reference)
  const url=s.links?.find(x=>['payer-action','approve'].includes(x.rel))?.href
  if(s.id&&/^https:\/\/www\.(sandbox\.)?paypal\.com\//.test(url))return {id:s.id,url}
 }
 throw Error('Checkout unavailable')
}
export async function verifyPayment(slug,o){
 const c=config(slug),id=encodeURIComponent(o.providerId)
 if(!o.providerId||o.test!==(c.live!==true))return false
 if(o.payment==='stripe'){
  const s=await json('https://api.stripe.com/v1/checkout/sessions/'+id,{Authorization:'Bearer '+c.stripe})
  return s.id===o.providerId&&s.client_reference_id===o.reference&&s.livemode===!o.test&&s.payment_status==='paid'&&s.currency==='hkd'&&s.amount_total===o.total
 }
 const call=await paypal(c)
 let s=await call('/'+id)
 const matches=a=>a?.currency_code==='HKD'&&a.value===(o.total/100).toFixed(2)
 if(s.id!==o.providerId||s.purchase_units?.length!==1||s.purchase_units[0].reference_id!==o.reference||!matches(s.purchase_units[0].amount))return false
 if(s.status==='APPROVED')s=await call('/'+id+'/capture',{},o.reference+'-cap')
 const captures=s.purchase_units?.[0]?.payments?.captures
 return s.id===o.providerId&&s.status==='COMPLETED'&&captures?.length===1&&captures[0].status==='COMPLETED'&&matches(captures[0].amount)
}
