import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lessons,scene} from '../ui/learn-twilight.js'
import {create,view,play} from '../games/twilight.mjs'
import {cards} from '../games/ts-cards.mjs'
import {countries as C,initial,breakdown,control} from '../games/ts-map.mjs'

const lesson=(part,n)=>lessons[part-1].steps[n-1]
const answer=s=>s.choices[s.answer]
const moves=(s,p,...values)=>values.reduce((state,value)=>play(state,p,{value,serial:state.serial}),s)
const all=lessons.flatMap(l=>l.steps)
function setup(){
  return moves(moves(create(),0,'poland','poland','poland','finland','finland','finland'),1,
    'westgermany','westgermany','westgermany','westgermany','italy','italy','greece')
}
function actions(redHand,blueHand,red=8,blue=18){
  const s=setup()
  s.hands=[[red,...redHand],[blue,...blueHand]]
  return moves(moves(s,0,red),1,blue)
}
function checkMap(s,step,done){
  for(const [id,a,b,c=a,d=b] of step.diagram.rows)
    assert.deepEqual(s.inf[id],done?[c,d]:[a,b],step.prompt+' · '+id)
}
test('冷战教学 · 所有图示与直接点选的目标均对应题面，结算可见且不会泄露外部资源',()=>{
  assert.ok(lessons.length>=9&&all.length>=40)
  for(const step of all){
    const diagram=step.diagram
    if(diagram.kind==='map')for(const [id] of diagram.rows)assert.ok(C[id])
    if(diagram.kind==='cards')for(const [id] of diagram.rows)assert.ok(cards[id])
    const before=scene(step,false),after=scene(step,true)
    assert.notEqual(before,after,step.prompt)
    assert.doesNotMatch(before+after,/undefined|NaN|<script|(?:src|href)=|\son\w+=/)
    assert.doesNotMatch(after,/data-pick=/)
    const picks=[...before.matchAll(/data-pick="(\d+)" aria-label="(.*?)"/g)]
    for(const [,number,name] of picks)assert.equal(step.choices[number],name)
    if(picks.length)assert.deepEqual(picks.map(m=>m[2]).sort(),[...step.choices].sort(),step.prompt)
  }
})
test('冷战教学 · 开局四步可在标准引擎执行，事件及影响力范围与图示一致',()=>{
  let s=create()
  for(const [n,p,count] of [[1,0,3],[2,0,3],[3,1,4],[4,1,1]]){
    const l=lesson(1,n)
    if(n===4)s=moves(s,1,'italy','italy')
    checkMap(s,l,false)
    const id=l.diagram.rows.find(([key])=>C[key].name===answer(l))[0]
    s=moves(s,p,...Array(count).fill(id))
    checkMap(s,l,true)
    if(n<4)assert.equal(control(s,id),p)
  }
  assert.equal(s.phase,'headline')
  s.hands=[[8,32,7],[18,5]]
  assert.deepEqual(view(s,0).options.map(o=>o.value),[8,7])
  s=moves(moves(s,0,8),1,18)
  assert.equal(s.active,0)
  assert.deepEqual(s.inf.cuba,[3,0])
  s=moves(s,0,'ops:7','influence')
  for(const n of [1,2]){
    const l=lesson(3,n)
    checkMap(s,l,false)
    assert.ok(!view(s,0).options.some(o=>o.value==='dominicanrepublic'))
    s=moves(s,0,'haiti')
    checkMap(s,l,true)
  }
  s=moves(s,0,'stop')
  s.inf.france=[3,0]
  checkMap(s,lesson(3,3),false)
  s=moves(s,1,'ops:5','influence','france','france')
  checkMap(s,lesson(3,3),true)
  assert.equal(control(s,'france'),null)
})
test('冷战教学 · 固定骰子复现伊朗政变、两次调整阵营、第二次发射',t=>{
  const next=[4,6,2,1,5,3,2]
  const coup=actions([7],[5]),alignment=actions([11],[5]),space=actions([33,7],[8,11,10],12,27)
  t.mock.method(crypto,'getRandomValues',a=>{a[0]=next.shift()-1;return a})
  checkMap(coup,lesson(5,2),false)
  const result=moves(coup,0,'ops:7','coup','iran')
  checkMap(result,lesson(5,2),true)
  assert.equal(result.mil[0],3)
  assert.equal(result.defcon,4)
  alignment.inf.mexico=[1,2]
  alignment.inf.guatemala=[0,1]
  let s=moves(alignment,0,'ops:11','realign')
  for(const n of [2,3]){
    checkMap(s,lesson(6,n),false)
    s=moves(s,0,'mexico')
    checkMap(s,lesson(6,n),true)
  }
  assert.deepEqual(s.mil,[0,0])
  s=moves(space,0,'ops:33','stop')
  const vp=s.vp
  s=moves(s,1,'space:8')
  assert.equal(s.vp-vp,2)
  assert.equal(s.space[1],1)
  s.space=[1,2]
  s=moves(s,0,'ops:7','stop')
  s=moves(s,1,'space:11')
  assert.deepEqual(s.spaceAttempts,[0,2])
  assert.equal(s.space[1],3)
  assert.equal(next.length,0)
})
test('冷战教学 · 真实区域算法核实存在、支配、双重加分、东南亚和欧洲控制',()=>{
  const s={inf:initial()}
  for(const [id,a,b] of lesson(8,1).diagram.rows)s.inf[id]=[a,b]
  assert.equal(breakdown(s,'ca').levels[0],1)
  s.inf.guatemala=[1,0]
  const ca=breakdown(s,'ca')
  assert.deepEqual(ca.levels,[2,1])
  assert.deepEqual(ca.points,[7,2])
  assert.equal(ca.vp,-5)
  for(const [id,a,b] of lesson(8,4).diagram.rows)s.inf[id]=[a,b]
  assert.equal(breakdown(s,'sea').vp,-1)
  for(const [id,c] of Object.entries(C))if(c.region==='eu')s.inf[id]=[0,0]
  for(const id of ['poland','eastgermany','westgermany','france','italy','austria'])s.inf[id]=[C[id].stability,0]
  for(const id of ['canada','uk','sweden','norway','greece'])s.inf[id]=[0,C[id].stability]
  assert.deepEqual(breakdown(s,'eu').count,[6,5])
  assert.equal(breakdown(s,'eu').winner,0)
})
test('冷战教学 · 独立的共产党事件先行，苏方最后放置两点',()=>{
  let s=actions([22,7],[20],12,27)
  checkMap(s,lesson(4,2),false)
  s=moves(s,0,'before:22')
  s=moves(s,1,'romania')
  assert.deepEqual(s.inf.romania,[3,3])
  s=moves(s,0,'influence','romania','romania')
  checkMap(s,lesson(4,2),true)
})
test('冷战教学 · 中国牌来自内战第三点，第五点限亚洲',()=>{
  const civil=create({civilWar:true})
  assert.equal(civil.china,null)
  let s=moves(moves(civil,0,...Array(6).fill('poland')),1,...Array(7).fill('westgermany'))
  s.hands=[[8,7,9],[18,10]]
  s=moves(moves(s,0,8),1,18)
  s=moves(s,0,'ops:7','influence','china','china','china')
  assert.deepEqual([s.china,s.chinaPoints,s.chinaUp],[0,3,true])
  s=actions([7],[20])
  s=moves(s,0,'ops:6','influence',...Array(4).fill('afghanistan'))
  checkMap(s,lesson(9,3),false)
  const options=view(s,0).options.map(o=>o.value)
  assert.ok(options.includes('northkorea')&&!options.includes('poland')&&!options.includes('syria'))
  s=moves(s,0,'northkorea')
  checkMap(s,lesson(9,3),true)
  assert.deepEqual([s.china,s.chinaUp],[1,false])
})
