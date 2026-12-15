import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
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
test('三款 AI 对局均能通过 HTTP 接口结束',async()=>{
  const db=openDatabase(':memory:')
  const user=client(()=>db)
  await user('register',{name:'测试账号',password:'testing-12345'})
  for(const game of Object.keys(games)){
    let {room}=await user('rooms',{game,ai:true})
    let count=0
    while(room.status==='playing' && count++<1200){
      const {round,ply,legal}=room.view
      const action=game==='twilight'?games.twilight.bot(JSON.parse(db.db.prepare('SELECT state FROM rooms WHERE id=?').get(room.id).state),0):game==='poles'?{round,plan:[2,2,1,1,1,0]}:{ply,index:legal[0]}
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
