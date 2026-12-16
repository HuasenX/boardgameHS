import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {renderTable} from '../ui/classic.js'
import * as gomoku from '../games/gomoku.mjs'
import * as reversi from '../games/reversi.mjs'

function setup(t,game,seat=0) {
  const {window}=new JSDOM('<main><div></div></main>',{url:'https://test.invalid'})
  const {document,localStorage}=window
  Object.assign(globalThis,{document,localStorage,matchMedia:()=>({matches:false})})
  t.after(()=>{
    window.close()
    for (const key of ['document','localStorage','matchMedia']) delete globalThis[key]
  })
  const q=s=>document.querySelector(s)
  const sent=[]
  let state=game.create()
  const show=(moves=[],extra={})=>{
    for (const index of moves) state=game.play(state,state.turn,{ply:state.ply,index})
    const room={id:'ABC123',createdAt:1,game:game===gomoku?'gomoku':'reversi',
      players:['甲','乙'],seat,view:game.view(state),status:state.result?'finished':'playing',
      logs:game.logs(state),result:state.result,...extra}
    renderTable(q('main>div'),room,a=>sent.push(a))
    return room
  }
  return {q,sent,show,window}
}

test('黑白棋 · 悬停预览、移开还原、点击直接落子、回看同时显示翻子数与前后子数',t=>{
  const {q,sent,show,window}=setup(t,reversi)
  const room=show()
  const before=structuredClone(room)
  const d3=q('[data-cell="19"]')
  d3.dispatchEvent(new window.Event('pointerover',{bubbles:true}))
  assert.ok(q('[data-cell="27"].cg-capture'))
  assert.match(q('.cg-preview').textContent,/D3 · 翻转 1 枚 · 黑 2 → 4　白 2 → 1/)
  q('.cg-board').dispatchEvent(new window.Event('pointerleave'))
  assert.ok(!q('.cg-capture'))
  assert.deepEqual(before,room)
  assert.equal(sent.length,0)
  d3.click()
  d3.click()
  assert.deepEqual(sent,[{ply:0,index:19}])
  show([19,18])
  assert.match(q('.cg-earlier').textContent,/黑方 D3 · 翻转 1 枚/)
  assert.match(q('.cg-report').textContent,/白方 C3.*黑 4 → 3　白 1 → 3/)
  q('.cg-timeline [data-ply="1"]').click()
  assert.ok(q('.cg-review [data-cell="27"].cg-flip'))
  assert.match(q('.cg-report').textContent,/黑方 D3.*黑 2 → 4　白 2 → 1/)
  assert.equal(q('.cg-legal'),null)
  q('[data-live]').click()
  assert.ok(q('.cg-legal'))
  assert.equal(sent.length,1)
})

test('黑白棋 · 多方向预览与正式落子翻转相同',t=>{
  const {q,show}=setup(t,reversi)
  show([37,29,20,45])
  q('[data-guard]').click()
  q('[data-cell="38"]').click()
  const captures=()=>[...document.querySelectorAll('.cg-capture')].map(x=>+x.dataset.cell)
  assert.deepEqual(captures(),[29,36,37])
  const after=show([38])
  assert.deepEqual(after.view.flipped.sort((a,b)=>a-b),[29,36,37])
  assert.match(q('.cg-report').textContent,/翻转 3 枚/)
})
test('黑白棋 · 无处落子时棋谱保留跳过并正确显示落子方',t=>{
  const {q,show}=setup(t,reversi,1)
  show([44,45,26,52,60,59,54,61])
  assert.match(q('.cg-report').textContent,/白方 F8.*黑方无处落子，自动跳过/)
  assert.match(q('.cg-timeline [data-ply="8"]').textContent,/自动跳过 · 白方继续/)
  assert.equal(document.querySelectorAll('.cg-timeline button').length,9)
  assert.ok(q('.cg-legal'))
  show([20])
  assert.match(q('.cg-report').textContent,/白方 E3/)
})

test('五子棋 · 防误触开关支持重选和取消，预览不发请求，刷新后不保留预选',t=>{
  const {q,show,sent}=setup(t,gomoku)
  show()
  q('[data-guard]').click()
  q('[data-cell="112"]').click()
  assert.match(q('.cg-preview').textContent,/H8/)
  q('[data-clear]').click()
  assert.equal(q('.cg-choice'),null)
  q('[data-cell="111"]').click()
  show()
  assert.equal(q('[data-guard]').getAttribute('aria-pressed'),'true')
  assert.equal(q('.cg-choice'),null)
  q('[data-cell="112"]').click()
  q('[data-cell="113"]').click()
  assert.equal(sent.length,0)
  assert.match(q('[data-commit]').textContent,/I8/)
  q('[data-commit]').click()
  assert.deepEqual(sent,[{ply:0,index:113}])
})

test('五子棋 · 新手和终局到达时保留复盘位置，返回实战可见胜负及获胜连线',t=>{
  const {q,show,sent}=setup(t,gomoku)
  show([0,15,1])
  q('.cg-timeline [data-ply="2"]').click()
  q('.cg-timeline').scrollTop=35
  show([16,2,17,3,18])
  assert.equal(q('.cg-timeline').scrollTop,35)
  assert.match(q('.cg-report').textContent,/第 2 手 · 白方 A2/)
  assert.match(q('.cg-status small').textContent,/实战 · 轮到你落子/)
  assert.ok(!q('.cg-legal'))
  q('main').innerHTML='<div></div>'
  show([4])
  assert.match(q('.cg-report').textContent,/第 2 手 · 白方 A2/)
  assert.match(q('.cg-status small').textContent,/实战 · 你赢了/)
  q('[data-live]').click()
  assert.match(q('.cg-report').textContent,/黑方 E1 · 横向连成 5 子/)
  assert.equal(document.querySelectorAll('.cg-win').length,5)
  assert.equal(sent.length,0)
})
