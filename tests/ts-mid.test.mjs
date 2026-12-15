import test from 'node:test'
import assert from 'node:assert/strict'
import { event } from '../games/ts-mid.mjs'
import { cards } from '../games/ts-cards.mjs'
import { ids, countries } from '../games/ts-map.mjs'

function game(dice=[]){
  const s={inf:Object.fromEntries(ids.map(id=>[id,[0,0]])), hands:[[],[]], deck:[], discard:[], removed:[],
    defcon:3, vp:0, flags:{}, mil:[0,0], space:[0,0], china:0, chinaUp:true, revealed:[false,false], turn:5}
  const log=[],calls=[]
  const h={
    ask:(p,title,opts)=>({p,title,opts}),
    log:t=>log.push(t),roll:()=>dice.shift()??3,rand:n=>n-1,
    vp:(p,n)=>s.vp+=(p?1:-1)*n,
    mil:(p,n)=>s.mil[p]=Math.min(5,s.mil[p]+n),
    add:(p,c,n)=>s.inf[c][p]=Math.max(0,s.inf[c][p]+n),
    defcon:d=>s.defcon=d,
    space:(p,n)=>s.space[p]=Math.min(s.space[p]+n,8),
    discard:(p,id)=>{
      assert.ok(s.hands[p].includes(id))
      s.hands[p].splice(s.hands[p].indexOf(id),1)
      s.discard.push(id)
    },
    refill:()=>s.deck.push(...s.discard.splice(0)),
    draw:(p,n)=>{while(n-->0) s.hands[p].push(s.deck.pop())},
    ops:(_,id)=>cards[id].ops,
    shuffle:a=>{calls.push(['shuffle']);return a.reverse()},
    trigger:(...args)=>calls.push(['trigger',...args]),
    free:(...args)=>calls.push(['free',...args]),
    play:(...args)=>calls.push(['play',...args]),
    canCoup:(p,c)=>s.inf[c][1-p]>0,
    coup:(p,c,n,opts)=>{calls.push(['coup',p,c,n,opts]);return 1}
  }
  function start(id,p=cards[id].side??0){
    let e={id,p,actor:p}
    function step(choice){
      // Simulate persisting and resuming a private decision.
      e=JSON.parse(JSON.stringify(e))
      return event(s,e,h,choice)
    }
    return {step,get e(){return e}}
  }
  return {s,h,start,calls,log}
}
const values=q=>q.opts.map(o=>o.value)
test('所有中期非计分事件均可从存档状态推进至下一步或完成',()=>{
  const list=Object.values(cards).filter(c=>c.era===2&&!c.scoring)
  assert.equal(list.length,44)
  for(const {id} of list) {
    const {s,start}=game()
    s.hands=[[2,4,7],[3,5,8]]
    s.deck=[11,12,13,14,15]
    s.inf.iran=[0,3]
    s.inf.guatemala=[0,2]
    s.inf.sudan=[0,1]
    s.inf.cuba=[2,1]
    const {step}=start(id)
    let q=step(),i=0
    while(q){
      assert.ok(q.opts.length&&++i<20,'事件 '+id)
      for(const opt of q.opts) assert.ok(opt.label)
      q=step(q.opts[0].value)
    }
  }
})
test('局部战争遵守北约保护、相邻超级大国修正，失败仍获军事行动',()=>{
  const {s,start}=game([3,4])
  s.flags[21]=true
  for(const id of ['italy','spain','greece','turkey']) s.inf[id]=[0,2]
  s.inf.mexico=[1,2]
  const targets=values(start(36).step())
  for(const c of ['italy','spain','greece','turkey','austria','canada'])assert.ok(!targets.includes(c))
  start(36).step('mexico')
  assert.deepEqual(s.inf.mexico,[1,2]);assert.equal(s.mil[0],3)
  start(36).step('mexico')
  assert.deepEqual(s.inf.mexico,[3,0]);assert.equal(s.vp,-1)
})
test('峰会按支配大区加值，胜者可移动 DEFCON，平手不重掷',()=>{
  const {s,start}=game([3,3,1,1])
  assert.equal(start(45).step(),undefined)
  assert.equal(s.vp,0)
  s.inf.mexico=[0,2];s.inf.haiti=[0,1]
  const {step}=start(45),q=step()
  assert.equal(q.p,1)
  assert.deepEqual(values(q),[2,3,4]);assert.equal(s.vp,2)
  step(4);assert.equal(s.defcon,4);assert.equal(s.vp,2)
})
test('限制战略武器谈判仅可回收非计分牌，军政府先部署再免费行动',()=>{
  const {s,start,calls}=game()
  s.discard=[37,5,79]
  const salt=start(43)
  assert.deepEqual(values(salt.step()),[5,'done'])
  assert.equal(s.defcon,5);assert.ok(s.flags[43])
  salt.step(5);assert.deepEqual(s.hands[0],[5]);assert.deepEqual(s.discard,[37,79])
  const junta=start(47,1)
  const targets=values(junta.step())
  assert.equal(targets.length,20)
  assert.ok(targets.every(c=>['ca','sa'].includes(countries[c].region)))
  junta.step('chile')
  assert.deepEqual(s.inf.chile,[0,2])
  assert.deepEqual(calls,[['free',1,2,{modes:['coup','realign'],targets,ignoreDefcon:true,noMil:true}]])
})
test('导弹妒忌交换先于事件，平手让出牌者选，对手事件只供行动',()=>{
  const {s,start,calls}=game()
  s.hands[1]=[71,48,61,51]
  const envy=start(49)
  const q=envy.step()
  assert.equal(q.p,1);assert.deepEqual(values(q),[61,51])
  envy.step(61)
  assert.equal(s.flags[49],1);assert.equal(envy.e.keep,true)
  assert.deepEqual(s.hands[1],[71,48,51,49])
  assert.deepEqual(calls,[['trigger',61,0]])
  const next=game()
  next.s.hands[0]=[7,42]
  next.start(49,1).step(7)
  assert.deepEqual(next.s.hands[0],[42,49])
  assert.deepEqual(next.s.discard,[7])
  assert.deepEqual(next.calls,[['free',1,3]])
  assert.equal(next.s.flags[49],0)
})
test('粮食交易里的抽牌可归还或打出，无手牌时仍给美国行动点',()=>{
  for(const pick of [2,'done',null]){
    const {s,start,calls}=game()
    const {step}=start(67)
    if(pick===null)step()
    else {
      s.hands[0]=[8,2]
      const q=step()
      assert.equal(q.p,1);assert.deepEqual(values(q),[2,'done'])
      step(pick)
    }
    assert.deepEqual(s.hands[0],pick===2?[8]:pick===null?[]:[8,2])
    assert.deepEqual(calls,[pick===2?['play',2,1]:['free',1,2]])
  }
})
test('美国换牌须先选完全部弃牌再补抽，允许弃计分牌',()=>{
  const {s,start}=game()
  s.hands[1]=[1,2,7]
  s.deck=[12,13,14]
  const {step}=start(77)
  step()
  step(1);step(2)
  assert.deepEqual(s.hands[1],[1,2,7])
  assert.deepEqual(s.deck,[12,13,14])
  step('done')
  assert.deepEqual(s.discard,[1,2]);assert.deepEqual(s.hands[1],[7,14,13])
})
test('德黑兰需中东控制权，牌库不足时补洗，仅公开所弃的牌并回洗余牌',()=>{
  const {s,start,calls,log}=game()
  s.deck=[41,30];s.discard=[11,12,13,14]
  assert.equal(start(108).step(),false)
  s.inf.iran=[0,2]
  const {step}=start(108)
  assert.deepEqual(values(step()),[30,41,14,13,12,'done'])
  step(41)
  assert.equal(log.length,0)
  step('done')
  assert.equal(log.length,1)
  assert.ok(log[0].includes(cards[41].name))
  assert.deepEqual(s.discard,[41]);assert.deepEqual(s.deck,[12,13,14,30,11])
  assert.deepEqual(calls,[['shuffle']])
})
test('影响力分配可在上限内重选，负向移除在无目标时结束',()=>{
  const {s,start}=game()
  const split=start(53)
  split.step()
  assert.deepEqual(values(split.step('split')).sort(),['angola','botswana'])
  split.step('angola');split.step('botswana')
  assert.equal(s.inf.southafrica[0],1);assert.equal(s.inf.angola[0],1);assert.equal(s.inf.botswana[0],1)
  const lib=start(75)
  lib.step();lib.step('mexico')
  assert.ok(!values(lib.step('mexico')).includes('mexico'))
  lib.step('cuba')
  assert.equal(s.inf.mexico[0],2)
  const voa=game()
  voa.s.inf.cuba=[3,0];voa.s.inf.italy=[3,0]
  const v=voa.start(74)
  assert.deepEqual(values(v.step()),['cuba'])
  v.step('cuba')
  assert.equal(v.step('cuba'),undefined)
  assert.equal(voa.s.inf.cuba[0],1)
})
test('中国牌转交的朝向、阻止事件与长期效果标记',()=>{
  const {s,start}=game()
  start(71).step();assert.equal(s.china,1);assert.equal(s.chinaUp,false)
  start(71).step();assert.equal(s.vp,2)
  start(58).step();assert.equal(s.china,0);assert.equal(s.chinaUp,true)
  start(76).step();assert.equal(s.china,1);assert.equal(s.chinaUp,true)
  assert.ok(values(start(76).step()).includes('taiwan'))
  for(const [flag,event] of [[96,55],[110,56],[97,59],['oil',61]]){
    s.flags[flag]=true
    assert.equal(start(event).step(),false)
    assert.equal(s.flags[event],undefined)
  }
  s.flags[106]=true
  start(42).step()
  assert.equal(s.flags[106],undefined);assert.equal(s.flags[42],true)
  const shuttle=start(73)
  shuttle.step();assert.equal(shuttle.e.keep,true);assert.equal(s.flags[73],true)
})
test('切·格瓦拉只能政变非战场国，需移除影响力才可另选第二个目标',()=>{
  const {s,start,h,calls}=game()
  for(const c of ['mexico','guatemala','haiti','italy','sudan'])s.inf[c]=[0,1]
  const {step}=start(107)
  assert.deepEqual(values(step()),['guatemala','haiti','sudan','done'])
  assert.deepEqual(values(step('sudan')),['guatemala','haiti','done'])
  assert.equal(step('haiti'),undefined)
  assert.equal(calls.length,2);assert.equal(calls[0][3],3)
  h.coup=()=>0
  assert.equal(start(107).step('haiti'),undefined)
})
