import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import * as gomoku from '../games/gomoku.mjs'
import * as reversi from '../games/reversi.mjs'
import * as five from '../ui/learn-gomoku.js'
import * as flip from '../ui/learn-reversi.js'
import {renderTable} from '../ui/classic.js'

const cell=(code,n)=>(Number(code.slice(1))-1)*n+code.charCodeAt(0)-65
const move=(game,s,i)=>game.play(s,s.turn,{index:i,ply:s.ply})
// Independently replay the submitted moves for rule-level assertions, so
// filtering by a test name still runs against a complete fixture.
function snapshots(course) {
  const moves=[]
  for(const chapter of course.chapters){
    let state=chapter.start(),index
    for(const step of chapter.steps){
      const target=step.target?.match(/data-cell="(\d+)"/)
      if(target)index=Number(target[1])
      if(step.submit){
        const before=state.position
        state=chapter.play(state,{index,ply:before.ply})
        moves.push([before,state.position])
      }
      if(step.advance)state=step.advance(state)
    }
  }
  return i=>moves[i]
}

for(const [engine,course,n] of [[gomoku,five,15],[reversi,flip,8]]){
  test((n===15?'五子棋':'黑白棋')+'先介绍玩法和胜负，再逐区看棋盘，然后才动手',()=>{
    const [intro,...start]=course.chapters[0].steps
    assert.equal(intro.kind,'intro')
    assert.ok(intro.title&&intro.text&&intro.win&&intro.goal)
    assert.match(intro.text,/执黑|黑子/)
    assert.match(intro.text,/白/)
    assert.match(intro.win,/平局/)
    const first=start.findIndex(s=>s.target)
    assert.ok(first>=4&&first<=6)
    const tours=start.slice(0,first)
    assert.ok(tours.every(t=>t.kind==='tour'&&t.title&&t.focus&&!t.advance&&!t.submit))
    assert.equal(new Set(tours.map(s=>s.focus)).size,tours.length)
    for(const key of ['.cg-board','.cg-players','.cg-status','.cg-side summary'])
      assert.ok(tours.some(t=>t.focus===key))
    for(const chapter of course.chapters) {
      for(const [i,s] of chapter.steps.entries()){
        if(s.target){
          assert.ok(s.rule&&s.rule!==s.text,s.text)
          assert.ok(s.rule.length+s.text.length<=60,s.text)
          if(s.submit)assert.ok(chapter.steps[i+1]?.focus&&!chapter.steps[i+1].target)
        }
        if(s.kind==='intro'||s.kind==='concept'){
          assert.ok(s.title&&s.text)
          assert.ok(!s.target&&!s.focus&&!s.advance)
        }
      }
    }
  })
  test((n===15?'五子棋':'黑白棋')+'教学全程点正式棋盘，演练防误触、提交、回放与预置对手回合',async t=>{
    const {window}=new JSDOM('<main><div id="table"></div></main>',{url:'https://test.invalid'})
    const {document}=window
    Object.assign(globalThis,{document,localStorage:window.localStorage})
    t.after(()=>{window.close();delete globalThis.document;delete globalThis.localStorage})
    const root=document.querySelector('#table')
    const q=sel=>root.querySelector(sel)
    let previews=0,reviews=0
    assert.equal(course.chapters.length,4)
    for(const chapter of course.chapters){
      let state=chapter.start()
      const initial=structuredClone(state)
      let sent
      const draw=()=>{
        const room=chapter.room(state)
        const s=room.view.moves.reduce((s,i)=>move(engine,s,i),engine.create())
        assert.deepEqual(room.view,engine.view(s))
        assert.deepEqual(room.logs,engine.logs(s))
        assert.deepEqual(room.result,engine.result(s))
        const pref='preview:'+room.game
        localStorage.setItem(pref,'on')
        renderTable(root,{...room,tutorial:true},action=>{sent=action})
        assert.equal(root.querySelectorAll('.cg-point').length,n*n)
        if(q('[data-guard]'))assert.equal(q('[data-guard]').getAttribute('aria-pressed'),'false')
        assert.equal(q('[data-pick]'),null)
        assert.equal(q('.cg-earlier'),null)
      }
      draw()
      for(const step of chapter.steps){
        assert.ok(step.text)
        const room=chapter.room(state)
        step.enter?.(document,room)
        if(step.kind==='intro'||step.kind==='concept')continue
        if(step.context){
          const context=q(step.context)
          assert.ok(context,step.context+' · '+step.text)
          assert.equal(context.closest('[hidden]'),null)
        }
        const selector=step.target||step.focus
        const node=q(selector)
        assert.ok(node,selector+' · '+step.text)
        assert.equal(node.closest('[hidden]'),null)
        if(step.target){
          assert.notEqual(node.getAttribute('aria-disabled'),'true')
          assert.ok(!node.disabled)
          sent=null
          if(node.matches('[data-guard]'))localStorage.setItem('preview:'+room.game,'off')
          node.click()
          await Promise.resolve()
          if(step.submit){
            assert.ok(sent,step.text)
            assert.equal(sent.ply,room.view.ply)
            assert.ok(room.view.legal.includes(sent.index))
            state=chapter.play(state,sent)
            draw()
          }else{
            assert.equal(sent,null)
            if(node.matches('[data-guard]')){
              assert.equal(localStorage.getItem('preview:'+room.game),'off')
              assert.equal(node.getAttribute('aria-pressed'),'true')
            }
            if(node.matches('.cg-point')){
              assert.ok(q('.cg-choice'))
              assert.match(q('.cg-preview').textContent,/预览/)
              previews++
            }
            if(node.matches('.cg-timeline button')){
              assert.ok(q('.cg-review'))
              assert.equal(q('.cg-legal'),null)
              reviews++
            }
            if(node.matches('[data-live]'))assert.ok(!q('.cg-review'))
          }
        }
        if(step.advance){state=step.advance(state);draw()}
      }
      assert.deepEqual(chapter.start(),initial)
    }
    assert.ok(previews&&reviews)
    assert.equal(course.recommend({ply:0}),0)
    assert.equal(course.recommend({result:{winner:null}}),3)
  })
}

test('五子棋教学覆盖堵四、双活三、长连及满盘平局',()=>{
  const step=snapshots(five)
  assert.equal(step(0)[1].last,cell('H8',15))
  assert.deepEqual(step(2)[1].moves.slice(-1),[cell('G8',15)])
  assert.equal(step(4)[1].line.length,5)
  assert.equal(step(4)[1].result.winner,0)
  for(const i of [5,7]){
    const [before,after]=step(i)
    assert.equal(move(gomoku,{...before,turn:1},after.last).result.winner,1)
    assert.ok(gomoku.view(after).legal.every(j=>!move(gomoku,after,j).result))
  }
  const fork=step(10)[1]
  for(const key of ['G8','H8','I8','H7','H9'])assert.equal(fork.board[cell(key,15)],1)
  for(const key of ['F8','J8','H6','H10'])assert.equal(fork.board[cell(key,15)],0)
  assert.equal(step(12)[1].line.length,6)
  assert.equal(step(13)[1].ply,225)
  assert.equal(step(13)[1].result.winner,null)
})

test('黑白棋教学覆盖多向夹击、禁止连锁、送角、自动跳过与有空格终局',()=>{
  const step=snapshots(flip)
  assert.deepEqual(reversi.view(step(0)[1]).counts,[4,1])
  assert.deepEqual(reversi.view(step(1)[0]).counts,[3,3])
  assert.deepEqual(reversi.view(step(1)[1]).counts,[5,2])
  assert.deepEqual(step(2)[1].flipped.sort((a,b)=>a-b),[cell('D3',8),cell('E4',8)])
  assert.equal(step(6)[0].board[cell('D4',8)],2)
  assert.deepEqual(step(6)[1].flipped,['G7','F6','E5'].map(k=>cell(k,8)))
  assert.deepEqual(reversi.view(step(10)[0]).counts,[38,25])
  assert.equal(step(3)[1].flipped.length,3)
  assert.deepEqual(step(4)[1].flipped,[cell('D4',8)])
  assert.equal(step(4)[1].board[cell('E4',8)],2)
  const [before,after]=step(5)
  assert.ok(reversi.view(move(reversi,before,cell('G7',8))).legal.includes(63))
  assert.ok(!reversi.view(after).legal.includes(63))
  assert.equal(step(7)[1].turn,1)
  assert.equal(step(8)[1].turn,0)
  const early=step(9)[1]
  assert.equal(early.board[0],0)
  assert.deepEqual(reversi.view(early).counts,[36,27])
  assert.equal(early.result.winner,0)
  assert.deepEqual(reversi.view(step(10)[1]).counts,[32,32])
  assert.equal(step(10)[1].result.winner,null)
})
