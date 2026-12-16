// Simulate two clients against a disposable in-memory database. Compare the
// same moves with and without compact history, including DB page overhead.
import {openDatabase} from '../server/sqlite.mjs'
import {api} from '../server/api.mjs'
import {games} from '../games/index.mjs'
import {cursor,unpack} from '../ui/room-sync.js'
import {decodeArchive} from '../server/archive.mjs'
import assert from 'node:assert/strict'
const g=games.twilight
const count=Number(process.argv[2]||3)
assert.ok(Number.isInteger(count)&&count>0)
for(let i=0;i<count;i++){
 const db=openDatabase(':memory:')
 const bases=[],fulls=[]
 let compact=0,complete=0
 const cookies=['','']
 async function send(p,path,body){
   const known=bases[p]?await cursor(bases[p]):''
   const req=new Request('https://test.local/api/'+path,{headers:{'X-Room-Cursor':known,cookie:cookies[p],origin:'https://test.local','content-type':'application/json'},...(body?{method:'POST',body:JSON.stringify(body)}:{})})
   const r=await api(req,db)
   if(!r.ok)throw Error(path+await r.text())
   if (r.headers.get('Set-Cookie')) cookies[p]=r.headers.get('Set-Cookie').split(';')[0]
   const txt=await r.text()
   const data=JSON.parse(txt)
   if(!data.room)return
   const room=unpack(data,bases[p])
   if(room.view){
     const state=JSON.parse(db.db.prepare('select state from rooms').get().state)
     assert.deepEqual(room.logs,g.logs(state,p))
     assert.deepEqual(room.view,JSON.parse(JSON.stringify(g.view(state,p))))
     bases[p]=room
     complete+=Buffer.byteLength(JSON.stringify({room}))
     compact+=Buffer.byteLength(txt)
   }
   return room
 }
 for(let p=0;p<2;p++)await send(p,'register',{name:'testplayer'+p,password:'only-test-123456'})
 const q=s=>db.db.prepare(s).get()
 const bytes=()=>Object.values(q('PRAGMA page_count'))[0]*Object.values(q('PRAGMA page_size'))[0]
 const start=bytes()
 const room=await send(0,'rooms',{game:'twilight',civilWar:true})
 const key='rooms/'+room.id
 await send(1,key+'/join',{})
 let n=0,turn=0
 while(n<1500){
  const s=JSON.parse(q('select state from rooms').state)
  fulls.push(JSON.stringify(s)); if(s.result){turn=s.turn;break}
  const red=g.bot(s,0)
  const p=red?0:1
  const action=red||g.bot(s,1)
  if(!action)throw Error('no move')
  if(/^(after|ops):/.test(action.value)){
    const t=g.play(s,p,action)
    if(t.queue[0]?.type==='ops'&&t.wait?.seat===p){
      const op=g.bot(t,p)?.value
      if(['influence','coup','realign'].includes(op))action.operation=op
    }
  }
  await send(p,key+'/play',{action})
  n++
 }
 assert.ok(turn,'Expected a finished game')
 db.db.exec('VACUUM')
 const compressed=bytes()-start
 let previous=null
 const rows=db.db.prepare('SELECT state,version FROM room_events ORDER BY version').all()
 // Check every hidden and public decision, then restore the full snapshot
 // layout in this temporary database to compute a comparable storage cost.
 assert.equal(rows.length,n+2)
 const statement=db.db.prepare('UPDATE room_events SET state=? WHERE version=?')
 for (const row of rows){
    previous=await decodeArchive(previous,row.state,row.version)
    if(row.version>1)assert.equal(previous,fulls[row.version-2])
    statement.run(previous,row.version)
 }
 db.db.exec('VACUUM')
 console.log(JSON.stringify({n,turn,compressed,old:bytes()-start,complete,compact}))
 db.db.close()
}
