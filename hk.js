export const hkMethods=['fps','payme','alipayhk']
export function validateHK(method,b){
 const fail=msg=>{throw Object.assign(new Error(msg),{code:400})}
 const read=(k,max)=>{
  const value=b[k]??''
  if(typeof value!=='string'||value.length>max)fail('Invalid input')
  return value.trim()
 }
 if(!hkMethods.includes(method))fail('Payment unavailable')
 const payee=read('payee',100),note=read('note',500),qr=read('qr',700000)
 const identifier=method==='fps'?read('identifier',128):''
 const link=read('link',1500)
 if(!payee||!(qr||identifier||link))fail('Missing collection details')
 if(qr&&!/^data:image\/(png|jpeg);base64,(iVBORw0KGgo|\/9j\/)[A-Za-z0-9+/]*={0,2}$/.test(qr))fail('Invalid QR image')
 if(link){
  let u
  try{u=new URL(link)}catch{fail('Invalid payment link')}
  if(!/^https:\/\//.test(link)||u.username||u.password||/[\s\\]/.test(link))fail('Invalid payment link')
 }
 return {payee,identifier,qr,link,note}
}
