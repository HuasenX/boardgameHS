import {createServer} from 'node:http'
import {mkdirSync} from 'node:fs'
import {openDatabase} from './sqlite.mjs'
import {handle} from './worker.mjs'
import {assets} from './static.mjs'
mkdirSync('.data',{recursive:true})
const db=openDatabase(process.env.DB_FILE || '.data/rooms.sqlite')
const arg=(key)=>process.argv.includes(key)?process.argv[process.argv.indexOf(key)+1]:null
const port=Number(arg('--port')||process.env.PORT||3000)
const files=assets()
createServer(async (req,res)=>{
  try {
    const method=req.method
    const headers={...req.headers,'cf-connecting-ip':req.socket.remoteAddress}
    const proto=headers['x-forwarded-proto']==='https'?'https':'http'
    const host=headers['x-forwarded-host']||headers.host
    const request=new Request(proto+'://'+host+req.url,{headers,method,
      ...(['GET','HEAD'].includes(method)?{}:{body:req,duplex:'half'})})
    const response=await handle(request,db,req.url.startsWith('/api/')||process.env.NODE_ENV==='production'?files:assets())
    res.writeHead(response.status,Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  }catch(error){console.error(error.message);res.writeHead(500);res.end('Server error')}
}).listen(port,arg('--host')||'0.0.0.0',()=>console.log('同桌 http://localhost:'+port))
