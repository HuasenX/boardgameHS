// With no URL, run the built Worker against a temporary in-memory DB. The
// remote path is read-only, never uses a session and never creates test users.
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {games} from '../games/index.mjs'
import {openDatabase} from '../server/sqlite.mjs'

const origin=process.argv[2]?new URL(process.argv[2]):null
const dest=origin?.origin??'https://worker.invalid'
const artifact=new URL('../dist/server/index.js',import.meta.url)
if(origin)assert.equal(origin.protocol,'https:')
const db=origin?null:openDatabase(':memory:')
const worker=origin?null:(await import(artifact)).default
const seen=new Set()
async function get(path,mime){
  const req=new Request(dest+path,{signal:AbortSignal.timeout(15000),redirect:'error',credentials:'omit'})
  const r=origin?await fetch(req):await worker.fetch(req,{DB:db})
  assert.equal(r.status,200,path+' HTTP '+r.status)
  assert.ok(r.headers.get('Content-Type')?.includes(mime),'Content-Type '+path)
  seen.add(path)
  return r
}
try{
  const index=await (await get('/','text/html')).text()
  assert.match(index,/同桌/)
  const me=await get('/api/me','application\/json')
  assert.match(me.headers.get('cache-control'),/no-store/)
  assert.deepEqual(await me.json(),{user:null})
  assert.equal(await (await get('/ui/lesson.html','text/html')).text(),readFileSync(new URL('../ui/lesson.html',import.meta.url),'utf8'))
  const files=['/ui/main.js','/ui/lesson-table.js','/ui/lesson-layout.js','/ui/learn-ts-reference.js','/ui/learn-brass-reference.js','/ui/lesson-terms.js','/ui/table-practice.js','/ui/room-sync.js','/ui/ts-feedback.js',
    '/ui/ts.js','/ui/brass.js','/ui/brass-panels.js','/ui/classic.js','/ui/learn-classic.js','/ui/learn-twilight-cards.js','/ui/extra-catalogue.js','/ui/tutorial.js','/ui/action-feed.js','/ui/brass-feedback.js',
    ...Object.keys(games).filter(id=>id!=='poles').map(id=>'/ui/learn-'+id+'.js')]
  for(const path of files){
    const code=await (await get(path,'javascript')).text()
    assert.ok(code.trim())
    assert.equal(code,readFileSync(new URL('..'+path,import.meta.url),'utf8'),'Different release at '+path)
  }
  for(const path of ['/ui/tutorial.css','/ui/action-feed.css']){
    assert.ok(index.includes(path))
    assert.equal(await (await get(path,'text/css')).text(),readFileSync(new URL('..'+path,import.meta.url),'utf8'))
  }
  if(!origin){
    const bytes=gzipSync(readFileSync(artifact)).length
    console.log('Worker gzip bytes',bytes)
    assert.ok(bytes<3*1024**2,'Worker exceeds the project 3 MiB compressed budget')
    let cookie=''
    async function request(path,body){
      const req=new Request(dest+'/api/'+path,{headers:{cookie,'Content-Type':'application/json'},
        ...(body?{method:'POST',body:JSON.stringify(body)}:{})})
      const r=await worker.fetch(req,{DB:db})
      if(r.headers.has('Set-Cookie'))cookie=r.headers.get('Set-Cookie').split(';')[0]
      assert.equal(r.status,200,path)
      return (await r.json()).room
    }
    await request('register',{name:'构建检查',password:'local-only-private'})
    let room=await request('rooms',{game:'brass',ai:true,capacity:4})
    const key='rooms/'+room.id
    for(let i=0;i<100&&room.status==='playing';i++){
      const state=JSON.parse(db.db.prepare('SELECT state FROM rooms WHERE id=?').get(room.id).state)
      const action=games.brass.bot(state,0)
      room=await request(key+'/play',{action})
      assert.equal(room.view.receipts.length,room.view.serial)
      assert.ok(room.view.players.slice(1).every(p=>typeof p.hand==='number'))
    }
    assert.equal(room.status,'finished')
    assert.deepEqual(await request(key),room)
    console.log('Worker game finished with',room.view.receipts.length,'receipts')
  }
  console.log(origin?'Remote read checks':'Local artifact checks',seen.size,'OK')
}finally{db?.db.close()}
