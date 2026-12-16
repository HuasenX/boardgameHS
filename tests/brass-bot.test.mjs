import {test} from 'node:test'
import assert from 'node:assert/strict'
import {edges,types} from '../games/brass-data.mjs'
import {decide} from '../games/brass-bot.mjs'
import {options} from '../games/brass-actions.mjs'

const edge=(a,b)=>edges.findIndex(e=>e.a===a&&e.b===b)
const tile=(type,index,owner,qty=0,flipped=false)=>({type,index,owner,qty,flipped})
function scenario(hand){
  return {
    turn:0,serial:14,phase:'act',era:'rail',round:10,rounds:10,remaining:1,
    market:{coal:11,iron:9},buildings:{},links:{},merchants:[],
    players:[hand,3].map(cards=>({hand:cards,money:20,vp:0,pos:10,spent:0,
      stock:Object.fromEntries(types.map(type=>[type,0]))}))
  }
}
function choose(s){
  const plans=options(s,0)
  if(s.phase==='act')plans.push({kind:'pass',cost:0},{kind:'loan',cost:0})
  else plans.push({kind:'done',cost:0})
  const snapshot=JSON.stringify(s)
  const move=decide(s,0,plans)
  assert.equal(JSON.stringify(s),snapshot)
  assert.equal(move.serial,s.serial)
  return {...plans[move.choice],discards:move.discards}
}

test('伯明翰 AI 终局优先售出高分陶瓷，消耗自家最后一桶啤酒，继续销售不弃牌',()=>{
  const s=scenario(['pottery'])
  s.links[edge('birmingham','coventry')]=0
  s.links[edge('birmingham','oxford')]=1
  s.merchants=[{city:'oxford',beer:1,types:['pottery']}]
  s.buildings={'coventry:0':tile('pottery',4,0),'north:0':tile('beer',2,0,1)}
  for(const phase of ['act','sell']){
    s.phase=phase
    const plan=choose(s)
    assert.equal(plan.kind,'sell')
    assert.deepEqual(plan.discards,phase==='act'?['pottery']:[])
    assert.deepEqual(plan.sources.map(x=>x.from).sort(),['merchant','north:0'])
  }
})

test('伯明翰 AI 末轮连接商人和翻面工厂，保留万能牌',()=>{
  const s=scenario(['wildCity','derby'])
  s.buildings={'birmingham:0':tile('cotton',3,0,0,true)}
  const plan=choose(s)
  assert.equal(plan.kind,'network')
  assert.deepEqual(plan.edges,[edge('birmingham','oxford')])
  assert.deepEqual(plan.discards,['derby'])
})

test('伯明翰 AI 资金不足且负收入即将到期时优先贷款',()=>{
  const s=scenario(['wildIndustry','goods','goods'])
  s.round=5
  s.players[0].money=0
  s.players[0].pos=7
  const plan=choose(s)
  assert.equal(plan.kind,'loan')
  assert.deepEqual(plan.discards,['goods'])
})

test('伯明翰 AI 最后一次研发只使用自己剩余的铁翻面计分',()=>{
  const s=scenario(['iron'])
  s.players[0].money=0
  s.buildings={'derby:2':tile('iron',2,1,1),'dudley:1':tile('iron',1,0,1)}
  const plan=choose(s)
  assert.equal(plan.kind,'develop')
  assert.deepEqual(plan.sources.map(x=>x.from),['dudley:1'])
})

test('伯明翰 AI 必须变卖时尽量保留已翻面的高分产业',()=>{
  const s=scenario([])
  s.phase='liquidate'
  s.players[0].money=-3
  s.buildings={'coventry:0':tile('pottery',4,0,0,true),'stoke:2':tile('goods',0,0)}
  const move=decide(s,0,Object.keys(s.buildings).map(slot=>({kind:'liquidate',slot,cost:0})))
  assert.equal(move.choice,1)
  assert.deepEqual(move.discards,[])
})

test('伯明翰 AI 负收入时避免用尽现金建厂导致立即变卖',()=>{
  const s=scenario(['beer','stone'])
  s.era='canal'
  s.round=4
  s.market.iron=4
  s.players[0].stock.beer=2
  s.players[0].money=11
  s.players[0].pos=7
  s.buildings={'stoke:1':tile('pottery',0,0)}
  s.links[edge('stoke','warrington')]=0
  s.merchants=[{city:'warrington',types:['pottery'],beer:0}]
  const plans=options(s,0)
  assert.ok(plans.some(p=>p.kind==='build'&&p.type==='beer'&&p.cost===11))
  assert.equal(choose(s).kind,'loan')
})

test('伯明翰 AI 探查弃三张，建造只打可用手牌',()=>{
  const s=scenario(['beer','beer','stone','derby'])
  s.round=3
  const scout=decide(s,0,[{kind:'scout',cost:0}])
  assert.equal(scout.discards.length,3)
  const plan={kind:'build',slot:'derby:0',type:'cotton',cost:15,cards:['derby'],sources:[]}
  s.players[0].stock.cotton=3
  assert.deepEqual(decide(s,0,[plan]).discards,['derby'])
})
