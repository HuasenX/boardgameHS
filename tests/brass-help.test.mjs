import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {create,legal,view,tally} from '../games/brass.mjs'
import {renderTable} from '../ui/brass.js'
import {checkSettlement} from '../ui/brass-panels.js'
import {chapters} from '../ui/learn-brass.js'

function setup(t,seat=0){
  const {window}=new JSDOM('<main></main>',{url:'https://example.test'})
  Object.assign(globalThis,{document:window.document,localStorage:window.localStorage,
    ResizeObserver:class {observe(){} disconnect(){}}})
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  window.HTMLDialogElement.prototype.close=function(){this.open=false}
  const q=s=>document.querySelector(s),click=s=>q(s).click()
  t.after(()=>{
    q('[data-bp=close]')?.click()
    window.close()
    delete globalThis.document
    delete globalThis.localStorage
    delete globalThis.ResizeObserver
  })
  const state=create()
  state.turn=0
  state.order=[0,1]
  state.players[0].hand=['worcester','birmingham','iron']
  const room=()=>({game:'brass',id:'ABCDEF',createdAt:1,seat,status:'playing',
    version:0,view:view(state,seat),players:['甲','乙'],logs:state.logs})
  const sent=[]
  const render=()=>renderTable(q('main'),room(),cmd=>sent.push(cmd))
  return {state,q,click,render,room,sent}
}
test('行动指引显示牌、地块与真实价格，查阅和试练不修改未提交决策',t=>{
  const {state,q,click,render,sent}=setup(t)
  const original=structuredClone(state)
  render()
  click('[data-bb=guide]')
  assert.match(q('[data-guide-kind=scout] span').textContent,/弃 3 张/)
  click('[data-bp=close]')
  click('[data-card="0"]')
  click('[data-kind=build]')
  const option=q('[data-option]')
  assert.match(option.textContent,/伍斯特.*£12/s)
  option.click()
  const ready=q('[data-submit]')
  assert.equal(ready.disabled,false)
  click('[data-bb=guide]')
  assert.match(q('.bp-guide').textContent,/伍斯特/)
  assert.match(q('[data-guide-kind=build]').textContent,/弃 1 张 · 支出 £12/)
  const drill=q('[data-guide-kind=build] [data-do]')
  assert.equal(drill.dataset.do,'drill:brass:0')
  drill.click()
  click('[data-bp=close]')
  assert.deepEqual(state,original)
  assert.equal(q('[data-submit]'),ready)
  assert.deepEqual(sent,[])
  click('[data-submit]')
  assert.equal(sent.length,1)
  assert.deepEqual(sent[0].discards,['worcester'])
  assert.equal(legal(state)[sent[0].choice].slot,'worcester:0')
})
test('不可行动时给出确定原因与差额，探查、出售、贷款和练习各自匹配',t=>{
  const {state,q,click,render}=setup(t)
  Object.assign(state.players[0],{money:2,pos:0,hand:['worcester','wildCity','iron']})
  render()
  click('[data-card="0"]')
  click('[data-bb=guide]')
  for(const [k,msg] of Object.entries({build:'最低需 £12，还差 £10',network:'最低需 £3，还差 £1',
    sell:'没有未翻面',loan:'低于 −10',scout:'万能牌'})){
    assert.ok(q('[data-guide-kind='+k+'].bp-locked').textContent.includes(msg),k)
  }
  const exercises=chapters
  for(const [k,title] of Object.entries({build:'建造',network:'铺路',sell:'出售',develop:'研发',loan:'贷款',scout:'探查',pass:'跳过'})){
    const id=q('[data-guide-kind='+k+'] button').dataset.do.split(':')[2]
    assert.ok(exercises[id].title.includes(title),k)
  }
})
test('等待时可查己方手牌与行动规则，不尝试读取对手手牌或代替对手决策',t=>{
  const {state,q,click,render,sent}=setup(t,1)
  state.players[0].hand=['secret-card']
  state.players[1].hand=['wildCity']
  render()
  click('[data-bb=guide]')
  const text=q('.bp-guide').textContent
  assert.match(text,/等待对手/)
  assert.match(text,/万能地点/)
  assert.doesNotMatch(text,/secret-card|还差/)
  assert.deepEqual(sent,[])
})
test('时代或终局结算只有确认时记已读，刷新前关闭不丢，身份和结算阶段分别记忆',t=>{
  const {room,q,click}=setup(t)
  const r=room()
  r.view.settlements=[{era:'canal',rows:tally(r.view)}]
  checkSettlement(r)
  assert.ok(q('[data-bp=accept]'))
  assert.equal(localStorage.length,0)
  click('[data-bp=close]')
  checkSettlement(r)
  click('[data-bp=accept]')
  assert.equal(localStorage.length,1)
  checkSettlement(r)
  assert.equal(q('#brass-ledger'),null)
  checkSettlement({...r,seat:1})
  assert.ok(q('[data-bp=accept]'))
  click('[data-bp=accept]')
  checkSettlement({...r,status:'finished',result:{reason:'胜出'}})
  assert.equal(q('#bp-title').textContent,'终局结算')
})
