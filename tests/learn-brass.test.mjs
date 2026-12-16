import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {lessons,scene} from '../ui/learn-brass.js'
import {create,legal,play,tally} from '../games/brass.mjs'
import {edges,tiles,income} from '../games/brass-data.mjs'

const step=(chapter,index)=>lessons[chapter-1].steps[index-1]
const final=(chapter,index,label)=>Object.fromEntries(step(chapter,index).after)[label]
const correct=(chapter,index)=>{
  const x=step(chapter,index)
  return x.choices[x.answer]
}
const all=lessons.flatMap(l=>l.steps)
test('伯明翰教学 · 每个步骤都有前后局面、独立的可点击选项和反馈',()=>{
  assert.equal(lessons.length,7)
  assert.equal(all.length,35)
  const {window}=new JSDOM()
  const root=window.document.body
  for(const exercise of all){
    const {prompt,choices,answer,before,after,hint,explain}=exercise
    assert.ok(prompt&&hint&&explain)
    assert.ok(choices.length>=2&&choices.length<=4)
    assert.equal(new Set(choices).size,choices.length)
    assert.ok(Number.isInteger(answer)&&choices[answer])
    assert.ok(before.length>=2&&before.length<=4)
    assert.deepEqual(before.map(x=>x[0]),after.map(x=>x[0]))
    assert.notDeepEqual(before,after)
    const snapshot=structuredClone(exercise)
    root.innerHTML=scene(exercise,false)
    const picks=[...root.querySelectorAll('button[data-pick]')]
    assert.deepEqual(picks.map(b=>b.textContent.trim()),choices)
    assert.deepEqual(picks.map(b=>Number(b.dataset.pick)),choices.map((_,i)=>i))
    assert.ok(picks.every(p=>p.querySelector('svg')))
    assert.equal(root.querySelector('script,[src],[href],[onclick]'),null)
    root.innerHTML=scene(exercise,true)
    assert.equal(root.querySelector('[data-pick]'),null)
    assert.ok(root.textContent.replace(/✓\s*/g,'✓').includes('✓'+choices[answer]))
    assert.deepEqual(exercise,snapshot)
  }
  const x=structuredClone(all[0])
  x.title=x.choices[0]=x.icons[0]=x.diagram[0][1]='<img src="x" onerror="bad()">'
  root.innerHTML=scene(x,false)
  assert.equal(root.querySelector('img,[onerror]'),null)
  window.close()
})

function start(){
  const s=create()
  s.order=[0,1]
  s.turn=0
  s.players[0].hand=['worcester','birmingham','coal','cannock','beer','iron','dudley','worcester']
  s.players[1].hand=['beer','beer','coal','birmingham','tamworth','coventry','coventry','iron']
  return s
}
function act(s,kind,ok=()=>true){
  const plans=legal(s)
  const choice=plans.findIndex(p=>p.kind===kind&&ok(p))
  assert.notEqual(choice,-1,kind)
  const discards=plans[choice].cards?.slice(0,1)??s.players[s.turn].hand.slice(0,kind==='scout'?3:1)
  return play(s,s.turn,{serial:s.serial,choice,discards})
}
function edge(a,b){
  const id=edges.findIndex(e=>e.a===a&&e.b===b)
  assert.ok(id>=0)
  return id
}
const level=(type,n)=>tiles[type].findIndex(t=>t.level===n)
function place(s,slot,type,owner,n,qty,flipped=false){
  s.buildings[slot]={type,index:level(type,n),owner,qty,flipped}
}

test('伯明翰教学 · 用引擎复现伍斯特首轮、第二轮铺运河、商人酒和免费研发',()=>{
  let s=start()
  s.merchants=[{city:'gloucester',types:['cotton'],beer:1}]
  assert.equal(correct(1,1),'伍斯特')
  s=act(s,'build',p=>p.slot==='worcester:0')
  assert.equal(s.players[0].top,'worcester')
  assert.equal(final(1,2,'现金'),'£'+s.players[0].money)
  assert.equal(final(1,3,'手牌'),s.players[0].hand.length+' 张')
  s=act(s,'build',p=>p.slot==='north:0')
  assert.equal(s.turn,1)
  s=act(act(s,'pass'),'pass')
  s=act(s,'network',p=>p.edges[0]===edge('worcester','gloucester'))
  assert.equal(final(1,4,'现金'),'£'+s.players[0].money)
  assert.equal(final(1,4,'手牌'),s.players[0].hand.length+' 张')
  s=act(s,'sell',p=>p.bonusType==='coal')
  const p=s.players[0]
  assert.equal(final(1,5,'收入轨'),'第 '+p.pos+' 格')
  assert.equal(final(1,5,'轮收入'),'£'+income(p.pos))
  assert.equal(final(1,5,'商人酒'),s.merchants[0].beer+' 桶')
  assert.equal(tiles.coal[p.stock.coal].level,2)
  assert.equal(final(1,6,'煤矿栈顶'),'II 级')
})

test('伯明翰教学 · 地块、网络和双铁路煤源按实际地图校验',()=>{
  let s=start()
  s.players[0].hand=['coal']
  s.links[edge('birmingham','dudley')]=0
  s.links[edge('dudley','kidderminster')]=1
  assert.deepEqual(legal(s).filter(p=>p.kind==='build').map(p=>p.slot),['dudley:0'])
  assert.equal(correct(2,1),'达德利')
  s=start()
  assert.deepEqual(legal(s).filter(p=>p.type==='coal'&&p.slot.startsWith('cannock')).map(p=>p.slot),['cannock:1'])
  assert.equal(edges[edge('kidderminster','worcester')].c,'south')
  Object.assign(s,{era:'rail',remaining:2})
  s.players[0].money=20
  place(s,'birmingham:0','cotton',0,2,0)
  place(s,'north:0','beer',0,2,1)
  const a=edge('birmingham','oxford'),b=edge('birmingham','coventry')
  assert.ok(!legal(s).some(p=>p.edges?.[0]===b))
  assert.equal(correct(6,2),'去牛津')
  s=act(s,'network',p=>p.edges.join()===a+','+b)
  assert.equal(final(6,3,'总支出'),'£'+s.players[0].spent)
  assert.equal(final(6,3,'市场煤'),s.market.coal+' 块')
})

test('伯明翰教学 · 近矿耗尽换远矿、煤铁填市和收入等级',()=>{
  let s=start()
  Object.assign(s,{era:'rail',remaining:2})
  Object.assign(s.players[0],{money:15,hand:['birmingham']})
  s.players[0].stock.goods=level('goods',3)
  s.links[edge('birmingham','dudley')]=1
  s.links[edge('birmingham','walsall')]=1
  s.links[edge('tamworth','walsall')]=1
  place(s,'dudley:0','coal',1,2,1)
  place(s,'tamworth:0','coal',1,2,2)
  const plan=legal(s).find(p=>p.type==='goods')
  assert.deepEqual(plan.sources.map(p=>p.from),['dudley:0','tamworth:0'])
  s=act(s,'build',p=>p.type==='goods')
  assert.equal(final(3,2,'现金'),'£'+s.players[0].money)
  s=start()
  s.links[edge('birmingham','dudley')]=1
  s.links[edge('birmingham','oxford')]=1
  s.market.coal=11
  s=act(s,'build',p=>p.slot==='dudley:0')
  assert.equal(final(3,4,'现金'),'£'+s.players[0].money)
  assert.equal(final(3,4,'本轮支出'),'£'+s.players[0].spent)
  s=start()
  s.players[0].money=7
  place(s,'dudley:0','coal',1,1,1)
  s=act(s,'build',p=>p.slot==='dudley:1')
  assert.equal(final(3,5,'现金'),'£'+s.players[0].money)
  assert.equal(final(3,5,'厂内'),s.buildings['dudley:1'].qty+' 铁')
  s=start()
  Object.assign(s.players[0],{money:2,pos:33})
  s=act(s,'loan')
  assert.equal(final(4,2,'收入轨'),'第 '+s.players[0].pos+' 格')
  assert.equal(final(4,2,'轮收入'),'£'+income(s.players[0].pos))
})

test('伯明翰教学 · 啤酒来源和奖励、线路计分、教学局额外计分',()=>{
  let s=start()
  place(s,'birmingham:1','goods',0,1,0)
  place(s,'north:0','beer',0,1,1)
  place(s,'burton:1','beer',1,1,1)
  s.links[edge('birmingham','worcester')]=1
  s.links[edge('worcester','gloucester')]=1
  s.merchants=[{city:'gloucester',types:['goods'],beer:0}]
  assert.deepEqual(legal(s).filter(p=>p.kind==='sell').map(p=>p.sources[0].from),['north:0'])
  s=act(s,'sell')
  assert.equal(final(5,2,'收入轨'),'第 '+s.players[0].pos+' 格')
  s=start()
  s.merchants=[{city:'oxford',types:['pottery','cotton','goods'],beer:1}]
  place(s,'coventry:0','pottery',0,3,0)
  place(s,'walsall:1','beer',1,2,1)
  s.links[edge('birmingham','walsall')]=1
  s.links[edge('birmingham','coventry')]=1
  s.links[edge('birmingham','oxford')]=1
  s=act(s,'sell')
  assert.equal(final(5,3,'我方收入轨'),'第 '+s.players[0].pos+' 格')
  s=start()
  place(s,'worcester:0','cotton',1,2,0,true)
  s.links[edge('worcester','gloucester')]=0
  assert.equal(final(7,3,'你的线路'),tally(s)[0].network+' 分')
  assert.equal(final(7,3,'对手产业'),tally(s)[1].industry+' 分')
  s.intro=true
  Object.assign(s.players[1],{money:18,pos:9,vp:15})
  assert.equal(final(7,6,'总分'),tally(s)[1].total+' 分')
})
