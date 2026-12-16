// Line transport for offline browser tests. Send requests to the actual Worker
// and a fresh SQLite instance, without binding any port or touching live data.
import {createInterface} from 'node:readline'
import {sandbox} from './sandbox.mjs'
const app=sandbox({web:true})
const {handle}=await app.load('server/worker.mjs')
const {openDatabase}=await app.load('server/sqlite.mjs')
const {assets}=await app.load('server/static.mjs')
const db=openDatabase(':memory:'),files=assets()
try{
  for await (const line of createInterface({input:process.stdin})){
    const {url,method,headers,body}=JSON.parse(line)
    delete headers['x-room-wait']
    const response=await handle(new Request(url,{method,headers,body}),db,files)
    console.log(JSON.stringify({status:response.status,headers:Object.fromEntries(response.headers),
      data:Buffer.from(await response.arrayBuffer()).toString('base64')}))
  }
}finally{db.db.close();app.dispose()}
