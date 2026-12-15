import test from 'node:test'
import assert from 'node:assert/strict'
import {create,view,play,bot} from '../games/twilight.mjs'
import {cards} from '../games/ts-cards.mjs'

const act=(s,p,value)=>play(s,p,{value,serial:s.serial})
function start(){
  let s=create()
  for(let i=0;i<6;i++)s=act(s,0,'poland')
  for(let i=0;i<7;i++)s=act(s,1,'westgermany')
  return s
}
function headline(red,blue,redHand,blueHand){
  let s=start()
  s.hands=[[red,...redHand],[blue,...blueHand]]
  s=act(s,0,red)
  return act(s,1,blue)
}
test('开局、两种牌库及秘密头条，双方可同时发送',()=>{
  for(const optional of [false,true]){
    const s=create({optional})
    const deck=[...s.hands.flat(),...s.deck]
    assert.equal(new Set(deck).size,optional?38:35)
    assert.ok(deck.every(id=>cards[id].era===1&&id!==6))
    assert.equal(s.inf.canada[1],2)
    assert.equal(s.hands[0].length,8)
    assert.throws(()=>act(s,1,'italy'))
    assert.throws(()=>act(s,0,'uk'))
  }
  let s=start()
  const serial=s.serial
  s.hands=[[8,5],[103,18]]
  s=act(s,0,8)
  const v=view(s,1)
  assert.deepEqual(v.headlines,[null,null])
  assert.equal(v.enemyHand,null)
  for(const secret of ['hands','queue','wait','deck'])assert.ok(!Object.hasOwn(v,secret))
  s=play(s,1,{value:103,serial})
  assert.equal(s.inf.cuba[0],0)
  assert.ok(s.discard.includes(8)&&s.discard.includes(103))
  assert.throws(()=>play(s,1,{value:103,serial}))
})
test('头条同点美国先结算，星标移出，行动范围及多步复原',()=>{
  let s=headline(8,9,[7,10],[20])
  assert.ok(s.log.indexOf('结算《'+cards[9].name+'》')<s.log.indexOf('结算《'+cards[8].name+'》'))
  assert.ok(s.removed.includes(8)&&s.removed.includes(9))
  assert.equal(s.inf.cuba[0],3)
  s=act(s,0,'ops:7')
  s=act(s,0,'influence')
  assert.ok(!view(s,0).options.some(x=>x.value==='brazil'))
  assert.throws(()=>act(s,0,'mexico'))
  s=act(s,0,'haiti')
  s=JSON.parse(JSON.stringify(s))
  assert.ok(!view(s,0).options.some(x=>x.value==='dominicanrepublic'))
  assert.equal(s.inf.haiti[0],1)
  assert.equal(s.queue[0].used,1)
  s=act(s,0,'stop')
  assert.equal(s.active,1)
})
test('对方事件先后可选，行动阶段的国家可达性不因事件扩大',()=>{
  for(const order of ['before','after']){
    let s=headline(8,18,[83,9],[20])
    s=act(s,0,order+':83')
    assert.equal(s.inf.argentina[0],Number(order==='before'))
    s=act(s,0,'influence')
    assert.ok(!view(s,0).options.some(x=>x.value==='uruguay'))
    s=act(s,0,'stop')
    assert.equal(s.inf.argentina[0],1)
    assert.equal(s.vp,3)
    assert.ok(s.removed.includes(83))
  }
})
test('中国牌全亚洲奖励、背面传递与地区禁令',()=>{
  let s=headline(8,18,[9,11],[20])
  s=act(s,0,'ops:6')
  assert.equal(s.china,1)
  assert.equal(s.chinaUp,false)
  s=act(s,0,'influence')
  for(let n=0;n<4;n++)s=act(s,0,'northkorea')
  assert.ok(view(s,0).options.some(x=>x.value==='northkorea'))
  assert.ok(!view(s,0).options.some(x=>x.value==='poland'))
  s=act(s,0,'northkorea')
  assert.equal(s.inf.northkorea[0],8)
  assert.equal(s.active,1)
  assert.ok(!view(s,1).options.some(x=>x.card===6))
})
test('嵌套行动触发核战时由行动方负责，非行动方可见的手牌不会泄露给旁观者',()=>{
  let s=headline(8,18,[26,5],[20])
  s.defcon=2
  s=act(s,0,'before:26')
  assert.deepEqual(view(s,1).enemyHand,[5])
  assert.equal(view(s,0).enemyHand,null)
  s=act(s,1,'coup')
  const options=view(s,1).options
  assert.ok(options.some(x=>x.value==='cuba'))
  assert.ok(!options.some(x=>['eastgermany','northkorea','iraq'].includes(x.value)))
  s=act(s,1,'cuba')
  assert.equal(s.defcon,1)
  assert.equal(s.result.winner,1)
  assert.equal(view(s,0).options.length,0)
})
test('随机对局逐步经过 JSON 存取，任意决策点都能继续至终局',()=>{
  let s=create()
  for(let n=0;n<1250&&!s.result;n++){
    const seat=s.wait.seat===-1?Number(s.headlines[0]!==null):s.wait.seat
    const a=bot(s,seat)
    assert.ok(a)
    const loaded=JSON.parse(JSON.stringify(s))
    assert.deepEqual(view(s,seat),view(loaded,seat))
    s=play(loaded,seat,a)
    assert.equal(s.serial,n+1)
    assert.ok(s.defcon>=1&&s.defcon<=5&&s.turn<=10)
  }
  assert.ok(s.result)
  assert.ok(s.log.length>0)
})
