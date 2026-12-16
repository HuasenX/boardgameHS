import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../server/api.mjs'
import { openDatabase } from '../server/sqlite.mjs'

async function fixture(t) {
  const db = openDatabase(':memory:')
  t.after(()=>db.db.close())
  async function client(name) {
    let cookie = ''
    async function request(path,body,code=200) {
      const response = await api(new Request('https://example.test/api/'+path,{
        headers:{cookie,'Content-Type':'application/json',Origin:'https://example.test'},
        ...(body ? {method:'POST',body:JSON.stringify(body)} : {})
      }),db)
      if (response.headers.has('Set-Cookie')) cookie = response.headers.get('Set-Cookie').split(';')[0]
      const data = await response.json()
      if (code === null) return response.status
      assert.equal(response.status,code,JSON.stringify(data))
      return data
    }
    await request('register',{name,password:'temporary-test-password'})
    return request
  }
  const [a,b,c] = await Promise.all(['白云','长河','来客'].map(client))
  async function room(game,settings={}) {
    const {room} = await a('rooms',{game,...settings})
    const key = 'rooms/'+room.id
    if (!room.ai && !settings.waiting) await b(key+'/join',{})
    return key
  }
  const expire = key => db.db.prepare('UPDATE rooms SET expires_at=? WHERE id=?').run(Date.now()-1,key.slice(6))
  const history = async (key,who=a) => (await who('rooms')).rooms.find(r=>r.id===key.slice(6))
  const events = key => db.db.prepare('SELECT * FROM room_events WHERE room_id=? ORDER BY version')
    .all(key.slice(6)).map(r=>JSON.parse(r.command))
  return {db:db.db,a,b,c,room,expire,history,events}
}

test('等待中只有房主可解散，超时未开局不计胜负',async t=>{
  const {a,b,room,expire,history} = await fixture(t)
  const key = await room('gomoku',{waiting:true})
  await a(key+'/resign',{},409)
  await b(key+'/cancel',{},409)
  await a(key+'/cancel',{})
  assert.equal(await history(key),undefined)
  const idle = await room('twilight',{waiting:true,hostSeat:1})
  expire(idle)
  assert.equal((await history(idle)).status,'expired')
  assert.equal((await a(idle)).room.result,null)
  await b(idle+'/join',{},409)
})

test('各游戏双方可认输，保留原始记录，不允许非参与者或赛后继续操作',async t=>{
  const {a,b,c,room,expire,history,events} = await fixture(t)
  for (const game of ['twilight','poles','reversi','gomoku']) {
    const key = await room(game,{hostSeat:1})
    const resigning = game==='gomoku'||game==='twilight'?a:b
    const prev = (await resigning(key)).room
    await c(key+'/resign',{},403)
    await a(key+'/cancel',{},409)
    const end = (await resigning(key+'/resign',{})).room
    assert.equal(end.result.winner,1-prev.seat)
    assert.equal(end.result.kind,'resign')
    assert.equal(end.status,'finished')
    assert.equal(end.version,prev.version+1)
    assert.match(end.logs.at(-1),/认输/)
    assert.deepEqual(end.view.result,end.result)
    assert.equal(events(key).at(-1).type,'resign')
    expire(key)
    await a(key+'/resign',{},409)
    await b(key+'/play',{action:{}},409)
    assert.equal((await history(key,b)).status,'finished')
    assert.deepEqual((await history(key)).result,end.result)
    assert.deepEqual((await b(key)).room.result,end.result)
  }
})

test('双方同时认输只允许一次结算，认输与落子竞态不会覆盖结果',async t=>{
  const {a,b,room,events} = await fixture(t)
  const key = await room('reversi')
  const statuses = await Promise.all([a,b].map(client=>client(key+'/resign',{},null)))
  assert.deepEqual([...statuses].sort(),[200,409])
  assert.equal((await a(key)).room.result.winner,statuses[0]===200 ? 1 : 0)
  assert.equal(events(key).filter(x=>x.type==='resign').length,1)
  const g = await room('gomoku')
  const [step] = await Promise.all([a(g+'/play',{action:{ply:0,index:112}},null),b(g+'/resign',{})])
  assert.ok([200,409].includes(step))
  assert.equal((await a(g)).room.result.winner,0)
  assert.equal(events(g).at(-1).type,'resign')
})

test('超时按真正待行动者判负，列表与详情并发访问只落一次记录',async t=>{
  const {a,b,room,expire,events,history} = await fixture(t)
  const key = await room('gomoku')
  await a(key+'/play',{action:{ply:0,index:112}})
  expire(key)
  await a(key+'/resign',{},409)
  await b(key+'/play',{action:{ply:1,index:113}},409)
  const [mine,guest,reopened] = await Promise.all([history(key),b(key),a(key+'/join',{})])
  assert.equal(mine.status,'expired')
  assert.equal(mine.result.winner,0)
  assert.equal(mine.result.kind,'timeout')
  assert.equal(guest.room.view.board[112],1)
  assert.deepEqual(guest.room.view.legal,[])
  assert.deepEqual(guest.room.result,mine.result)
  assert.deepEqual(reopened.room.result,mine.result)
  assert.equal(events(key).filter(x=>x.type==='timeout').length,1)
  assert.equal(events(key).length,mine.version)
  const r = await room('reversi')
  expire(r)
  assert.equal((await history(r)).result.winner,1)
})

test('同时秘密部署、头条未选时判和，单方已选则对方超时，仍不泄露选择',async t=>{
  const {a,b,room,expire,history} = await fixture(t)
  for (const chosen of [false,true]) {
    const k = await room('poles')
    if (chosen) await b(k+'/play',{action:{round:1,plan:[2,2,1,1,1,0]}})
    expire(k)
    const end = (await a(k)).room
    assert.equal(end.view.plan,null)
    assert.equal(end.result.winner,chosen?1:null)
    const key = await room('twilight',{hostSeat:1})
    for (let serial=0;serial<13;serial++) {
      const red = serial<6
      await (red?b:a)(key+'/play',{action:{serial,value:red?'poland':'westgermany'}})
    }
    const header = (await b(key)).room.view
    assert.equal(header.phase,'headline')
    if (chosen) await b(key+'/play',{action:{serial:header.serial,value:header.options[0].value}})
    expire(key)
    const record = (await a(key)).room
    assert.equal(record.result.winner,chosen?0:null)
    assert.deepEqual(record.view.options,[])
    assert.deepEqual(record.view.headlines,[null,null])
    assert.deepEqual(record.result,(await history(key,b)).result)
  }
})

test('人机对局可认输，换边后超时仍以行动席位为准',async t=>{
  const {a,room,expire} = await fixture(t)
  const ai = await room('twilight',{ai:true,hostSeat:1})
  const end = (await a(ai+'/resign',{})).room
  assert.equal(end.result.winner,0)
  assert.equal(end.players[0],'策略 AI')
  for (const game of ['twilight','poles','gomoku','reversi']) {
    const key = await room(game,{ai:true,hostSeat:1})
    expire(key)
    const result = (await a(key)).room
    assert.equal(result.result.winner,1-result.seat)
  }
})

test('冷战热斗事件中实际须选择的一方超时，当前行动轮的发起人不受罚', async t=>{
  const {a,db,room,expire} = await fixture(t)
  const key = await room('twilight',{hostSeat:1})
  // Emulate a restored Soviet action round suspended at the US Blockade decision.
  const id = key.slice(6)
  const state = JSON.parse(db.prepare('SELECT state FROM rooms WHERE id=?').get(id).state)
  state.phase='action'
  state.active=0
  state.queue=[{type:'event',id:10,p:0,actor:0}]
  state.wait={seat:1,prompt:'选择如何应对封锁',options:[{value:'lose',label:'移除美国影响力'}]}
  db.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(state),id)
  expire(key)
  const r=(await a(key)).room
  assert.equal(r.result.winner,0)
  assert.equal(r.seat,1)
  assert.deepEqual(r.view.options,[])
})

test('API · 私人出牌与影响力预分配不改变对方所见版本、记录或状态，认输时以已公开盘面为准',async t=>{
  const {db,a,b,room,history}=await fixture(t)
  const key=await room('twilight')
  const id=key.slice(6)
  const s=JSON.parse(db.prepare('SELECT state FROM rooms WHERE id=?').get(id).state)
  s.hands=[[8,7,31],[18,20,25]]
  db.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(s),id)
  const act=async (client,value,count)=>{
    const {room}=await client(key)
    const action={serial:room.view.serial,value,count}
    return (await client(key+'/play',{action})).room
  }
  await act(a,'poland',6)
  await act(b,'westgermany',7)
  await act(a,8)
  await act(b,18)
  const before=(await b(key)).room
  const listed=await history(key,b)
  await act(a,'ops:31')
  await act(a,'influence')
  const own=await act(a,'poland',3)
  assert.equal(own.view.retract,31)
  assert.deepEqual((await b(key)).room,before)
  assert.deepEqual(await history(key,b),listed)
  assert.equal((await a(key)).room.view.inf.poland[0],9)
  const closed=(await b(key+'/resign',{})).room
  const other=(await a(key)).room
  assert.equal(closed.view.inf.poland[0],6)
  assert.deepEqual(closed.view.inf,other.view.inf)
  assert.deepEqual(other.logs,closed.logs)
  assert.equal(other.view.retract,null)
})

test('API · 双方从私人选牌过渡到公开事件，重新进入房间能继续花费行动点',async t=>{
  const {db,a,b,room}=await fixture(t)
  const key=await room('twilight',{hostSeat:0})
  const id=key.slice(6)
  const s=JSON.parse(db.prepare('SELECT state FROM rooms WHERE id=?').get(id).state)
  s.hands=[[8,7,22],[18,20,25]]
  db.prepare('UPDATE rooms SET state=? WHERE id=?').run(JSON.stringify(s),id)
  const get=async client=>(await client(key)).room
  const act=async (client,value,extra={})=>{
    const action={serial:(await get(client)).view.serial,value,...extra}
    return (await client(key+'/play',{action})).room
  }
  await act(a,'romania')
  await act(a,'poland',{count:5})
  await act(b,'italy',{count:7})
  await act(a,8)
  await act(b,18)
  const before=await get(b)
  await act(a,'after:22',{operation:'influence'})
  assert.deepEqual(await get(b),before)
  await act(a,'retract')
  const waiting=await act(a,'before:22')
  assert.equal(waiting.view.retract,null)
  assert.equal(waiting.view.options.length,0)
  assert.ok((await get(b)).view.options.some(o=>o.country==='romania'))
  await act(b,'romania')
  const mine=await get(a)
  const stage=mine.view.resolving.eventResult
  assert.equal(stage.choices[0].name,'罗马尼亚')
  assert.equal(mine.logs[stage.until-1],'罗马尼亚 · 美国影响力 0 → 1')
  assert.equal(mine.view.opsPower,2)
  await act(a,'influence')
  await act(a,'poland',{count:2})
  const end=await get(b)
  assert.equal(end.view.inf.poland[0],7)
  assert.deepEqual(end.view.receipts.at(-1).eventResult,stage)
})
