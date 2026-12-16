import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {create,play,bot,view,result,logs} from './foundry/game.mjs'
import {renderTable} from './foundry/table.js'

const move=(s,value)=>play(s,s.turn,{serial:s.serial,value})

test('潮汐工坊 · 只接受 2–4 人与当前座位的合法操作',()=>{
  for(const playerCount of [1,5,2.5,'3',null])assert.throws(()=>create({playerCount}))
  const s=create({playerCount:4})
  const before=structuredClone(s)
  assert.throws(()=>view(s,4))
  assert.throws(()=>play(s,1,{serial:0,value:'both'}))
  assert.throws(()=>move(s,'toString'))
  assert.throws(()=>move(s,'fleet'))
  assert.throws(()=>play(s,0,{serial:-1,value:'both'}))
  assert.deepEqual(view(s,0).legal,['timber','clay','both'])
  assert.deepEqual(view(s,3).legal,[])
  view(s,0).crews[0].wood=999
  logs(s).push('changed')
  move(s,'both')
  assert.deepEqual(s,before)
})

test('潮汐工坊 · 需求归零、潮汐产量与轮换先手',()=>{
  let s=create()
  s=move(s,'timber')
  assert.equal(s.crews[0].wood,4)
  s=move(s,'both')
  assert.deepEqual(s.bonus,[2,2,2])
  assert.equal(s.turn,1)
  assert.equal(view(s,1).offers[1].clay,3)
  s=move(s,'pier')
  assert.equal(s.crews[1].score,6)
  assert.equal(s.bonus[0],0)
  s=move(s,'pier')
  assert.equal(s.crews[0].score,4)
  assert.deepEqual(s.bonus,[0,3,3])
  s=move(move(s,'both'),'clay')
  assert.deepEqual(s.bonus,[1,3,3])
})

test('潮汐工坊 · 2–4 人每人六手，逐手保存、恢复、结算并列胜者',()=>{
  for(const playerCount of [2,3,4])for(const auto of [true,false]){
    let s=create({playerCount})
    for(let i=0;i<6*playerCount;i++){
      s=JSON.parse(JSON.stringify(s))
      assert.equal(s.turn,(Math.floor(i/playerCount)+i)%playerCount)
      assert.equal(bot(s,(s.turn+1)%playerCount),null)
      const a=auto?bot(s,s.turn):{serial:s.serial,value:'both'}
      assert.ok(view(s,s.turn).legal.includes(a.value))
      s=play(s,s.turn,a)
      assert.equal(s.serial,i+1)
      assert.ok(s.crews.every(c=>c.wood>=0&&c.clay>=0))
    }
    assert.equal(s.turn,null)
    assert.ok(result(s).winners.length)
    const best=Math.max(...s.crews.map(c=>c.score))
    assert.deepEqual(result(s).winners,s.crews.flatMap((c,i)=>c.score===best?[i]:[]))
    if(!auto)assert.ok(s.crews.every(c=>c.score===7))
    assert.equal(logs(s).length,playerCount*7+1)
    assert.throws(()=>move(s,'both'))
    assert.equal(bot(s,0),null)
  }
})

test('潮汐工坊 · 界面按座位控制出手，结算时不接受行动',async t=>{
  const dom=new JSDOM('<main></main>')
  t.after(()=>dom.window.close())
  const root=dom.window.document.querySelector('main')
  const s=create({playerCount:3})
  const room={players:['甲','乙','丙'],logs:[],seat:0,view:view(s,0)}
  const actions=[]
  renderTable(root,room,a=>actions.push(a))
  root.querySelector('[data-foundry-action=both]').click()
  root.querySelector('[data-foundry-action=timber]').click()
  assert.deepEqual(actions,[{value:'both',serial:0}])
  renderTable(root,{...room,seat:2,view:view(s,2)},()=>{})
  assert.equal(root.querySelector('button:enabled'),null)
  renderTable(root,{...room,result:{kind:'timeout',loser:0,winners:[1,2],reason:'超时判负'}},()=>{})
  assert.ok(root.textContent.includes('超时判负'))
  assert.equal(root.querySelector('button'),null)
})
