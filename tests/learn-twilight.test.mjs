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
      if(count>1){
        const {start,max}=option.allocation
        assert.ok(max>=count)
        // The arrow changes the resulting influence, not the amount added.
        const before=c.steps.indexOf(step)
        const arrows=c.steps.slice(before-count+1,before)
        for(const [i,arrow] of arrows.entries()){
          assert.equal(arrow.target,'dialog[open] [data-more]')
          assert.ok(arrow.text.endsWith(' '+(start+i+2)+'。'),arrow.text)
          assert.ok(arrow.context)
        }
      }
      state=c.play(state,{...step.command,serial:room.view.serial})
    }
    if(step.advance)state=step.advance(state)
    if(boards.at(-1)!==state.board)boards.push(state.board)
  }
  assert.equal(state.dice.length,0)
  return boards
}

test('新手先了解胜负和牌桌，再学习概念并按规则操作',()=>{
  const [intro,...steps]=chapters[0].steps
  assert.equal(intro.kind,'intro')
  assert.ok(intro.title&&intro.goal&&intro.text.includes('苏联')&&intro.text.includes('美国'))
  for(const outcome of ['20 分','欧洲','核战','10 回合'])assert.ok(intro.win.includes(outcome))
  const tours=steps.slice(0,steps.findIndex(step=>step.kind!=='tour'))
  assert.ok(tours.length>=6&&tours.length<=10)
  assert.ok(tours.every(step=>step.title&&step.focus&&!step.target&&!step.advance))
  assert.ok(!steps.slice(tours.length).some(step=>step.kind==='tour'))
  assert.ok(tours.some(step=>step.focus==='[data-fold="hand"]'))
  for(const chapter of chapters){
    const first=chapter.steps.findIndex(step=>step.target)
    assert.ok(first>0&&chapter.steps.slice(0,first).some(step=>step.kind==='concept'))
    assert.ok(chapter.steps.findLastIndex(step=>step.submit)<chapter.steps.length-1)
    for(const step of chapter.steps){
      if(step.target)assert.ok(step.rule&&step.rule!==step.text,step.text)
      assert.ok((step.rule||'').length+step.text.length<=60,step.text)
    }
  }
})

test('桌面侧栏与手机底栏均能找到记录和牌局入口',()=>{
  const logs=chapters[0].steps.find(step=>step.kind==='tour'&&step.title.includes('记录')).focus
  const piles=chapters[3].steps.find(step=>step.target&&step.text.includes('牌库')).target
  for(const [key,selector] of Object.entries({logs,piles})){
    const candidates=[0,1].map(()=>({getClientRects:()=>[]}))
    for(const visible of [0,1]){
      const doc={querySelectorAll:selector=>selector==='[data-info="'+key+'"]'?candidates:[]}
      candidates[visible].getClientRects=()=>[{}]
      assert.equal(selector(doc),candidates[visible])
      candidates[visible].getClientRects=()=>[]
    }
  }
})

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
  assert.deepEqual(events[1].inf.vietnam,[2,0])
  assert.equal(control(events[1],'vietnam'),0)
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
  assert.deepEqual(breakdown(ca[0],'ca').points,[5,2])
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

test('控制、行动费用、政变和计分均能在操作前读到算法，操作后复算',()=>{
  const lesson=n=>chapters[n-1].steps.map(s=>[s.text,s.rule,s.formula,s.details].join(' ')).join('\n')
  const opening=lesson(1)
  assert.ok(opening.indexOf('己方影响力 − 对方影响力 ≥ 该国稳定度')<opening.indexOf('点地图上的「波兰」'))
  assert.match(opening,/3 − 1 = 2，双方都没达标/)
  assert.match(lesson(3),/第一点花 2 点[\s\S]*第二点只花 1 点/)
  const coup=lesson(5)
  assert.match(chapters[4].steps[0].formula,/骰点 \+ 投入行动点 \+ 事件修正 − 2 × 该国稳定度/)
  assert.match(coup,/4 \+ 3 \+ 0 − 2 × 2 = 3/)
  assert.match(coup,/1 \+ 2 \+ 0 − 2 × 2 = −1，按 0 算/)
  assert.match(lesson(6),/差额 7 − 1 = 6，实际移除 1 点/)
  assert.match(lesson(7),/骰点 ≤ 该格上限/)
  assert.match(lesson(8),/7 − 2 = 5/)
  const final=run(10).at(-1)
  for(const region of ['eu','as','af','sa','ca','me']){
    const r=breakdown(final,region,{final:true})
    assert.deepEqual(r.points,region==='eu'?[5,5]:region==='as'?[5,4]:[0,0])
  }
  assert.match(lesson(10),/1 − 2 \+ 1 \+ 1 = 1/)
})
