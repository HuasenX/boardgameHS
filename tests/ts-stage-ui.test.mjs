import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {feedback} from '../ui/ts-feedback.js'

function setup(t){
  const {window}=new JSDOM('<main><dialog></dialog></main>',{url:'https://board.test/'})
  Object.assign(globalThis,{window,document:window.document,localStorage:window.localStorage})
  t.after(()=>window.close())
  const shell=document.querySelector('main'),dialog=shell.querySelector('dialog')
  dialog.close=()=>{dialog.open=false}
  const eventResult={serial:12,from:1,until:3,card:22,actor:1,
    vp:0,afterVP:0,defcon:5,afterDefcon:5,choices:[{seat:1,country:'romania',name:'罗马尼亚'}]}
  const resolving={actor:0,kind:'card',mode:'before',card:22,from:0,ar:1,turn:2,vp:0,defcon:5,eventResult}
  const room={status:'playing',seat:0,logs:['苏联打出《独立的共产党》 · 对方事件先行',
    '结算《独立的共产党》','罗马尼亚 · 美国影响力 0 → 1','波兰 · 苏联影响力 3 → 4'],
    view:{resolving,receipts:[]}}
  let ready=0
  const render=()=>{
    dialog.close()
    return feedback(room,{key:'TABLE1:'+room.seat},shell,dialog,html=>{
      dialog.innerHTML='<button data-dismiss>关闭</button>'+html
      dialog.open=true
    },()=>{ready++})
  }
  return {room,dialog,shell,render,ready:()=>ready}
}

test('对方先行事件只需出牌者确认一次，行动结算去重，完整回看保留两段',t=>{
  const {render,room,dialog,shell,ready}=setup(t)
  render()
  assert.ok(dialog.open && shell.classList.contains('ts-reviewing-event'))
  assert.equal(ready(),0)
  assert.match(dialog.textContent,/美国事件结算/)
  assert.match(dialog.textContent,/独立的共产党/)
  assert.match(dialog.textContent,/美国选择了 罗马尼亚/)
  assert.match(dialog.textContent,/美国影响力 0 → 1/)
  assert.doesNotMatch(dialog.textContent,/苏联影响力 3 → 4/)
  dialog.querySelector('[data-event-ack]').click()
  assert.equal(ready(),1)
  assert.ok(!dialog.open && !shell.classList.contains('ts-reviewing-event'))
  const replayEvent=render()
  assert.ok(!dialog.open && !shell.querySelector('.ts-flash'))
  replayEvent('event')
  assert.match(dialog.textContent,/美国影响力 0 → 1/)
  assert.equal(dialog.querySelector('[data-ack]'),null)
  const receipt={...room.view.resolving,until:4,number:1,afterVP:0,afterDefcon:5}
  room.view={receipts:[receipt]}
  const replay=render()
  assert.ok(dialog.open)
  assert.doesNotMatch(dialog.textContent,/美国影响力 0 → 1/)
  assert.match(dialog.textContent,/苏联影响力 3 → 4/)
  dialog.querySelector('[data-ack]').click()
  replay(1)
  assert.match(dialog.textContent,/美国影响力 0 → 1/)
  assert.match(dialog.textContent,/苏联影响力 3 → 4/)
})

test('私有草稿撤回后重新出牌再次提示，另一方不收到行动提示',t=>{
  const {render,room,dialog,ready}=setup(t)
  room.view.retract=22
  render()
  assert.match(dialog.textContent,/仅你可见/)
  dialog.querySelector('[data-dismiss]').click()
  assert.equal(ready(),1)
  room.view.resolving.eventResult.serial++
  render()
  assert.ok(dialog.open)
  room.seat=1
  room.view.retract=null
  render()
  assert.ok(!dialog.open)
  assert.equal(ready(),1)
})
