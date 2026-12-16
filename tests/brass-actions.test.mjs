import {test} from 'node:test'
import assert from 'node:assert/strict'
import {options,apply} from '../games/brass-actions.mjs'
import {edges,tiles,types,maxIncome} from '../games/brass-data.mjs'

const player=()=>({stock:Object.fromEntries(types.map(t=>[t,0])),hand:['wildCity','wildIndustry'],
  money:50,pos:10,vp:0,spent:0})
const state=(era='canal')=>({phase:'act',turn:0,era,players:[player(),player()],
  market:{coal:13,iron:8},buildings:{},links:{},merchants:[],logs:[]})
const index=(type,level)=>tiles[type].findIndex(t=>t.level===level)
function stock(s,t,n){s.players[0].stock[t]=index(t,n)}
function put(s,slot,type,owner=0,qty=0,level=1,flipped=false){
  return s.buildings[slot]={type,index:index(type,level),qty,owner,flipped}
}
function link(a,b){
  const i=edges.findIndex(e=>(e.a===a&&e.b===b)||(e.a===b&&e.b===a))
  assert.ok(i>=0,a+' '+b)
  return i
}
function connect(s,owner,...cities){
  for(let i=1;i<cities.length;i++)s.links[link(cities[i-1],cities[i])]=owner
}
const builds=(s,slot,type)=>options(s,0).filter(a=>a.kind==='build'&&a.slot===slot&&a.type===type)
const rails=(s,...ids)=>options(s,0).filter(a=>a.kind==='network'&&a.edges.join()===ids.join())
const sale=(s,slot)=>options(s,0).filter(a=>a.kind==='sell'&&a.slot===slot)
const payments=a=>a.sources.map(x=>x.from)
const merchant=(city,types=['cotton','pottery','goods'])=>({city,beer:1,types})

test('建造 · 工业牌起手、双产业牌、专用地优先、运河限一厂、网络不沿对手线路延伸',()=>{
  const s=state()
  s.players[0].hand=['cotton+goods','beer','beer','wildCity','wildIndustry','birmingham','birmingham']
  assert.deepEqual(builds(s,'north:0','beer')[0].cards,['beer','wildIndustry'])
  assert.deepEqual(builds(s,'birmingham:0','cotton')[0].cards,['cotton+goods','wildCity','wildIndustry','birmingham'])
  connect(s,1,'oxford','birmingham')
  assert.equal(builds(s,'birmingham:0','goods').length,0)
  assert.equal(builds(s,'birmingham:1','goods').length,1)
  assert.equal(builds(s,'birmingham:3','goods').length,1)
  put(s,'birmingham:3','goods',1)
  put(s,'birmingham:1','goods',1)
  assert.equal(builds(s,'birmingham:0','goods').length,1)
  put(s,'kidderminster:1','cotton')
  connect(s,1,'kidderminster','worcester')
  assert.equal(builds(s,'kidderminster:0','cotton').length,0)
  assert.deepEqual(builds(s,'worcester:0','cotton')[0].cards,['wildCity'])
  assert.equal(builds(s,'south:0','beer').length,0)
  s.links[link('kidderminster','worcester')]=0
  assert.deepEqual(builds(s,'south:0','beer')[0].cards,['beer','wildIndustry'])
  assert.deepEqual(builds(s,'worcester:1','cotton')[0].cards,['cotton+goods','wildCity','wildIndustry'])
})

test('建造 · 最低等级和时代约束，铁路允许陶瓷 I，啤酒产量取决于建造时的时代',()=>{
  const s=state()
  stock(s,'beer',4)
  assert.equal(builds(s,'north:0','beer').length,0)
  stock(s,'beer',1)
  const rail=structuredClone(s)
  apply(s,0,builds(s,'north:0','beer')[0])
  assert.equal(s.buildings['north:0'].qty,1)
  rail.era='rail'
  assert.equal(builds(rail,'north:0','beer').length,0)
  assert.equal(builds(rail,'worcester:0','cotton').length,0)
  assert.equal(builds(rail,'coventry:0','pottery').length,1)
  stock(rail,'beer',4)
  apply(rail,0,builds(rail,'north:0','beer')[0])
  assert.equal(rail.buildings['north:0'].qty,2)
})

test('覆盖 · 同类且更高级，自家余量作废，覆盖他人煤铁须全图与市场均耗尽',()=>{
  const s=state()
  put(s,'dudley:0','coal',0,1)
  assert.equal(builds(s,'dudley:0','coal').length,0)
  stock(s,'coal',2)
  apply(s,0,builds(s,'dudley:0','coal')[0])
  assert.equal(s.players[0].pos,10)
  assert.equal(s.buildings['dudley:0'].qty,3)
  assert.equal(builds(s,'dudley:0','coal').length,0)
  put(s,'cannock:0','coal',1,0,1,true)
  assert.equal(builds(s,'cannock:0','coal').length,0)
  s.market.coal=0
  assert.equal(builds(s,'cannock:0','coal').length,0)
  delete s.buildings['dudley:0']
  assert.equal(builds(s,'cannock:0','goods').length,0)
  assert.equal(builds(s,'cannock:0','coal').length,1)
  put(s,'dudley:0','coal',1,0,1,true)
  assert.deepEqual(builds(s,'dudley:0','coal')[0].cards,['wildCity'])
  put(s,'cannock:1','coal',0,0,1,true)
  assert.equal(builds(s,'cannock:0','coal').length,0)
  s.era='rail'
  assert.equal(builds(s,'cannock:0','coal').length,1)
  put(s,'coventry:0','pottery',1)
  stock(s,'pottery',2)
  connect(s,0,'coventry','birmingham','oxford')
  assert.equal(builds(s,'coventry:0','pottery').length,0)
})

test('煤 · 按线路数就近消耗，等距可选，下一块重新判断，市场只能最后使用',()=>{
  const s=state()
  stock(s,'goods',3)
  connect(s,1,'dudley','birmingham','coventry')
  connect(s,1,'birmingham','oxford','redditch')
  put(s,'dudley:0','coal',1,1)
  put(s,'coventry:1','coal',1,2)
  put(s,'redditch:0','coal',1,2)
  const plans=()=>builds(s,'birmingham:1','goods')
  assert.deepEqual(plans().map(payments),[['coventry:1','coventry:1'],['coventry:1','dudley:0']])
  delete s.buildings['coventry:1']
  assert.deepEqual(plans().map(payments),[['dudley:0','redditch:0']])
  delete s.buildings['redditch:0']
  assert.deepEqual(plans().map(payments),[['dudley:0','market']])
  assert.equal(plans()[0].cost,13)
  apply(s,0,plans()[0])
  assert.equal(s.players[1].pos,14)
  assert.ok(s.buildings['dudley:0'].flipped)
  assert.equal(s.market.coal,12)
  assert.equal(s.players[0].spent,13)
})

test('矿产入市 · 先足额支付，按最高空位变现，不扣减支出，最后一个资源卖出翻面',()=>{
  const s=state()
  s.market.iron=0
  assert.equal(builds(s,'birmingham:2','iron').length,0)
  connect(s,1,'birmingham','oxford')
  s.players[0].money=5
  assert.equal(builds(s,'birmingham:2','iron').length,0)
  s.players[0].money=6
  apply(s,0,builds(s,'birmingham:2','iron')[0])
  assert.equal(s.players[0].spent,6)
  assert.equal(s.players[0].money,18)
  assert.equal(s.market.iron,4)
  assert.equal(s.market.coal,12)
  assert.ok(s.buildings['birmingham:2'].flipped)
  assert.equal(s.players[0].pos,13)
  s.market.coal=0
  apply(s,0,builds(s,'dudley:0','coal')[0])
  assert.equal(s.market.coal,0)
  assert.equal(s.buildings['dudley:0'].qty,2)
  apply(s,0,rails(s,link('dudley','birmingham'))[0])
  assert.equal(s.market.coal,0)
  apply(s,0,builds(s,'dudley:0','coal')[0])
  assert.equal(s.market.coal,3)
  assert.equal(s.players[0].money,23)
  assert.ok(s.buildings['dudley:0'].flipped)
})

test('研发 · 陶瓷禁研发符号，同类连续两块，任意铁厂优先，市场清空后保底 £6',()=>{
  const s=state()
  const plans=(...ts)=>options(s,0).filter(a=>a.kind==='develop'&&a.types.join()===ts.join())
  assert.equal(plans('pottery').length,0)
  stock(s,'pottery',2)
  assert.equal(plans('pottery').length,1)
  assert.equal(plans('pottery','pottery').length,0)
  put(s,'derby:2','iron',1,1)
  put(s,'dudley:1','iron',0,1)
  s.market.iron=0
  assert.equal(plans('coal').length,2)
  assert.deepEqual(plans('coal','coal').map(payments),[['derby:2','dudley:1']])
  s.players[1].pos=maxIncome-1
  apply(s,0,plans('coal','coal')[0])
  assert.equal(s.players[0].stock.coal,2)
  assert.equal(s.players[0].pos,13)
  assert.equal(s.players[1].pos,maxIncome)
  assert.equal(plans('coal','beer')[0].cost,12)
  s.market.iron=1
  assert.equal(plans('coal','beer')[0].cost,11)
  s.players[0].money=10
  assert.equal(plans('coal','beer').length,0)
})

test('铁路 · 先付第一段煤，再判第二段，酒须连第二段或自有，禁用商人酒',()=>{
  const s=state('rail')
  const a=link('birmingham','coventry'),b=link('birmingham','oxford')
  put(s,'birmingham:0','cotton',0,0,2)
  s.merchants.push(merchant('oxford'))
  assert.equal(rails(s,a).length,0)
  assert.equal(rails(s,b)[0].cost,6)
  assert.equal(rails(s,b,a).length,0)
  put(s,'north:0','beer',1,2,2)
  assert.equal(rails(s,b,a).length,0)
  s.buildings['north:0'].owner=0
  assert.equal(rails(s,a,b).length,0)
  assert.equal(rails(s,b,a)[0].cost,18)
  put(s,'coventry:1','coal',1,1,2)
  assert.equal(rails(s,a,b)[0].cost,16)
  assert.deepEqual(payments(rails(s,a,b)[0]),['coventry:1','market','north:0'])
  apply(s,0,rails(s,a,b)[0])
  assert.equal(s.players[0].spent,16)
  assert.equal(s.buildings['north:0'].qty,1)
  assert.equal(s.market.coal,12)
  assert.equal(s.players[1].pos,17)
  assert.deepEqual(s.links,{[a]:0,[b]:0})
})

test('铁路 · 对手酿酒厂只连第一段不够；每人仅有 14 块线路',()=>{
  const s=state('rail')
  put(s,'dudley:0','coal',0,3,2)
  put(s,'coventry:1','coal',0,3,2)
  put(s,'burton:1','beer',1,1,2)
  connect(s,1,'burton','tamworth','birmingham')
  const a=link('dudley','birmingham'),b=link('coventry','nuneaton')
  assert.equal(rails(s,a,b).length,0)
  assert.equal(rails(s,b,a).length,1)
  for(const [i,e] of edges.entries()){
    if(i===a||i===b||!e.rail||s.links[i]!=null)continue
    if(Object.values(s.links).filter(v=>v===0).length===13)break
    s.links[i]=0
  }
  assert.equal(rails(s,b,a).length,0)
  assert.ok(rails(s,a).length)
  s.links[b]=0
  assert.equal(options(s,0).filter(a=>a.kind==='network').length,0)
})

test('销售 · 商人须匹配，啤酒按要求消费，可混用本方、连通他方与当前商人',()=>{
  const s=state()
  s.merchants.push(merchant('oxford',['cotton']),merchant('oxford'))
  put(s,'birmingham:1','goods',0,0,5)
  put(s,'north:0','beer',0,1)
  put(s,'south:0','beer',1,1)
  assert.equal(sale(s,'birmingham:1').length,0)
  connect(s,1,'birmingham','oxford')
  assert.equal(sale(s,'birmingham:1').length,1)
  connect(s,1,'birmingham','worcester','kidderminster')
  const sales=sale(s,'birmingham:1')
  assert.ok(sales.every(a=>a.merchant===1))
  assert.deepEqual(sales.map(payments),[['north:0','south:0'],['north:0','merchant'],['south:0','merchant']])
  apply(s,0,sales[2])
  assert.equal(s.merchants[0].beer,1)
  assert.equal(s.merchants[1].beer,0)
  assert.equal(s.players[0].pos,14)
  assert.equal(s.players[1].pos,14)
  assert.ok(s.buildings['birmingham:1'].flipped)
  assert.equal(sale(s,'birmingham:1').length,0)
  put(s,'worcester:1','cotton')
  s.phase='sell'
  s.players[0].hand=[]
  assert.ok(options(s,0).every(a=>a.kind==='sell'))
  assert.equal(sale(s,'worcester:1').length,3)
})

test('销售 · 格洛斯特可免费研发但遵循陶瓷限制；无需酒的产业不能拿商人奖励',()=>{
  const s=state()
  s.merchants.push(merchant('gloucester'))
  put(s,'worcester:0','cotton')
  put(s,'redditch:0','goods',0,0,3)
  connect(s,1,'worcester','gloucester','redditch')
  assert.equal(sale(s,'redditch:0').length,1)
  apply(s,0,sale(s,'redditch:0')[0])
  assert.equal(s.merchants[0].beer,1)
  const plans=sale(s,'worcester:0')
  assert.equal(plans.length,6)
  assert.ok(plans.some(a=>a.bonusType===null))
  assert.ok(!plans.some(a=>a.bonusType==='pottery'))
  apply(s,0,plans.find(a=>a.bonusType==='iron'))
  assert.equal(s.players[0].stock.iron,1)
  assert.equal(s.market.iron,8)
  assert.equal(s.merchants[0].beer,0)
})

test('销售 · 各商人奖励与收入加成独立计算',()=>{
  for(const [port,slot,money,vp] of [
    ['warrington','stoke:0',55,0],['nottingham','derby:0',50,3],['shrewsbury','coalbrookdale:0',50,4]
  ]){
    const s=state()
    const id=slot.split(':')[0]
    connect(s,1,id,port)
    const actual=port==='shrewsbury'?'wolverhampton:0':slot
    if(port==='shrewsbury')connect(s,1,'wolverhampton','coalbrookdale')
    const type=port==='shrewsbury'?'goods':'cotton'
    put(s,actual,type)
    s.merchants.push(merchant(port))
    apply(s,0,sale(s,actual)[0])
    assert.equal(s.players[0].money,money)
    assert.equal(s.players[0].vp,vp)
    assert.equal(s.players[0].pos,15)
  }
})

test('枚举不改局面、不读取他人私牌、无重复；错误阶段或座位无行动',()=>{
  const s=state('rail')
  put(s,'north:0','beer',0,2,2)
  put(s,'cannock:1','coal',1,2,2)
  connect(s,0,'north','cannock')
  const before=structuredClone(s),plans=options(s,0)
  assert.deepEqual(before,s)
  assert.equal(plans.length,new Set(plans.map(a=>JSON.stringify(a))).size)
  assert.deepEqual(options(s,1),[])
  s.players[1].hand=8
  assert.deepEqual(options(s,0),plans)
  s.phase='liquidate'
  assert.deepEqual(options(s,0),[])
})
