import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {feedback,readingPosition} from '../ui/ts-feedback.js'
import {create,play,view,logs} from '../games/twilight.mjs'

function table(t){
  const {window}=new JSDOM('<main></main>',{url:'https://table.test'})
  globalThis.localStorage=window.localStorage
  t.after(()=>{window.close();delete globalThis.localStorage})
  const root=window.document.querySelector('main')
  let state=create(),dialog
  state.hands=[[8,7,10],[18,20,25]]
  function act(p,value,count=1){state=play(state,p,{value,count,serial:state.serial})}
  act(0,'poland',6)
  act(1,'westgermany',7)
  act(0,8)
  act(1,18)
  const room=(seat=0)=>({seat,createdAt:123,status:'playing',view:view(state,seat),logs:logs(state,seat)})
  const q=s=>root.querySelector(s)
  function show(r=room(),keep=false){
    const position=keep?readingPosition(dialog):undefined
    root.innerHTML='<dialog class="ts-modal"></dialog>'
    dialog=q('dialog')
    dialog.close=()=>{dialog.open=false;dialog.dispatchEvent(new window.Event('close'))}
    return feedback(r,{key:'ABCD:'+r.seat},root,dialog,html=>{
      dialog.innerHTML='<button data-dismiss>关闭</button>'+html
      dialog.open=true
    },null,position)
  }
  return {show,act,room,q,root,window}
}

test('双头条合并一次确认，双方视角相反，重开后按最新顺序回放全程',t=>{
  const {show,q,root}=table(t)
  const entries=()=>[...root.querySelectorAll('.ts-receipt')].map(el=>el.dataset.number)
  show()
  assert.deepEqual(entries(),['1','2'])
  assert.match(q('[data-number="2"] .ts-my-impact').textContent,/净胜利点 -2/)
  assert.match(q('[data-number="1"] .ts-my-impact').textContent,/古巴影响力 0 → 3/)
  assert.equal(root.querySelectorAll('[data-ack]').length,1)
  assert.match(q('[data-ack]').textContent,/轮到我/)
  show()
  assert.deepEqual(entries(),['1','2'])
  q('[data-ack]').click()
  assert.ok(!q('dialog').open)
  const replay=show()
  assert.ok(!q('dialog').open)
  replay('all')
  assert.deepEqual(entries(),['2','1'])
  assert.equal(q('[data-ack]'),null)
  assert.match(q('[data-receipt="2"]').textContent,/俘获纳粹科学家/)
})

test('阅读中追加保留位置和展开状态，回看时收到新行动，关闭回看后才提示',t=>{
  const {show,q,act,room}=table(t)
  show(room(1))
  assert.match(q('.ts-my-impact').textContent,/净胜利点 \+2.*太空 0 → 1/)
  assert.match(q('[data-ack]').textContent,/等待对手/)
  q('.ts-fold-card').open=true
  q('dialog').scrollTop=111
  act(0,'ops:7');act(0,'influence');act(0,'poland',3)
  show(room(1),true)
  assert.ok(q('.ts-fold-card[open]'))
  assert.equal(q('dialog').scrollTop,111)
  assert.ok(q('[data-number="3"]'))
  q('[data-ack]').click()
  show(room(1))('all')
  q('[data-receipt="2"]').open=true
  act(1,'ops:20');act(1,'influence');act(1,'westgermany',2)
  show(room(1),true)
  assert.ok(q('[data-receipt="2"][open]'))
  assert.equal(q('[data-ack]'),null)
  q('dialog').close()
  assert.ok(q('dialog').open)
  assert.equal(q('.ts-receipt').dataset.number,'4')
  assert.ok(q('[data-ack]'))
})

test('其他对话框不被覆盖，补看多项不跳过，跨回合结算区分行动、军事和新头条',t=>{
  const {show,room,q,window,root}=table(t)
  const r=room()
  r.view.receipts.push(
    {...r.view.receipts[1],number:3,kind:'card',from:0,until:0},
    {kind:'turn',turn:1,number:4,from:0,until:0,vp:2,afterVP:-1,mil:[3,0],defcon:4,afterDefcon:4}
  )
  r.view.selectingHeadline=true
  r.view.retract=7
  r.logs.push('私有草稿')
  const overlay=window.document.createElement('dialog')
  overlay.open=true
  window.document.body.append(overlay)
  show(r)
  assert.ok(!q('dialog').open)
  overlay.open=false
  overlay.dispatchEvent(new window.Event('close'))
  assert.equal(root.querySelectorAll('.ts-receipt').length,4)
  assert.match(q('[data-number="4"]').textContent,/第 1 回合结算.*军事行动/s)
  assert.match(q('[data-number="4"] .ts-my-impact').textContent,/净胜利点 \+3/)
  assert.match(q('[data-ack]').textContent,/选择头条/)
  assert.doesNotMatch(q('dialog').textContent,/私有草稿/)
  q('[data-ack]').click()
  show(r)
  assert.ok(!q('dialog').open)
})
