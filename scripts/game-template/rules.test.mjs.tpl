import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lessons,scene} from '../ui/learn-__ID__.js'
import {create,view,play,bot,result,logs} from '../games/__ID__.mjs'

test('__TITLE__ · 隐藏手牌、拒绝越权和重复行动',()=>{
  const state=create()
  const mine=view(state,0)
  assert.equal(mine.hand.length,4)
  assert.equal(new Set(mine.hand).size,4)
  assert.ok(mine.players.every(p=>!('hand' in p)))
  assert.deepEqual(view(state,1).legal,[])
  assert.equal(bot(state,1),null)
  const action=bot(state,0)
  assert.throws(()=>play(state,1,action))
  assert.throws(()=>play(state,0,{...action,card:8}))
  const next=play(state,0,action)
  assert.throws(()=>play(next,next.turn,action))
  assert.equal(state.serial,0)
  assert.equal(next.players[0].hand.length,3)
})

test('__TITLE__ · 每轮平分时均领奖，最终并列',()=>{
  let state=create()
  for(const p of state.players)p.hand=[1,2,3,4]
  for(let i=0;i<8;i++)state=play(state,state.turn,{serial:i,card:state.round})
  assert.deepEqual(result(state).winners,[0,1])
  assert.deepEqual(state.players.map(p=>p.score),[10,10])
})

for(const n of [2,3,4]){
  test('__TITLE__ · '+n+' 人逐步存档续玩至终局',()=>{
    let s=create({playerCount:n}),last=0
    for(let i=0;i<n*4;i++){
      const seat=s.turn
      const next=play(s,seat,bot(s,seat))
      s=JSON.parse(JSON.stringify(next))
      const receipt=view(s,seat).receipts.at(-1)
      assert.equal(receipt.actor,seat)
      assert.equal(receipt.number,i+1)
      assert.equal(receipt.from,last)
      assert.ok(receipt.until>last)
      last=receipt.until
      assert.equal(last,logs(s).length)
    }
    assert.ok(result(s).winners.length)
    assert.equal(s.turn,null)
    assert.deepEqual(view(s,0).legal,[])
    assert.equal(bot(s,0),null)
    assert.throws(()=>play(s,0,{serial:s.serial,card:1}))
  })
}

test('__TITLE__ · 教学中四轮牌序、选项和结算与规则一致',()=>{
  let state=create()
  state.players[0].hand=[1,3,5,6]
  state.players[1].hand=[2,3,4,6]
  const scores=()=>state.players.map(p=>String(p.score))
  for(const step of lessons[0].steps){
    assert.ok(step.prompt&&step.hint&&step.explain)
    assert.ok(step.choices.length>=2&&step.choices.length<=4)
    assert.ok(Number.isInteger(step.answer)&&step.choices[step.answer])
    assert.match(scene(step,false),new RegExp('data-pick="'+step.answer+'"'))
    assert.doesNotMatch(scene(step,true),/data-pick=/)
    assert.equal(step.round,state.round)
    assert.deepEqual(step.before.map(pair=>pair[1]),scores())
    assert.deepEqual([...step.hand].sort(),state.players[0].hand)
    const cards=[step.hand[step.tally?0:step.answer],step.opponent]
    for(let i=0;i<2;i++)state=play(state,state.turn,{serial:state.serial,card:cards[state.turn]})
    assert.deepEqual(step.after.map(pair=>pair[1]),scores())
  }
  assert.equal(result(state).winner,0)
  assert.equal(lessons[0].steps.at(-1).choices[lessons[0].steps.at(-1).answer],'我获胜')
})
