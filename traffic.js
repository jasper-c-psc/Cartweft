import {isIP} from 'node:net'
export function source(req){
 const ip=req.socket?.remoteAddress||'local'
 // Only an explicitly configured immediate proxy may assert a single client IP.
 const value=req.headers['x-real-ip']
 return process.env.TRUSTED_PROXY_IP===ip&&typeof value==='string'&&isIP(value)?value:ip
}
export class Limits{
 constructor(max=30000){this.max=max;this.map=new Map()}
 allow(key,limit,ms=60000,now=Date.now()){
  let entry=this.map.get(key)
  if(!entry||entry.end<=now){
   if(!entry&&this.map.size>=this.max)return false
   entry={count:0,end:now+ms}
   this.map.set(key,entry)
  }
  return ++entry.count<=limit
 }
 sweep(now=Date.now()){
  for(const [key,e] of this.map)if(e.end<=now)this.map.delete(key)
 }
}
export class WaitingRoom{
 constructor(rate=8,capacity=300){
  this.rate=rate;this.capacity=capacity;this.waiting=new Map()
  this.window=0;this.used=0;this.inFlight=0;this.admitted=0
 }
 sweep(now){
  for(const [id,expires] of this.waiting)if(expires<=now)this.waiting.delete(id)
  if(now>=this.window){this.window=now+1000;this.used=0}
 }
 enter(id,now=Date.now()){
  this.sweep(now)
  if(!this.waiting.has(id)&&this.waiting.size>=this.capacity)return {full:true}
  this.waiting.set(id,now+20000)
  const position=[...this.waiting.keys()].indexOf(id)+1
  const free=Math.min(this.rate-this.used,this.rate-this.inFlight)
  // The oldest cohort can enter concurrently even if their polls arrive out of order.
  if(position>free)return {position,retry:2}
  this.waiting.delete(id)
  this.used++;this.inFlight++;this.admitted++
  return {admit:true}
 }
}
const rate=Number(process.env.CHECKOUT_RATE||8)
if(!Number.isInteger(rate)||rate<1||rate>100)throw Error('CHECKOUT_RATE must be 1–100')
export const limits=new Limits(),rooms=new Map()
export function roomFor(slug){
 if(!rooms.has(slug)){
  if(rooms.size>=1000)return null
  rooms.set(slug,new WaitingRoom(rate))
 }
 return rooms.get(slug)
}
setInterval(()=>{
 const now=Date.now()
 limits.sweep(now)
 for(const [key,room] of rooms){
  room.sweep(now)
  if(!room.inFlight&&!room.waiting.size&&!room.used)rooms.delete(key)
 }
},15000).unref()

export const siteKey=process.env.TURNSTILE_SITE_KEY||''
if(Boolean(siteKey)!==Boolean(process.env.TURNSTILE_SECRET)||siteKey&&!process.env.PUBLIC_ORIGIN)throw Error('Set both Turnstile keys and PUBLIC_ORIGIN')
const passes=new Map()
export async function passedChallenge(id,token,action){
 if(!siteKey)return true
 if(action==='checkout'&&passes.get(id)>Date.now())return true
 if(typeof token!=='string'||!token||token.length>2048)return false
 const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
  method:'POST',body:new URLSearchParams({secret:process.env.TURNSTILE_SECRET,response:token}),
  signal:AbortSignal.timeout(6000),redirect:'error'
 })
 if(!response.ok)return false
 const data=await response.json()
 if(data.success!==true||data.action!==action||data.hostname!==new URL(process.env.PUBLIC_ORIGIN).hostname)return false
 if(action==='checkout'){
 if(passes.size>=5000)passes.delete(passes.keys().next().value)
 passes.set(id,Date.now()+900000)
 }
 return true
}
