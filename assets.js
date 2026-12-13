import {readFileSync} from 'node:fs'
import {gzipSync,brotliCompressSync} from 'node:zlib'
import {createHash} from 'node:crypto'
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'}
const files=new Map()
for(const name of ['index.html','app.js','style.css','shop.svg','github.js','i18n.js','profile.js','hk.js']){
 const raw=readFileSync(new URL('./'+name,import.meta.url))
 files.set('/'+name,{raw,gzip:gzipSync(raw),br:brotliCompressSync(raw),etag:createHash('sha256').update(raw).digest('hex'),type:types[name.split('.').pop()]})
}
export function asset(req,res,path){
 const f=files.get(path)||files.get('/index.html')
 res.setHeader('Content-Type',f.type+'; charset=utf-8')
 res.setHeader('Cache-Control','public, max-age=0, must-revalidate')
 res.setHeader('Vary','Accept-Encoding')
 const accepts=(req.headers['accept-encoding']||'').split(',').map(x=>x.trim())
 const enc=accepts.includes('br')?'br':accepts.includes('gzip')?'gzip':'raw'
 const tag='"'+f.etag+'-'+enc+'"'
 res.setHeader('ETag',tag)
 if(req.headers['if-none-match']===tag){res.statusCode=304;return res.end()}
 if(enc!=='raw')res.setHeader('Content-Encoding',enc)
 res.setHeader('Content-Length',String(f[enc].length))
 res.end(req.method==='HEAD'?undefined:f[enc])
}
