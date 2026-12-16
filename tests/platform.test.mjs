import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {api} from '../server/api.mjs'
import {openDatabase} from '../server/sqlite.mjs'
import {games} from '../games/index.mjs'

function client(getDb){
  let cookie=''
  return async (path,body,expected=200,origin='https://room.test')=>{
    const headers={'Content-Type':'application/json',cookie,origin}
    const req=new Request('https://room.test/api/'+path,{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{})})
    const response=await api(req,getDb())
    const data=await response.json()
    assert.equal(response.status,expected,JSON.stringify(data))
    if(response.headers.has('Set-Cookie')){
      const c=response.headers.get('Set-Cookie')
      assert.match(c,/HttpOnly.+SameSite=Lax.+Secure/)
      cookie=c.split(';')[0]
    }
    return data
  }
}
test('双人真实请求、关闭数据库重开、同时提交与到期边界',async()=>{
  const path=join(mkdtempSync(join(tmpdir(),'tz-')),'test.sqlite')
  let db=openDatabase(path)
  const [a,b,c]=[1,2,3].map(()=>client(()=>db))
  const creds=name=>({name,password: 'testing-12345'})
  await a('register',creds('海鸥'))
  await b('register',creds('小林'))
  await c('register',creds('访客'))
  await c('register',creds('海鸥'),409)
  await b('rooms',{game:'poles'},403,'https://other.test')
  await b('rooms',{game:'unknown'},400)
  const {room:r}=await a('rooms',{game:'poles',private:true})
  const p='rooms/'+r.id
  assert.equal(r.expiresAt-r.createdAt,48*3600*1000)
  assert.equal((await b('rooms')).public.length,0)
  await b(p,undefined,403)
  await b(p+'/join',{})
  await c(p+'/join',{},409)
  await c(p+'/play',{action:{}},403)
  await a(p+'/cancel',{},409)
  const moves=(round,seat)=>({action:{round,plan:seat?[0,2,3,0,1,1]:[3,1,0,1,0,2]}})
  await a(p+'/play',moves(1,0))
  await a(p+'/play',moves(1,0),409)
  assert.equal((await b(p)).room.view.plan,null)
  await a('logout',{})
  await a(p,undefined,401)
  db.db.close()
  db=openDatabase(path)
  await a('login',creds('海鸥'))
  assert.deepEqual((await a(p)).room.view.plan,moves(1,0).action.plan)
  await b(p+'/play',moves(1,1))
  for(let n=2;n<=6;n++){
    await Promise.all([a(p+'/play',moves(n,0)),b(p+'/play',moves(n,1))])
  }
  const result=(await a(p)).room
  assert.equal(result.status,'finished')
  assert.equal(result.view.history.length,6)
  assert.equal(result.version,14)
  assert.deepEqual((await b(p)).room.result,result.result)
  assert.equal(db.db.prepare('SELECT count(*) AS n FROM room_events WHERE room_id=?').get(r.id).n,14)
  const waiting=(await a('rooms',{game:'gomoku'})).room
  assert.equal((await c('rooms')).public[0].id,waiting.id)
  const key='rooms/'+waiting.id
  await b(key+'/join',{})
  await a(key+'/play',{action:{ply:0,index:112}})
  db.db.exec('UPDATE rooms SET expires_at=0')
  assert.equal((await a(p)).room.status,'finished')
  assert.equal((await b(key)).room.status,'expired')
  assert.equal((await b(key)).room.view.board[112],1)
  await b(key+'/play',{action:{ply:1,index:111}},409)
  db.db.close()
})
test('所有 AI 对局均能通过 HTTP 接口结束',async()=>{
  const db=openDatabase(':memory:')
  const user=client(()=>db)
  await user('register',{name:'测试账号',password:'testing-12345'})
  for(const game of Object.keys(games)){
    let {room}=await user('rooms',{game,ai:true})
    let count=0
    while(room.status==='playing' && count++<1200){
      const {round,ply,legal}=room.view
      const action=['twilight','brass'].includes(game)?games[game].bot(JSON.parse(db.db.prepare('SELECT state FROM rooms WHERE id=?').get(room.id).state),0):game==='poles'?{round,plan:[2,2,1,1,1,0]}:{ply,index:legal[0]}
      room=(await user('rooms/'+room.id+'/play',{action})).room
    }
    assert.equal(room.status,'finished')
    assert.ok(room.result.reason)
  }
  db.db.close()
})

test('冷战热斗：房主执美国、开局续局、并发头条和访问隔离',async()=>{
  const db=openDatabase(':memory:')
  const [us,ussr,visitor]=[1,2,3].map(()=>client(()=>db))
  const login=name=>({name,password:'a-good-demo-password'})
  await us('register',login('东海'))
  await ussr('register',login('西山'))
  await visitor('register',login('北辰'))
  await us('rooms',{game:'twilight',hostSeat:5},400)
  const r=(await us('rooms',{game:'twilight',private:true,optional:false,hostSeat:1})).room
  assert.equal(r.seat,1)
  const url='rooms/'+r.id
  const joined=(await ussr(url+'/join',{})).room
  assert.deepEqual(joined.players,['西山','东海'])
  assert.equal(joined.view.deckCount,19)
  await visitor(url,undefined,403)
  await visitor(url+'/play',{action:{serial:0,value:'poland'}},403)
  await us(url+'/play',{action:{serial:0,value:'poland'}},409)
  const step=async (client,serial,value)=>client(url+'/play',{action:{serial,value}})
  for(let i=0;i<13;i++)await step(i<6?ussr:us,i,i<6?'poland':'westgermany')
  const red=(await ussr(url)).room.view
  const blue=(await us(url)).room.view
  assert.ok(red.hand.every(id=>!blue.hand.includes(id)))
  assert.equal(blue.enemyHand,null)
  assert.equal(red.enemyHand,null)
  await us('logout',{})
  await us('login',login('东海'))
  assert.deepEqual((await us(url)).room.view,blue)
  const first=red.options[0].value,second=blue.options[0].value
  await Promise.all([step(ussr,red.serial,first),step(us,blue.serial,second)])
  const next=(await ussr(url)).room
  assert.equal(next.version,17)
  assert.deepEqual(next.view.headlines,[first,second])
  assert.equal((await us(url)).room.version,next.version)
  assert.equal(db.db.prepare('SELECT COUNT(*) AS n FROM room_events WHERE room_id=?').get(r.id).n,17)
  db.db.close()
})

test('中国内战：升级前的房间仍使用标准规则，保留房主阵营和牌组',()=>{
  const db=new DatabaseSync(':memory:')
  const apply=file=>db.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'))
  apply('0000_platform.sql')
  apply('0001_game_settings.sql')
  db.exec(`INSERT INTO users VALUES(1,'房主','房主','salt','hash',100000,0);
    INSERT INTO rooms(id,game,host_id,ai,private,created_at,expires_at,status,version,revision,host_seat,optional_cards)
    VALUES('ABCDEF','twilight',1,0,0,0,1,'waiting',1,'initial',1,1)`)
  apply('0002_chinese_civil_war.sql')
  const row=db.prepare('SELECT host_seat,optional_cards,civil_war FROM rooms').get()
  assert.deepEqual({...row},{host_seat:1,optional_cards:1,civil_war:0})
  db.close()
})

test('中国内战：房主选项在等待、加入和恢复时保持一致，兼容旧客户端',async()=>{
  const path=join(mkdtempSync(join(tmpdir(),'tz-')),'test.sqlite')
  let db=openDatabase(path)
  const [owner,guest]=[0,1].map(()=>client(()=>db))
  await owner('register',{name:'房主',password:'testing-12345'})
  await guest('register',{name:'客人',password:'testing-12345'})
  for(const civilWar of [null,1,'false',{}]) await owner('rooms',{game:'twilight',civilWar},400)
  const {room}=await owner('rooms',{game:'twilight',civilWar:true,optional:false,hostSeat:1})
  const url='rooms/'+room.id
  assert.equal(room.civilWar,true)
  assert.equal(room.view,null)
  assert.equal((await guest('rooms')).public[0].civilWar,true)
  db.db.close()
  db=openDatabase(path)
  const joined=(await guest(url+'/join',{civilWar:false})).room
  assert.equal(joined.seat,0)
  assert.equal(joined.optional,false)
  assert.equal(joined.civilWar,true)
  assert.equal(joined.view.civilWar,true)
  assert.equal(joined.view.china,null)
  assert.equal(joined.view.chinaPoints,0)
  await guest(url+'/play',{action:{serial:0,value:'poland'}})
  db.db.close()
  db=openDatabase(path)
  const saved=(await owner(url)).room
  assert.equal(saved.civilWar,true)
  assert.equal(saved.view.civilWar,true)
  assert.equal(saved.view.china,null)
  assert.equal(saved.version,3)
  const legacy=(await owner('rooms',{game:'twilight'})).room
  assert.equal(legacy.civilWar,false)
  const standard=(await guest('rooms/'+legacy.id+'/join',{})).room
  assert.equal(standard.view.civilWar,false)
  assert.equal(standard.view.china,0)
  db.db.close()
})

test('中国内战：人机房间支持两种开局，规则与可选牌组相互独立',async()=>{
  const db=openDatabase(':memory:')
  const player=client(()=>db)
  await player('register',{name:'玩家',password:'testing-12345'})
  for(const civilWar of [true,false]){
    for(const optional of [true,false]){
      const {room}=await player('rooms',{game:'twilight',ai:true,civilWar,optional})
      assert.equal(room.civilWar,civilWar)
      assert.equal(room.view.civilWar,civilWar)
      assert.equal(room.view.china,civilWar?null:0)
      assert.equal(room.view.chinaUp,!civilWar)
      assert.equal(room.optional,optional)
      assert.equal(room.view.deckCount,optional?22:19)
    }
  }
  const other=(await player('rooms',{game:'gomoku',civilWar:true,ai:true})).room
  assert.equal(other.civilWar,false)
  db.db.close()
})

test('伯明翰 · 多真人及人机混合的整局跨时代重连，归档逐版还原',async t=>{
  const {decodeArchive}=await import('../server/archive.mjs')
  const {rmSync}=await import('node:fs')
  const dir=mkdtempSync(join(tmpdir(),'brass-room-'))
  const filename=join(dir,'test.db')
  let db=openDatabase(filename)
  t.after(()=>{db.db.close();rmSync(dir,{recursive:true,force:true})})
  const people=Array.from({length:4},()=>client(()=>db))
  for(const [i,call] of people.entries())await call('register',{name:'实测玩家'+i,password:'brass-integration'})
  for(const [n,bots] of [[2,[]],[3,[1]],[4,[]],[4,[2,3]]]){
    const owner=people[0]
    const start=(await owner('rooms',{game:'brass',capacity:n})).room
    const key='rooms/'+start.id
    let room=start
    for(let seat=1;seat<n;seat++){
      const ai=bots.includes(seat)
      const command=ai?{version:room.version,add:true,seat}:{}
      room=(await (ai?owner:people[seat])(key+(ai?'/bot':'/join'),command)).room
    }
    room=(await owner(key+'/start',{version:room.version})).room
    let reloaded=false
    for(let i=0;room.status==='playing'&&i<220;i++){
      const seat=room.view.turn
      assert.ok(!bots.includes(seat))
      const call=people[seat]
      const observed=(await call(key)).room
      if(!reloaded&&observed.view.era==='rail'){
        db.db.close()
        db=openDatabase(filename)
        assert.deepEqual((await call(key)).room,observed)
        reloaded=true
      }
      observed.view.players.forEach((p,j)=>{
        assert.equal(Array.isArray(p.hand),seat===j)
        assert.equal(typeof p.discard,'number')
      })
      const raw=db.db.prepare('SELECT state FROM rooms WHERE id=?').get(room.id).state
      const action=games.brass.bot(JSON.parse(raw),seat)
      if(i===0){
        await people[(seat+1)%n](key+'/play',{action},bots.includes((seat+1)%n)?403:409)
      }
      room=(await call(key+'/play',{action})).room
      if(i===0)await call(key+'/play',{action},409)
    }
    assert.ok(reloaded)
    assert.equal(room.status,'finished')
    assert.equal(room.view.settlements.length,2)
    for(let i=0;i<n;i++)if(!bots.includes(i)){
      const final=(await people[i](key)).room
      assert.deepEqual(final.logs,room.logs)
      assert.deepEqual(final.result,room.result)
    }
    const events=db.db.prepare('SELECT state,version FROM room_events WHERE room_id=? ORDER BY version').all(room.id)
    assert.equal(events.length,room.version)
    let state=null
    for(const record of events)state=await decodeArchive(state,record.state,record.version)
    assert.equal(state,db.db.prepare('SELECT state FROM rooms WHERE id=?').get(room.id).state)
  }
})

test('伯明翰 · 教学局在等候、换人、加入 AI 和重连后保留，开局者不能改房间模式',async t=>{
  const db=openDatabase(':memory:')
  t.after(()=>db.db.close())
  const a=client(()=>db),b=client(()=>db)
  for(const [i,call] of [a,b].entries())await call('register',{name:'教学玩家'+i,password:'brass-integration'})
  await a('rooms',{game:'brass',intro:'true'},400)
  await a('rooms',{game:'twilight',intro:true},400)
  const start=(await a('rooms',{game:'brass',capacity:3,intro:true})).room
  const key='rooms/'+start.id
  assert.equal(start.intro,true)
  assert.equal(start.view,null)
  assert.equal((await b('rooms')).public[0].intro,true)
  await b(key+'/join',{})
  await b(key+'/leave',{})
  const after=(await b(key+'/join',{})).room
  const ready=(await a(key+'/bot',{seat:2,add:true,version:after.version})).room
  assert.equal(ready.view,null)
  assert.equal(ready.intro,true)
  const started=(await a(key+'/start',{version:ready.version,intro:false})).room
  assert.equal(started.view.intro,true)
  assert.equal((await b(key)).room.view.intro,true)
  const solo=(await a('rooms',{game:'brass',ai:true,capacity:4,intro:true})).room
  assert.equal(solo.view.intro,true)
  assert.deepEqual(solo.bots,[1,2,3])
})
