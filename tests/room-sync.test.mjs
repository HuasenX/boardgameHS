import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openDatabase} from '../server/sqlite.mjs'
import {api} from '../server/api.mjs'
import {decodeArchive,isCheckpoint} from '../server/archive.mjs'
import {cursor,packet,unpack,waitingForOpponent} from '../ui/room-sync.js'

async function fixture(t){
  const path=join(mkdtempSync(join(tmpdir(),'table-sync-')),'test.sqlite')
  let db=openDatabase(path)
  t.after(()=>db.db.close())
  async function client(name){
    let cookie=''
    async function request(path,body,{base,wait,code=200,signal}={}){
      const headers={cookie,origin:'https://table.test','Content-Type':'application/json'}
      if(base)headers['X-Room-Cursor']=await cursor(base)
      if(wait)headers['X-Room-Wait']='1'
      const req=new Request('https://table.test/api/'+path,{headers,signal,
        ...(body?{method:'POST',body:JSON.stringify(body)}:{})})
      const res=await api(req,db)
      if(res.headers.has('Set-Cookie'))cookie=res.headers.get('Set-Cookie').split(';')[0]
      assert.equal(res.status,code)
      assert.match(res.headers.get('Cache-Control'),/no-store/)
      return res.json()
    }
    await request('register',{name,password:'testing-planet-123'})
    return request
  }
  const [a,b]=await Promise.all([client('北风'),client('南风')])
  const {room}=await a('rooms',{game:'twilight',civilWar:true})
  const key='rooms/'+room.id
  const get=async who=>(await who(key)).room
  const state=()=>db.db.prepare('SELECT state FROM rooms').get().state
  const rows=()=>db.db.prepare('SELECT version,command,state FROM room_events ORDER BY version').all()
  const move=async(who,value,extra={})=>{
    const base=await get(who)
    const result=await who(key+'/play',{action:{serial:base.view.serial,value,...extra}},{base})
    const room=unpack(result,base)
    assert.deepEqual(room,await get(who))
    return room
  }
  return {a,b,key,get,state,rows,move,db:()=>db.db,reopen(){db.db.close();db=openDatabase(path)}}
}

test('等待中途加入、双席位权限和长轮询期间的版本变化',async t=>{
  const {a,b,key,get,move}=await fixture(t)
  const base=await get(a)
  assert.ok(waitingForOpponent(base))
  await b(key,null,{base,code:403})
  const response=a(key,null,{base,wait:true})
  await new Promise(resolve=>setTimeout(resolve,80))
  await b(key+'/join',{})
  assert.deepEqual(unpack(await response,base),await get(a))
  const red=await get(a),blue=await get(b)
  assert.equal(waitingForOpponent(red),false)
  assert.equal(waitingForOpponent(blue),true)
  assert.deepEqual(await a(key,null,{base:red}),{unchanged:true})
  assert.deepEqual((await b(key,null,{base:red})).room,blue)
  await move(a,'poland',{count:6})
  const delta=await b(key,null,{base:blue})
  assert.ok(delta.prefix)
  assert.deepEqual(unpack(delta,blue),await get(b))
  assert.deepEqual((await a('rooms?scope=public')).rooms,[])
  assert.deepEqual((await b('rooms?scope=mine')).public,[])
})

test('旧快照、增量、断线重进、私有草稿、撤回与终局可逐版还原',async t=>{
  const {a,b,key,move,db,state,rows,reopen,get}=await fixture(t)
  await b(key+'/join',{})
  const first=JSON.parse(state())
  first.hands=[[8,7,22],[18,20,23]]
  const old=JSON.stringify(first)
  db().prepare('UPDATE rooms SET state=?').run(old)
  db().prepare('UPDATE room_events SET state=? WHERE version=2').run(old)
  const saved=[null,old]
  async function play(...args){
    const room=await move(...args)
    saved.push(state())
    return room
  }
  await play(a,'romania')
  await play(a,'poland',{count:5})
  await play(b,'italy',{count:7})
  await play(a,8)
  const visible=await play(b,18)
  await play(a,'ops:7',{operation:'influence'})
  const draft=await play(a,'poland')
  assert.deepEqual(await b(key,null,{base:visible}),{unchanged:true})
  reopen()
  assert.deepEqual(await get(a),draft)
  assert.deepEqual(await get(b),visible)
  await play(a,'undo')
  await play(a,'retract')
  await play(a,'before:22')
  await play(b,'romania')
  const stage=await get(a)
  assert.equal(stage.view.resolving.eventResult.choices[0].name,'罗马尼亚')
  reopen()
  assert.deepEqual(await get(a),stage)
  await play(a,'influence')
  await play(a,'poland',{count:2})
  const final=(await b(key+'/resign',{})).room
  saved.push(state())
  assert.equal(final.status,'finished')
  const events=rows()
  assert.equal(events.length,saved.length)
  let previous=null
  for(const {version,command,state:encoded} of events){
    assert.ok(JSON.parse(command).type)
    previous=await decodeArchive(previous,encoded,version)
    assert.equal(previous,saved[version-1])
  }
  assert.equal(events[1].state,old)
  assert.ok(!isCheckpoint(events[2].state))
  assert.ok(isCheckpoint(events.at(-1).state))
  reopen()
  assert.deepEqual(await get(b),final)
})

test('等待超时即结算，掉线前的同版本不能遮住超时结果',async t=>{
  const {a,b,key,db,get}=await fixture(t)
  await b(key+'/join',{})
  const base=await get(b)
  db().prepare('UPDATE rooms SET expires_at=?').run(Date.now()+100)
  const update=await b(key,null,{base,wait:true})
  assert.equal(unpack(update,base).status,'expired')
  assert.equal((await get(a)).result.winner,1)
})

test('跨过结算窗口、日志截短或内容不同都能无损回退',async()=>{
  const all=Array.from({length:80},(_,i)=>({number:i+1,card:7}))
  const room=n=>({id:'ROOM01',seat:0,version:n,createdAt:123,status:'playing',
    game:'twilight',logs:all.slice(0,n).map(e=>'日志'+e.number),view:{receipts:all.slice(0,n).slice(-32)}})
  const base=room(40),known=await cursor(base)
  for(const n of [35,41,60,72,80]){
    const next=room(n),response=await packet(next,known)
    assert.equal(!!response.prefix,n>40&&n<72)
    assert.deepEqual(unpack(response,base),next)
  }
  const edited=room(41)
  edited.logs[23]='撤回后改选'
  assert.deepEqual(await packet(edited,known),{room:edited})
  const delta=await packet(room(41),known)
  assert.throws(()=>unpack(delta,room(39)))
})
