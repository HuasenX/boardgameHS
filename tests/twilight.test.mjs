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

test('行动点修正取执行方，情报快照与艾姆斯的整回合公开分别处理',()=>{
  let s=headline(8,25,[26,5],[20])
  s=act(s,0,'before:26')
  assert.equal(s.queue[0].power,2)
  assert.equal(s.queue[0].p,1)
  s=JSON.parse(JSON.stringify(s))
  s.hands[0].push(7)
  assert.deepEqual(view(s,1).enemyHand,[5])
  assert.equal(view(s,1).enemySnapshot,true)
  s=act(s,1,'stop')
  assert.equal(s.queue[0].power,1)
  s=act(s,0,'stop')
  assert.equal(view(s,1).enemyHand,null)
  s=headline(51,62,[8],[19,20])
  assert.equal(s.queue[0].power,2)
  s.hands[1].push(3)
  assert.deepEqual(view(s,0).enemyHand,[19,20])
  s=headline(98,18,[7],[20,19])
  s=act(s,0,19)
  s.hands[1].push(26)
  assert.deepEqual(view(s,0).enemyHand,[20,26])
  assert.equal(view(s,0).enemySnapshot,false)
})
test('抵制奥运会给主办方的四点行动会受红色恐慌修正',()=>{
  let s=headline(20,31,[8],[19])
  s=act(s,1,'boycott')
  assert.equal(s.defcon,4)
  assert.equal(s.queue[0].power,3)
})
test('导弹妒忌不能换走对手仅有的计分牌，叛逃者在美国行动轮不可单独发动',()=>{
  let s=headline(49,18,[7],[2])
  assert.deepEqual(s.hands[1],[2])
  assert.ok(s.discard.includes(49))
  assert.equal(s.flags[49],undefined)
  s=headline(8,18,[7],[103,20])
  s=act(act(s,0,'ops:7'),0,'stop')
  assert.ok(view(s,1).options.some(o=>o.value==='ops:103'))
  assert.ok(!view(s,1).options.some(o=>o.value==='event:103'))
})
test('粮食交易嵌套星球大战时无法回收结算中的母牌，头条期间不能选择联合国干预',()=>{
  let s=start()
  s.space=[0,1]
  s.hands=[[8,85],[67,10]]
  s.discard=[32,25,2]
  s=act(act(s,0,8),1,67)
  assert.equal(view(s,0).options.length,0)
  s=act(act(s,1,85),1,'event:85')
  assert.deepEqual(view(s,1).options.map(o=>o.value),[25])
  assert.equal(s.discard.includes(67),false)
  s=act(JSON.parse(JSON.stringify(s)),1,25)
  assert.equal(s.flags[25],true)
  assert.ok(s.removed.includes(85))
  assert.equal(s.discard.filter(id=>id===67).length,1)
})
test('空间站与北海石油不叠加，额外轮可以放弃，结算后重置临时效果',()=>{
  let s=headline(8,18,[7],[19,20])
  s.turn=8
  s.space=[0,8]
  s.flags[86]=true
  s.flags.oil=true
  s.queue[1]={type:'norad'}
  s.queue[2]={type:'round',p:1,ar:7}
  s=act(act(s,0,'ops:7'),0,'stop')
  assert.equal(s.ar,7)
  s=act(act(s,1,'ops:19'),1,'stop')
  assert.equal(s.ar,8)
  assert.equal(s.active,1)
  s=act(s,1,'pass')
  assert.equal(s.phase,'end')
  assert.equal(s.ar,8)
  s=act(s,1,'stop')
  assert.equal(s.turn,9)
  assert.equal(s.flags[86],undefined)
  assert.equal(s.flags.oil,true)
  assert.equal(s.hands[1].length,9)
  assert.ok(s.hands[1].includes(20))
})
test('回合末没有额外行动时不虚增轮次，太空特权不可弃计分牌',()=>{
  let s=headline(8,18,[7],[19,20,2])
  s.space=[0,6]
  s.queue[2]={type:'round',p:1,ar:6}
  s=act(act(s,0,'ops:7'),0,'stop')
  assert.deepEqual(view(s,1).options.map(o=>o.value),['score:2'])
  s=act(s,1,'score:2')
  assert.equal(s.ar,6)
  assert.equal(s.phase,'end')
  assert.deepEqual(view(s,1).options.map(o=>o.value),[19,20,'stop'])
  s=act(s,1,20)
  assert.ok(s.discard.includes(20))
  assert.equal(s.turn,2)
})

test('核潜艇仅保护行动点政变，事件直接给予的免费政变仍影响 DEFCON',()=>{
  for(const free of [false,true]){
    let s=headline(8,41,[7],[47,2])
    s.defcon=2
    s=act(act(s,0,'ops:7'),0,'stop')
    s=act(s,1,free?'event:47':'ops:47')
    if(free)s=act(s,1,'mexico')
    s=act(s,1,'coup')
    const target=view(s,1).options.find(o=>o.value==='cuba')
    assert.equal(target.label.includes('将导致落败'),free)
    s=act(s,1,'cuba')
    assert.equal(s.defcon,free?1:2)
    assert.equal(s.mil[1],free?0:2)
    if(free)assert.equal(s.result.winner,0)
    else assert.equal(s.result,null)
  }
})
test('牌面行动点预览只返回本方的牌，叠加修正不改变头条印刷点数',()=>{
  const s=headline(51,31,[26,7],[19,20])
  assert.deepEqual(view(s,0).handOps,{6:4,7:3,26:1})
  assert.deepEqual(view(s,1).handOps,{19:1,20:2})
  assert.equal(cards[7].ops,3)
  delete s.flags[51]
  assert.deepEqual(view(s,0).handOps,{6:3,7:2,26:1})
})

function lastAction(){
  let s=headline(8,18,[7],[20])
  s.turn=10
  s.queue[2]={type:'round',p:1,ar:7}
  s=act(act(s,0,'ops:7'),0,'stop')
  s=act(s,1,'ops:20')
  for(const id in s.inf)s.inf[id]=[0,0]
  s.mil=[5,5]
  s.china=1
  s.chinaUp=false
  return s
}
test('10.3.2 最终计分中途达到 20 VP 仍须计完六区，中国牌另计，东南亚不重复计分',()=>{
  let s=lastAction()
  s.vp=19
  s.inf.uk=[0,5]
  s.inf.france=[0,3]
  for(const id of ['pakistan','india','thailand','japan','northkorea','southkorea',
    'libya','egypt','israel','iraq','iran','saudiarabia','mexico','cuba','panama'])s.inf[id]=[5,0]
  s.flags[73]=true
  s=act(s,1,'stop')
  // First Europe would take the US to 27. Then Asia (including Japan),
  // the Middle East and Central America reverse the lead.
  assert.equal(s.vp,19+8-16-13-10+1)
  assert.equal(s.result.winner,0)
  assert.match(s.result.reason,/最终计分/)
})
test('最终计分时欧洲控制权优先，即使另一方领先 19 VP',()=>{
  let s=lastAction()
  s.vp=19
  for(const id of ['italy','france','eastgermany','westgermany','poland'])s.inf[id]=[5,0]
  s=act(s,1,'stop')
  assert.equal(s.result.winner,0)
  assert.match(s.result.reason,/控制欧洲/)
})
test('终局计分前先结算双方军事行动差额，可以在进入区域计分前获胜',()=>{
  let s=lastAction()
  s.vp=19
  s.mil=[2,3]
  s=act(s,1,'stop')
  assert.equal(s.vp,20)
  assert.equal(s.result.winner,1)
  assert.match(s.result.reason,/20 VP/)
})
