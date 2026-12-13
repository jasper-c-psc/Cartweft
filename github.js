// The merchant's token stays in this browser tab. Only the repository name is saved.
export async function github(repo,token,live,request=fetch){
 if(!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(repo))throw Error('Use owner/repository')
 const base='https://api.github.com/repos/'+repo
 const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+token}
 async function call(path='',body){
  const r=await request(base+path,{headers,redirect:'error',credentials:'omit',method:body?'PUT':'GET',body:body&&JSON.stringify(body)})
  if(!r.ok)throw Error('GitHub '+r.status+' · Check the repository, token permissions and branch rules.')
  return r.json()
 }
 const info=await call()
 if(!info.permissions?.push||info.archived)throw Error('Select a writable repository')
 if(!live)return info.full_name
 const content=btoa(Array.from(new TextEncoder().encode(JSON.stringify(live,null,2)),b=>String.fromCharCode(b)).join(''))
 // New file per export so an existing file is never overwritten.
 const file='/contents/epress/'+live.slug+'/'+Date.now()+'.json'
 const result=await call(file,{message:'Export published Cartweft storefront '+live.slug,content})
 return result.content.html_url
}
