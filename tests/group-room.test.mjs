import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {openDatabase} from '../server/sqlite.mjs'
import {api as production} from '../server/api.mjs'
import {sandbox} from './foundry/sandbox.mjs'
import {cursor,waitingForOpponent} from '../ui/room-sync.js'
import {decodeArchive} from '../server/archive.mjs'

const app=sandbox()
after(app.dispose)
const {api}=await app.load('server/api.mjs')
async function setup(t){
  const filename=app.file(crypto.randomUUID()+'.sqlite')
  let db=openDatabase(filename)
  t.after(()=>db.db.close())
  const reopen=()=>{db.db.close();db=openDatabase(filename)}
  async function account(name){
    let cookie=''
    async function call(path,body,status=200,base=null,handler=api){
      const headers={cookie,'Content-Type':'application/json'}
      if(base)headers['X-Room-Cursor']=await cursor(base)
      const req=new Request('https://table.test/api/'+path,{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{})})
      const res=await handler(req,db)
      const data=await res.json()
      if(Array.isArray(status)){
        assert.ok(status.includes(res.status))
        return {status:res.status,room:data.room}
      }
      assert.equal(res.status,status,JSON.stringify(data).slice(0,350))
      if(res.headers.has('Set-Cookie'))cookie=res.headers.get('Set-Cookie').split(';')[0]
      return data.room??data
    }
    await call('register',{name,password:'a-secret-password'})
    return call
  }
  const users=await Promise.all(['船主','桨手','船长','水手','过客'].map(account))
  return {users,db:()=>db.db,reopen}
}
const create=(owner,capacity=4,extra={})=>owner('rooms',{game:'foundry',capacity,...extra})
const move=room=>({action:{serial:room.view.serial,value:room.view.legal[0]}})

test('四人并发入座、满房隐去、权限、退出释放、AI 补位、重连和完整归档',async t=>{
  const {users,db,reopen}=await setup(t)
  const [a,b,c,d,e]=users
  const initial=await create(a)
  const key='rooms/'+initial.id
  assert.equal(initial.status,'waiting')
  assert.equal(initial.capacity,4)
  assert.equal(initial.players.filter(Boolean).length,1)
  assert.equal(initial.expiresAt-initial.createdAt,48*3600000)
  await a(key+'/start',{version:1},409)
  await a(key+'/bot',{seat:0,add:true,version:1},400)
  await a(key+'/bot',{seat:4,add:true,version:1},400)
  const others=await Promise.all([b,c,d].map(call=>call(key+'/join',{})))
  assert.equal(new Set(others.map(x=>x.seat)).size,3)
  assert.equal((await e('rooms')).public.length,0)
  await e(key+'/join',{},409)
  await e(key,undefined,403)
  const table=await a(key)
  assert.equal(table.version,4)
  assert.equal(table.status,'waiting')
  const bySeat=[a]
  for(const [i,r] of others.entries())bySeat[r.seat]=users[i+1]
  for(const [i,who] of bySeat.entries()){
    assert.equal((await who('rooms?scope=mine')).rooms[0].seat,i)
    assert.equal((await who(key+'/join',{})).version,4)
  }
  await b(key+'/start',{version:4},403)
  await b(key+'/bot',{seat:1,version:4,add:true},403)
  await a(key+'/bot',{seat:1,version:4,add:true},409)
  await a(key+'/leave',{},403)
  await bySeat[2](key+'/leave',{})
  assert.equal((await bySeat[2]('rooms?scope=mine')).rooms.length,0)
  await bySeat[2](key,undefined,403,table)
  assert.equal((await e('rooms')).public[0].players[2],null)
  await a(key+'/bot',{seat:2,add:true,version:4},409)
  let room=await a(key+'/bot',{seat:2,add:true,version:5})
  assert.deepEqual(room.bots,[2])
  await a(key+'/bot',{seat:2,add:false,version:6})
  room=await a(key+'/bot',{seat:2,add:true,version:7})
  assert.deepEqual(await a(key,undefined,200,room),{unchanged:true})
  reopen()
  assert.deepEqual(await a(key),room)
  room=await a(key+'/start',{version:8})
  assert.equal(room.ai,false)
  assert.equal(room.status,'playing')
  await bySeat[1](key+'/leave',{},409)
  await bySeat[1](key+'/play',move(room),409)
  await e(key+'/play',move(room),403)
  const first=move(room)
  room=await a(key+'/play',first)
  await a(key+'/play',first,409)
  assert.ok(waitingForOpponent(room))
  let turns=0
  while(room.status==='playing'&&turns++<24){
    const seat=room.view.turn
    assert.notEqual(seat,2)
    const who=bySeat[seat]
    const seen=await who(key)
    room=await who(key+'/play',move(seen))
    if(turns===4){reopen();assert.deepEqual(await who(key),room)}
  }
  assert.equal(room.status,'finished')
  assert.equal(room.view.serial,24)
  assert.ok(room.logs.length>=24)
  assert.deepEqual((await bySeat[3](key)).logs,room.logs)
  const history=db().prepare('SELECT version,state FROM room_events ORDER BY version').all()
  assert.equal(history.length,room.version)
  let snapshot=null
  for(const r of history)snapshot=await decodeArchive(snapshot,r.state,r.version)
  assert.equal(snapshot,db().prepare('SELECT state FROM rooms').get().state)
})

test('两至四人，真人对 1–3 个 AI，轮换先手时连续机器人不会卡住',async t=>{
  const {users:[a,b]}=await setup(t)
  for(const capacity of [1,'3',5,2.5])await a('rooms',{game:'foundry',capacity},400)
  await a('rooms',{game:'twilight',capacity:4},400)
  await a('rooms',{game:'foundry'},400,null,production)
  for(const count of [2,3,4]){
    let room=await create(a,count,{ai:true})
    assert.ok(room.private&&room.ai)
    assert.equal(room.bots.length,count-1)
    const key='rooms/'+room.id
    await b(key+'/join',{},409)
    for(let round=0;round<6;round++){
      assert.equal(room.view.turn,0)
      room=await a(key+'/play',move(room))
    }
    assert.equal(room.status,'finished')
    assert.equal(room.view.serial,6*count)
  }
})

test('多人超时只判当前玩家负，主动退出者判负，旧双人等待房支持 AI 入座',async t=>{
  const {users:[a,b,c],db}=await setup(t)
  for(const closing of ['timeout','resign']){
    const key='rooms/'+(await create(a,3,{private:true})).id
    await b(key+'/join',{})
    await c(key+'/join',{})
    const room=await a(key+'/start',{version:3})
    const next=await a(key+'/play',move(room))
    await b(key+'/play',move(await b(key)))
    if(closing==='timeout')db().prepare('UPDATE rooms SET expires_at=0 WHERE id=?').run(room.id)
    else await c(key+'/resign',{})
    const frozen=await a(key,undefined,200,next)
    assert.equal(frozen.result.kind,closing)
    assert.equal(frozen.result.loser,2)
    assert.deepEqual(frozen.result.winners,[0,1])
    assert.deepEqual(frozen.view.legal,[])
    assert.deepEqual((await c(key)).result,frozen.result)
  }
  const r=await a('rooms',{game:'twilight',hostSeat:1,civilWar:true})
  const key='rooms/'+r.id
  await b(key+'/bot',{seat:0,add:true,version:1},403)
  const started=await a(key+'/bot',{seat:0,add:true,version:1})
  assert.ok(started.ai&&started.private&&started.view.civilWar)
  assert.equal(started.seat,1)
  assert.equal(started.status,'playing')
  await b(key+'/join',{},409)
})

test('最后一个空位只接纳一人，四个账号轮流完成对局并看到一致的结算',async t=>{
  const {users:[a,b,c,d,e],reopen}=await setup(t)
  const key='rooms/'+(await create(a)).id
  await b(key+'/join',{})
  await c(key+'/join',{})
  const attempts=await Promise.all([d,e].map(call=>call(key+'/join',{},[200,409])))
  assert.deepEqual(attempts.map(x=>x.status).sort(),[200,409])
  const accepted=attempts.findIndex(x=>x.status===200)
  assert.equal(attempts[accepted].room.seat,3)
  await [d,e][1-accepted](key,undefined,403)
  const accounts=[a,b,c,[d,e][accepted]]
  let room=await a(key+'/start',{version:4})
  assert.deepEqual(room.bots,[])
  const actions=[0,0,0,0]
  for(let i=0;i<24;i++){
    if(i===11)reopen()
    const seat=room.view.turn
    const call=accounts[seat]
    const own=await call(key)
    assert.equal(own.seat,seat)
    room=await call(key+'/play',move(own))
    actions[seat]++
  }
  assert.deepEqual(actions,[6,6,6,6])
  assert.equal(room.status,'finished')
  for(const call of accounts){
    const final=await call(key)
    assert.deepEqual(final.logs,room.logs)
    assert.deepEqual(final.result,room.result)
  }
})
