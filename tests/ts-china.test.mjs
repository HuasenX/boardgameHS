import test from 'node:test'
import assert from 'node:assert/strict'
import { blockedByChina, canPlaceChina, placeChina } from '../games/ts-china.mjs'
import { event as early } from '../games/ts-early.mjs'
import { event as mid } from '../games/ts-mid.mjs'
import { choose } from '../games/ts-ai.mjs'
import { initial, score } from '../games/ts-map.mjs'

function setup() {
  const s={civilWar:true, chinaPoints:0, china:null, chinaUp:false, flags:{},
    inf:initial(), vp:0, log:[], mil:[0,0]}
  const h={
    log:t=>s.log.push(t),
    vp:(p,n)=>s.vp+=p?n:-n,
    roll:()=>4,
    mil:(p,n)=>s.mil[p]+=n,
    ask:(p,title,opts)=>opts.map(o=>o.value),
    add:(p,id,n)=>s.inf[id][p]+=n
  }
  return {s,h}
}

test('中国内战只允许苏联投入，满三点立即获得中国牌，不参与亚洲计分',()=>{
  const {s,h}=setup()
  const asia=score(s,'as')
  assert.equal(canPlaceChina(s,1),false)
  assert.equal(canPlaceChina({...s,civilWar:false},0),false)
  s.flags[94]='as'
  assert.equal(canPlaceChina(s,0),false)
  assert.throws(()=>placeChina(s,h))
  s.flags[94]='eu'
  for(let i=1;i<=3;i++){
    assert.ok(canPlaceChina(s,0))
    placeChina(s,h)
    assert.equal(s.chinaPoints,i)
    assert.equal(s.china,i===3?0:null)
    assert.equal(s.chinaUp,i===3)
    assert.deepEqual(score(s,'as'),asia)
    assert.ok(!('china' in s.inf))
  }
  assert.throws(()=>placeChina(s,h))
  assert.equal(s.chinaPoints,3)
})

test('中国内战期间三张受限事件按执行方判断，结束后解除',()=>{
  const {s,h}=setup()
  const blocks=[[31,0],[35,1],[58,0]]
  for(const [id,p] of blocks){
    assert.ok(blockedByChina(s,p,id))
    const fn=id===58?mid:early
    assert.equal(fn(s,{id,p},h),false)
  }
  assert.equal(s.vp,0)
  assert.deepEqual(s.flags,{})
  assert.equal(blockedByChina(s,1,31),false)
  early(s,{id:31,p:1},h)
  assert.equal(s.flags[31],0)
  for(let i=0;i<3;i++) placeChina(s,h)
  for(const [id,p] of blocks) assert.equal(blockedByChina(s,p,id),false)
  mid(s,{id:58,p:0},h)
  assert.equal(s.vp,-1)
})

test('内战期间朝鲜战争掷骰减一，军事行动照常结算',()=>{
  const {s,h}=setup()
  early(s,{id:11,p:0},h)
  assert.equal(s.vp,0)
  assert.deepEqual(s.mil,[2,0])
  assert.deepEqual(s.inf.southkorea,[0,1])
  for(let i=0;i<3;i++) placeChina(s,h)
  early(s,{id:11,p:0},h)
  assert.equal(s.vp,-2)
  assert.deepEqual(s.inf.southkorea,[1,0])
})

test('内战期间尼克松与乌苏里江视同美国持牌，不能提前转移中国牌',()=>{
  const {s,h}=setup()
  mid(s,{p:1,id:71},h)
  assert.equal(s.vp,2)
  const e={p:1,id:76}
  assert.ok(mid(s,e,h).includes('taiwan'))
  for(const id of ['india','india','burma','burma'])mid(s,e,h,id)
  assert.equal(s.inf.india[1],2)
  assert.equal(s.inf.burma[1],2)
  assert.equal(s.china,null)
  assert.equal(s.chinaUp,false)
})

test('AI 将中国内战作为独立行动目标，无须国家数据或私密牌库',()=>{
  const {s}=setup()
  const v={...s,hand:[],turn:1,ar:1,phase:'action',mode:'influence',defcon:5,
    options:[{value:'stop'},{value:'china',country:'china'}]}
  assert.equal(choose(v,0),1)
  delete v.options[1].country
  assert.equal(choose(v,0),1)
  assert.equal(choose(v,1),0)
})
