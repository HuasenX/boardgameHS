import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chapters,recommend} from '../ui/learn-twilight.js'
import {view,play} from '../games/twilight.mjs'
import {breakdown,control} from '../games/ts-map.mjs'

// Exercise exactly the commands that the marked controls send. Every
// position, including simulated opponent choices, must be reproducible.
function run(n){
  const c=chapters[n-1]
  let state=c.start()
  const boards=[state.board]
  for(const step of c.steps){
    const room=c.room(state)
    assert.ok(room.tutorial&&step.text)
    assert.ok(!('choices' in step)&&!('answer' in step))
    assert.deepEqual(room.view,view(state.board,state.seat))
    assert.equal(room.view.enemyHand,null)
    if(step.submit){
      const option=room.view.options.find(o=>o.value===step.command.value)
      assert.ok(step.target&&option,step.text)
      const {operation,count}=step.command
      if(operation)assert.ok(option.operations.includes(operation),step.text)
      if(count>1)assert.ok(option.allocation.max>=count)
      state=c.play(state,{...step.command,serial:room.view.serial})
    }
    if(step.advance)state=step.advance(state)
    if(boards.at(-1)!==state.board)boards.push(state.board)
  }
  assert.equal(state.dice.length,0)
  return boards
}

test('真实牌桌教学 · 部署、秘密头条和行动接续，开局无隐藏手牌泄露',()=>{
  assert.equal(chapters.length,10)
  const setup=run(1),headline=run(2),influence=run(3)
  assert.deepEqual(setup.at(-1),headline[0])
  assert.deepEqual(headline.at(-1),influence[0])
  assert.equal(control(setup[1],'poland'),0)
  assert.equal(control(setup[2],'finland'),0)
  assert.equal(control(setup[3],'westgermany'),1)
  assert.equal(control(setup.at(-1),'italy'),1)
  assert.equal(control(setup.at(-1),'greece'),null)
  assert.deepEqual(view(headline[1],1).headlines,[null,null])
  assert.deepEqual(influence[0].receipts.map(r=>r.card),[8,18])
  assert.deepEqual(influence[2].inf.haiti,[1,0])
  assert.ok(!view(influence[2],0).options.some(o=>o.value==='dominicanrepublic'))
  assert.deepEqual(influence.at(-1).inf.france,[3,2])
  assert.equal(control(influence.at(-1),'france'),null)
})

test('真实牌桌教学 · 先行事件交还行动，政变成败、核战与调整',()=>{
  const events=run(4),coups=run(5),alignment=run(6)
  assert.ok(events[1].removed.includes(9)&&events[1].flags[9])
  assert.deepEqual(events.at(-1).inf.romania,[5,3])
  assert.deepEqual(events.at(-1).receipts.at(-1).eventResult.choices.map(r=>r.country),['romania'])
  assert.deepEqual(coups[2].inf.iran,[2,0])
  assert.deepEqual(coups[4].inf.iran,[2,0])
  assert.deepEqual(coups[4].mil,[3,2])
  assert.equal(coups[4].defcon,3)
  assert.equal(coups.at(-1).defcon,1)
  assert.equal(coups.at(-1).result.winner,1)
  assert.deepEqual(alignment[2].inf.mexico,[1,1])
  assert.deepEqual(alignment[3].inf.mexico,[0,1])
  assert.deepEqual(alignment[3].mil,[0,0])
  assert.deepEqual(run(6),alignment)
})

test('真实牌桌教学 · 太空第二次尝试、支配、内战奖励和六区终局',()=>{
  const space=run(7),ca=run(8),china=run(9),end=run(10)
  assert.deepEqual(space[1].space,[2,0])
  assert.deepEqual(space.at(-1).space,[3,0])
  assert.deepEqual(space.at(-1).spaceAttempts,[2,0])
  assert.deepEqual(breakdown(ca[0],'ca').levels,[1,1])
  assert.deepEqual(breakdown(ca[2],'ca').levels,[2,1])
  assert.deepEqual(breakdown(ca[2],'ca').points,[7,2])
  assert.equal(ca.at(-1).vp,-5)
  assert.equal(china[0].china,null)
  assert.equal(china[2].china,0)
  assert.ok(view(china.at(-2),0).options.some(o=>o.country==='northkorea'))
  assert.ok(!view(china.at(-2),0).options.some(o=>o.country==='poland'))
  assert.equal(china.at(-1).china,1)
  assert.equal(china.at(-1).chinaUp,false)
  assert.equal(end[1].vp,20)
  assert.equal(end[1].result.winner,1)
  assert.equal(end.at(-1).result.winner,0)
  assert.equal(end.at(-1).vp,-1)
  assert.equal(end.at(-1).receipts.at(-1).kind,'turn')
  const regions=['东南亚','欧洲','亚洲','中东','非洲','中美洲','南美洲']
  for(const region of regions)assert.equal(end.at(-1).log.filter(l=>l.startsWith(region+'计分 ·')).length,1)
  assert.equal(recommend(view(space[1],0),0),6)
  assert.equal(recommend(view(end.at(-1),1),1),9)
})

test('预设骰点仅限第四参数，网页提交的同名字段不能改变正式对局骰点',t=>{
  const start=chapters[6].start().board
  const action={value:'space:22',serial:start.serial,roll:()=>1}
  assert.throws(()=>play(start,0,action,()=>0),/无效的预设骰点/)
  const guided=play(start,0,action,()=>4)
  t.mock.method(crypto,'getRandomValues',a=>{a[0]=5;return a})
  assert.equal(play(start,0,action).space[0],1)
  assert.equal(guided.space[0],2)
  assert.equal(start.space[0],1)
})
