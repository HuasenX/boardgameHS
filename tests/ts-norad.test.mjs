import test from 'node:test'
import assert from 'node:assert/strict'
import {create,play,view} from '../games/twilight.mjs'

const move=(s,p,value,count=1)=>play(s,p,{serial:s.serial,value,count})
function start(red,blue,{canada=true,headline=8}={}){
  let s=create()
  const held=new Set([headline,106,...red,...blue])
  s.deck=[...s.deck,...s.hands.flat()].filter(id=>!held.has(id))
  s.hands=[[headline,...red],[106,...blue]]
  s=move(s,0,'poland',6)
  if(canada)s=move(s,1,'canada',2)
  s=move(s,1,'westgermany',canada?5:7)
  s=move(s,0,headline)
  return move(s,1,106)
}

test('北美防空司令部移出后，双方的行动轮都能再次触发，每轮可选一国或放弃',()=>{
  let s=start([46,50,9],[34,4,18])
  assert.ok(view(s,1).removed.includes(106))
  assert.equal(view(s,1).flags[106],true)
  s=move(move(s,0,'event:46'),0,2)
  assert.match(view(s,1).prompt,/北美防空司令部/)
  assert.throws(()=>move(s,1,'poland'))
  const uk=s.inf.uk[1]
  s=move(s,1,'uk')
  assert.equal(s.inf.uk[1],uk+1)
  s=move(s,1,'event:34')
  s=move(s,0,'event:50')
  assert.equal(s.defcon,3)
  s=move(s,1,'event:4')
  assert.equal(s.defcon,2)
  assert.match(view(s,1).prompt,/北美防空司令部/)
  const before=s.inf
  s=move(s,1,'stop')
  assert.deepEqual(s.inf,before)
  assert.equal(s.wait.seat,0)
})

test('头条阶段变为 2、行动轮内维持在 2 或美国未控制加拿大时均不触发',()=>{
  let s=start([46],[18],{headline:40})
  assert.equal(s.defcon,2)
  assert.equal(s.wait.seat,0)
  s=move(move(s,0,'event:46'),0,2)
  assert.ok(view(s,1).options.some(o=>o.value==='event:18'))
  s=start([40],[18],{canada:false})
  s=move(s,0,'event:40')
  assert.equal(s.defcon,2)
  assert.ok(view(s,1).options.some(o=>o.value==='event:18'))
})

test('北美防空司令部跨回合和重连后仍生效',()=>{
  const red=[7,10,11,12,13,6],blue=[18,19,20,21,22,23]
  let s=start([...red.slice(0,5),9,40],[...blue,27])
  for(let i=0;i<6;i++){
    s=move(move(s,0,'ops:'+red[i]),0,'stop')
    s=move(move(s,1,'ops:'+blue[i]),1,'stop')
  }
  assert.equal(s.turn,2)
  s=JSON.parse(JSON.stringify(s))
  s=move(move(s,0,9),1,27)
  s=move(s,0,'event:40')
  assert.match(view(s,1).prompt,/北美防空司令部/)
})

test('泥潭取消北美防空司令部，此后再次变为 2 也不再提供加点',()=>{
  let s=start([40,42,46,9],[34,20,23])
  s=move(s,0,'event:40')
  s=move(s,1,'uk')
  s=move(s,1,'event:34')
  s=move(s,0,'event:42')
  assert.ok(s.removed.includes(106))
  assert.equal(s.flags[106],undefined)
  assert.equal(s.flags[42],true)
  s=move(s,1,'trap:20')
  s=move(move(s,0,'event:46'),0,2)
  assert.equal(s.defcon,2)
  assert.equal(s.queue[0].type,'action')
  assert.equal(s.wait.seat,1)
})
