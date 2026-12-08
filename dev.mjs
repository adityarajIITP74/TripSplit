import http from 'node:http'
import fs from 'node:fs/promises'
import {api} from './backend/backend.mjs'
import {createDB} from './backend/local-db.mjs'

const db=createDB('tripsplit.sqlite')
const assets=new Map([['/', ['index.html','text/html']],['/travel-tools.js',['travel-tools.js','text/javascript']],['/jaipur.webp',['jaipur.webp','image/webp']]])
http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://'+req.headers.host)
    if(url.pathname.startsWith('/api/')){
      const chunks=[]
      for await(const chunk of req)chunks.push(chunk)
      const r=await api(new Request(url,{method:req.method,headers:req.headers,body:chunks.length?Buffer.concat(chunks):undefined}),{DB:db})
      res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return
    }
    const asset=assets.get(url.pathname)
    if(!asset){res.writeHead(404);res.end();return}
    const bytes=await fs.readFile(new URL('./public/'+asset[0],import.meta.url))
    res.writeHead(200,{'Content-Type':asset[1]});res.end(bytes)
  }catch{res.writeHead(500);res.end('Request failed')}
}).listen(Number(process.env.PORT||3000))
