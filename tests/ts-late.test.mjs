import test from 'node:test'
import assert from 'node:assert/strict'
import { event } from '../games/ts-late.mjs'
import { cards } from '../games/ts-cards.mjs'
import { countries, ids } from '../games/ts-map.mjs'

function fixture() {
  const s = {
    vp:0, space:[0,0], mil:[0,0], defcon:3, discard:[], hands:[[],[]],
    inf:Object.fromEntries(ids.map(x=>[x,[0,0]])), flags:{}, revealed:[false,false]
  }
  const h = {
    add(p,c,k){s.inf[c][p]=Math.max(0,s.inf[c][p]+k)},
    vp(p,k){s.vp+=p?k:-k},
    mil(p,k){s.mil[p]+=k},
    defcon(n){s.defcon=n},
    ask(p,text,options){assert.ok(options.length); return {p,text,options}},
    ops:(p,n)=>cards[n].ops,
    trigger:(...args)=>{s.trigger=args},
    log:()=>{},
    free:(...args)=>{s.free=args},
    canCoup:(p,c,opt)=>opt.ignoreDefcon && s.inf[c][1-p]>0,
    coup:(...args)=>{s.coup=args},
    discard(p,n){
      assert.ok(s.hands[p].includes(n))
      s.discard.push(n)
      s.hands[p].splice(s.hands[p].indexOf(n),1)
    },
    roll:()=>4,
    rand:n=>n-1,
    win:(p,msg)=>{s.winner=p; assert.ok(msg)}
  }
  let frame, prompt
  function play(id,actor=0) {
    frame={id,p:cards[id].side??actor,actor}
    prompt=event(s,frame,h)
    return prompt
  }
  function choose(value){
    assert.ok(prompt.options.some(x=>x.value===value),String(value))
    frame=JSON.parse(JSON.stringify(frame))
    prompt=event(s,frame,h,value)
    return prompt
  }
  return {s,h,play,choose}
}
const values=prompt=>prompt.options.map(o=>o.value)

test('82/92 伊朗人质危机只加倍美国弃牌，手牌不足时仍可结算',()=>{
  const {s,play}=fixture()
  s.inf.iran=[2,5]
  s.hands=[[1,2,3],[5,12,17]]
  play(82)
  assert.deepEqual(s.inf.iran,[4,0])
  play(92,0)
  assert.deepEqual(s.hands[1],[5])
  play(92,1)
  assert.deepEqual(s.hands[0],[1,2])
  play(92,0)
  assert.deepEqual(s.discard,[17,12,3,5])
  assert.equal(s.trigger,undefined)
})

test('83/84/86/93/97/109/110 计分、移除、事件取消及持续标记',()=>{
  const {s,play}=fixture()
  s.inf.uk=[4,1]
  s.inf.libya=[5,0]
  s.flags[59]=true
  for (const id of [83,84,86,93,97,109,110]) play(id)
  assert.equal(s.vp,4)
  assert.deepEqual(s.inf.uk,[0,1])
  assert.deepEqual(s.inf.argentina,[1,0])
  assert.deepEqual(s.inf.saudiarabia,[0,2])
  assert.ok(!s.flags[59])
  for (const field of [83,86,'oil',93,97,109,110]) assert.equal(s.flags[field],true)
})

test('85 美国在太空竞赛领先才能从弃牌堆立即触发非计分牌',()=>{
  const {s,play,choose}=fixture()
  s.discard=[1,2,3,37,38,79,81,24,68]
  assert.equal(play(85),false)
  s.space=[2,3]
  const prompt=play(85)
  assert.equal(prompt.p,1)
  assert.deepEqual(values(prompt),[24,68])
  choose(24)
  assert.deepEqual(s.trigger,[24,1])
  assert.ok(!s.discard.includes(24))
})

test('87/90 改革者允许欧洲每国两点，苏联领先时最多六点；开放政策联动',()=>{
  const {s,play,choose}=fixture()
  play(90)
  assert.equal(s.free,undefined)
  assert.equal(s.defcon,4)
  assert.equal(s.vp,-2)
  assert.ok(!values(play(87)).includes('japan'))
  choose('uk')
  assert.ok(!values(choose('uk')).includes('uk'))
  choose('italy')
  assert.ok(values(choose('italy')).includes('stop'))
  choose('france')
  assert.equal(choose('france'),undefined)
  assert.equal(s.inf.france[0],2)
  play(90)
  assert.deepEqual(s.free,[0,4,{modes:['influence','realign']}])
  assert.equal(s.defcon,5)
  assert.equal(s.vp,-4)
})

test('88 清空黎巴嫩后可在同一中东国家移除两点，目标不足自动结束',()=>{
  const {s,play,choose}=fixture()
  s.inf.lebanon=[2,6]; s.inf.israel=[0,3]; s.inf.france=[0,1]
  assert.deepEqual(values(play(88)),['israel'])
  assert.deepEqual(s.inf.lebanon,[2,0])
  choose('israel'); choose('israel')
  assert.equal(s.inf.israel[1],1)
  play(88)
  assert.equal(choose('israel'),undefined)
})

test('89 击落客机首先降低 DEFCON，美国控制韩国才能获得额外行动',()=>{
  const {s,play}=fixture()
  play(89)
  assert.equal(s.vp,2); assert.equal(s.defcon,2)
  assert.equal(s.free,undefined)
  s.defcon=4; s.inf.southkorea=[0,4]
  play(89)
  assert.deepEqual(s.free,[1,4,{modes:['influence','realign']}])
  s.defcon=2
  play(89)
  assert.equal(s.vp,4)
})

test('91 免费政变只能选择尼加拉瓜邻国，96 仅允许欧洲政变或调整',()=>{
  const {s,play,choose}=fixture()
  s.inf.nicaragua=[0,5]; s.inf.cuba=[0,1]; s.inf.panama=[0,2]
  assert.deepEqual(values(play(91)),['cuba','stop'])
  assert.equal(s.inf.nicaragua[1],0)
  choose('cuba')
  assert.deepEqual(s.coup,[0,'cuba',2,{noMil:true,ignoreDefcon:true}])
  s.flags[55]=true
  play(96)
  assert.ok(!s.flags[55] && s.flags[96])
  assert.equal(s.inf.eastgermany[1],3)
  const [p,power,opts]=s.free
  assert.equal(p,1); assert.equal(power,3)
  assert.ok(opts.noMil && opts.ignoreDefcon)
  assert.deepEqual(opts.modes,['coup','realign'])
  assert.deepEqual(opts.targets,ids.filter(id=>countries[id].region==='eu'))
})

test('94 切尔诺贝利选择六大区之一',()=>{
  const {s,play,choose}=fixture()
  assert.deepEqual(values(play(94)).sort(),['af','as','ca','eu','me','sa'])
  choose('me')
  assert.equal(s.flags[94],'me')
})

test('95 美国弃牌根据修正后行动点判断，否则苏联可在两个不同南美国家翻倍',()=>{
  const {s,h,play,choose}=fixture()
  s.inf.brazil=[3,1]; s.inf.venezuela=[4,0]; s.inf.cuba=[3,1]
  s.hands[1]=[1,3,5,6,7]
  h.ops=(p,n)=>n===7?2:cards[n].ops
  const prompt=play(95)
  assert.equal(prompt.p,1)
  assert.deepEqual(values(prompt),[5,'decline'])
  choose(5)
  assert.deepEqual(s.discard,[5])
  assert.equal(s.inf.brazil[0],3)
  s.hands[1].push(5)
  play(95)
  const pick=choose('decline')
  assert.equal(pick.p,0)
  assert.deepEqual(values(pick).sort(),['brazil','venezuela'])
  assert.deepEqual(values(choose('brazil')),['venezuela'])
  choose('venezuela')
  assert.deepEqual(s.inf.brazil,[6,1]); assert.equal(s.inf.venezuela[0],8)
})

test('98 豪华版艾姆斯允许苏联查看并弃掉一张美国手牌，可选计分牌',()=>{
  const {s,play,choose}=fixture()
  s.hands[1]=[2,45]
  const ask=play(98,1)
  assert.equal(ask.p,0)
  assert.ok(s.flags[98] && s.revealed[1])
  assert.deepEqual(values(ask),[2,45])
  choose(2)
  assert.deepEqual(s.hands[1],[45])
})

test('99 西欧每国只能选一次，可提前结束，苏联只加一分',()=>{
  const {s,play,choose}=fixture()
  s.inf.france=[0,3]; s.inf.finland=[0,2]; s.inf.poland=[0,3]
  const options=values(play(99))
  assert.ok(options.includes('finland') && !options.includes('poland'))
  assert.ok(!values(choose('france')).includes('france'))
  choose('stop')
  assert.equal(s.inf.france[1],2)
  assert.equal(s.vp,-1)
})

test('100 战争游戏仅在 DEFCON 2 可触发，给对方六分后立即按净分判断胜负',()=>{
  const {s,play,choose}=fixture()
  assert.equal(play(100),false)
  s.defcon=2; s.vp=8
  play(100,1); choose('continue')
  assert.equal(s.winner,undefined)
  for(const [p,vp,winner] of [[1,8,1],[0,-6,null],[0,-5,1],[0,-7,0],[1,4,0]]){
    s.vp=vp; play(100,p); choose('end')
    assert.equal(s.winner,winner)
    assert.equal(s.vp,vp+(p?-6:6))
  }
})

test('101/102 教宗事件、战争修正及影响力转换',()=>{
  const {s,play,choose}=fixture()
  assert.equal(play(101),false)
  s.flags[68]=true; play(101)
  assert.equal(s.inf.poland[1],3)
  s.inf.iraq=[3,1]
  s.inf.iran=[3,1]
  play(102,1); choose('iraq')
  assert.equal(s.vp,0)
  assert.equal(s.mil[1],2)
  s.inf.iran=[1,1]
  play(102,1); choose('iraq')
  assert.equal(s.vp,2)
  assert.equal(s.mil[1],4)
  assert.deepEqual(s.inf.iraq,[0,4])
})
