import {test} from 'node:test'
import assert from 'node:assert/strict'
import {types,names,cities,edges,tiles,deck,merchants,income,maxIncome} from '../games/brass-data.mjs'

const count=(list,item)=>list.filter(x=>x===item).length

test('伯明翰 · 20 座城镇、2 座农场、5 个港口及 49 个工业地块',()=>{
  const places=Object.values(cities)
  assert.equal(places.length,27)
  assert.equal(places.filter(c=>c.farm).length,2)
  assert.equal(places.filter(c=>c.merchant).length,5)
  const slots=places.flatMap(c=>c.slots)
  assert.equal(slots.length,49)
  for(const slot of slots){
    assert.ok([1,2].includes(slot.length))
    assert.ok(slot.every(t=>Object.hasOwn(names,t)))
    assert.equal(new Set(slot).size,slot.length)
  }
  assert.deepEqual(cities.birmingham.slots,[['cotton','goods'],['goods'],['iron'],['goods']])
  assert.deepEqual(cities.coalbrookdale.slots,[['iron','beer'],['iron'],['coal']])
  assert.deepEqual(cities.north.slots,[['beer']])
  assert.deepEqual(cities.south.slots,[['beer']])
})

test('伯明翰 · 39 条独立线路，两处农场和双时代路线限制',()=>{
  assert.equal(edges.length,39)
  const pairs=new Set()
  for(const {a,b,c,canal,rail} of edges){
    assert.ok(cities[a]&&cities[b]&&a!==b)
    assert.ok(canal||rail)
    if(c)assert.deepEqual([a,b,c],['kidderminster','worcester','south'])
    pairs.add([a,b].sort().join('-'))
  }
  assert.equal(pairs.size,39)
  assert.equal(edges.filter(e=>e.c).length,1)
  assert.ok(edges.some(e=>e.a==='cannock'&&e.b==='north'&&e.canal&&e.rail))
  assert.deepEqual(edges.filter(e=>!e.rail).map(e=>[e.a,e.b]),[['burton','walsall']])
  assert.equal(edges.filter(e=>!e.canal).length,8)
  assert.ok(edges.filter(e=>[e.a,e.b].includes('uttoxeter')).every(e=>!e.canal))
})

test('伯明翰 · 45 枚产业板块，时代、开发限制及零售版制造厂 IV',()=>{
  const all=Object.values(tiles).flat()
  assert.equal(all.length,45)
  assert.deepEqual(types.map(t=>tiles[t].length),[11,7,4,7,11,5])
  for(const type of types){
    const levels=tiles[type].map(t=>t.level)
    assert.deepEqual(levels,[...levels].sort())
    for(const tile of tiles[type]){
      for(const k of ['coal','iron','beer','output','income','links','cost','vp']){
        assert.ok(Number.isInteger(tile[k])&&tile[k]>=0)
      }
      assert.equal(tile.rail,type==='pottery'||tile.level>1)
      assert.equal(tile.canal,!(type==='pottery'&&tile.level===5||type==='beer'&&tile.level===4))
      assert.equal(tile.develop,!(type==='pottery'&&[1,3].includes(tile.level)))
    }
  }
  assert.deepEqual(tiles.goods.find(t=>t.level===4),{level:4,cost:8,coal:0,iron:1,beer:1,
    output:0,links:1,income:6,vp:3,canal:true,rail:true,develop:true})
  assert.ok(tiles.beer.every(t=>t.links===2))
  assert.deepEqual(tiles.goods.filter(t=>t.beer===0).map(t=>t.level),[3,7])
  assert.deepEqual(tiles.iron.map(t=>t.output),[4,4,5,6])
  assert.deepEqual(tiles.coal.map(t=>t.output),[2,3,3,4,4,5,5])
})

test('伯明翰 · 收入轨的格数、级别和边界',()=>{
  assert.equal(maxIncome,99)
  assert.deepEqual([0,9,10,11,12,13,30,31,33,34,60,61,64,65,96,97,99,100]
    .map(income),[-10,-1,0,1,1,2,10,11,11,12,20,21,21,22,29,30,30,30])
  const levels=Array.from({length:100},(_,i)=>income(i))
  for(let i=-10;i<=30;i++)assert.equal(count(levels,i),i<=0?1:i<=10?2:i<=20||i===30?3:4)
})

test('伯明翰 · 普通牌组按人数筛选，万能牌和农场不入牌堆',()=>{
  for(const [n,size,rounds,locations,combined] of [[2,40,10,27,0],[3,54,9,35,6],[4,64,8,41,8]]){
    const cards=deck(n)
    assert.equal(cards.length,size)
    assert.equal(size/(2*n),rounds)
    assert.equal(cards.filter(id=>cities[id]).length,locations)
    assert.equal(count(cards,'cotton+goods'),combined)
    assert.equal(count(cards,'uttoxeter'),n-2)
    assert.equal(count(cards,'derby'),n===4?3:0)
    assert.equal(count(cards,'beer'),5)
    for(const id of cards){
      if(cities[id])assert.ok(!cities[id].farm&&!cities[id].merchant)
      else assert.ok(id.split('+').every(t=>types.includes(t)))
    }
    cards.pop()
    assert.equal(deck(n).length,size)
  }
})

test('伯明翰 · 按规则书第 4–5 页人数标记放置商人，仅有需求的商人有酒',()=>{
  for(const n of [2,3,4]){
    const slots=merchants(n)
    assert.equal(slots.length,2*n+1)
    const families=slots.map(m=>m.types.join('+'))
    assert.equal(count(families,''),n===2?2:3)
    assert.equal(count(families,'cotton+goods+pottery'),1)
    assert.equal(count(families,'pottery'),n===2?0:1)
    assert.equal(count(families,'goods'),n===4?2:1)
    assert.equal(count(families,'cotton'),n===4?2:1)
    const hubs=slots.map(m=>m.city)
    assert.equal(count(hubs,'warrington'),n>=3?2:0)
    assert.equal(count(hubs,'nottingham'),n===4?2:0)
    for(const m of slots){
      assert.ok(cities[m.city].merchant)
      assert.equal(m.beer,m.types.length?1:0)
    }
  }
  assert.deepEqual(['warrington','nottingham','shrewsbury','oxford','gloucester']
    .map(id=>cities[id].bonus),['cash','vp3','vp4','income','develop'])
})
