import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../ui/learn-__ID__.js'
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

test('__TITLE__ · 引导对局使用实战规则完成四轮',()=>{
  const chapter=chapters[0]
  let s=chapter.start()
  for(const step of chapter.steps){
    if(step.submit){
      const card=Number(step.target.match(/\d+/)[0])
      assert.ok(chapter.room(s).view.legal.includes(card))
      s=chapter.play(s,{card,serial:s.serial})
    }
    if(step.advance)s=step.advance(s)
  }
  assert.equal(result(s).winner,0)
  assert.deepEqual(s.players.map(p=>p.score),[9,7])
})
