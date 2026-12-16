import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {chapters,recommend} from '../ui/learn-brass.js'
import {renderTable} from '../ui/brass.js'
import {legal} from '../games/brass.mjs'
import {afterLoan,glossary,relatedTerms} from '../ui/learn-brass-reference.js'
import {income,maxIncome,tiles} from '../games/brass-data.mjs'

test('每格的贷款试算和真实行动一致，包括最低等级与末格',()=>{
  assert.deepEqual([10,11,12,13,14,15,16,17,25,26,27,33].map(income),[0,1,1,2,2,3,3,4,8,8,9,11])
  const c=chapters[4]
  for(let pos=0;pos<=maxIncome;pos++){
    const s=c.start()
    s.players[0].pos=pos
    const choice=legal(s).findIndex(plan=>plan.kind==='loan')
    const expected=choice<0?null:c.play(s,{choice,serial:s.serial,discards:[s.players[0].hand[0]]}).players[0].pos
    assert.equal(afterLoan(pos),expected,'第 '+pos+' 格')
  }
})
test('章节算例与术语查询涵盖玩家最常见的疑问',()=>{
  for(const c of chapters)assert.ok(c.steps.some(s=>s.formula))
  for(const [title,body] of glossary){
    assert.ok(body.trim())
    assert.ok(relatedTerms({title}).some(([term])=>term===title))
  }
  for(const word of ['收入等级','翻面','煤矿','铁厂','啤酒','线路分','同分','短局']){
    assert.ok(relatedTerms({formula:word}).some(([term])=>term.includes(word)),word)
  }
  assert.ok(!relatedTerms({text:'双铁路'}).some(([term])=>term.startsWith('铁 ·')))
})
test('伯明翰预设牌桌、对手及章节定位固定，可重复练习',()=>{
  assert.equal(chapters.length,11)
  for(const {start,room} of chapters){
    const s=start()
    assert.deepEqual(s,start())
    assert.equal(typeof room(s).view.players[1].hand,'number')
  }
  assert.equal(recommend({phase:'sell'}),6)
  assert.equal(recommend({phase:'liquidate'}),9)
  assert.equal(recommend({era:'rail'}),7)
  assert.equal(recommend({result:{}}),10)
})
test('开局先说明身份、计分与目标，再指认实战界面，操作前交代原因',()=>{
  const steps=chapters[0].steps
  const [intro]=steps
  assert.equal(intro.kind,'intro')
  for(const key of ['title','text','win','goal'])assert.ok(intro[key]?.trim())
  assert.match(intro.win,/线路.*产业.*收入等级.*现金.*平局/)
  const tour=steps.slice(1,steps.findIndex(step=>!['intro','tour'].includes(step.kind)))
  assert.ok(tour.length>=5&&tour.length<=9)
  assert.ok(tour.every(step=>step.kind==='tour'&&step.title&&step.focus&&!step.target))
  assert.equal(new Set(tour.map(s=>s.focus)).size,tour.length)
  for(const c of chapters){
    for(const step of c.steps){
      if(step.kind==='concept')assert.ok(step.title&&!step.target)
      if(step.target){
        assert.ok(step.rule?.trim(),step.text)
        assert.notEqual(step.text,step.rule)
      }
      assert.ok(step.text.length+(step.rule?.length||0)<=60,step.text)
    }
    assert.ok(c.steps.some(s=>s.submit))
    assert.ok(!c.steps.at(-1).submit)
  }
})
for(const [i,c] of chapters.entries())test('实战教学 · '+c.title, t=>{
  const {window}=new JSDOM('<main id="table"></main>',{url:'https://example.test'})
  Object.assign(globalThis,{document:window.document,localStorage:window.localStorage,
    ResizeObserver:class {observe(){} disconnect(){}}})
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  window.HTMLDialogElement.prototype.close=function(){this.open=false}
  const root=document.querySelector('main')
  t.after(()=>{
    window.close()
    delete globalThis.document
    delete globalThis.localStorage
    delete globalThis.ResizeObserver
  })
  let state=c.start(),sent
  const history=[]
  function draw(){
    const r=c.room(state)
    renderTable(root,{...r,tutorial:true},a=>{sent=a})
  }
  draw()
  for(const [index,step] of c.steps.entries()){
    step.enter?.(document,c.room(state))
    const q=step.target||step.focus
    sent=null
    assert.ok(step.text)
    if(step.context)assert.ok(document.querySelector(step.context),step.context+' · '+step.text)
    if(q){
      const el=document.querySelector(q)
      assert.ok(el,`Missing ${q} at ${index} · ${step.text} / ${root.querySelector('.bb-prompt')?.textContent} / ${[...root.querySelectorAll('[data-option]')].map(x=>x.dataset.value).join()}`)
      if(step.target){
        assert.ok(!el.disabled,step.text)
        if(el.hasAttribute('data-card'))assert.ok(step.text.includes(el.querySelector('b').textContent),step.text)
        el.dispatchEvent(new window.MouseEvent('click',{bubbles:true}))
      }
    }
    assert.equal(!!sent,!!step.submit,step.text)
    if(sent){
      state=c.play(state,sent)
      history.push(state)
      draw()
    }
    if(step.advance){state=step.advance(state);draw()}
  }
  assert.equal(document.querySelector('dialog[open]'),null)
  assert.equal(localStorage.length,0)
  const p=state.players[0]
  switch(i){
    case 0:
      assert.deepEqual(state,chapters[1].start())
      assert.equal(history[0].players[0].money,5)
      assert.deepEqual(state.order,[1,0])
      break
    case 1:
      assert.equal(p.money,5)
      assert.equal(history[0].players[0].money,2)
      assert.equal(state.buildings['worcester:0'].flipped,true)
      assert.equal(p.pos,15)
      assert.equal(tiles.coal[p.stock.coal].level,2)
      assert.equal(state.merchants[1].beer,0)
      break
    case 2:
      assert.equal(history[1].buildings['north:0'].qty,1)
      assert.equal(history[1].buildings['cannock:1'].qty,2)
      assert.equal(Object.keys(state.links).length,1)
      break
    case 3:
      assert.equal(history[0].buildings['dudley:0'].flipped,true)
      assert.equal(history[0].buildings['tamworth:0'].qty,1)
      assert.equal(history[0].players[1].pos,17)
      assert.equal(history[1].players[0].pos,14)
      assert.equal(history[1].market.coal,13)
      assert.equal(history[1].buildings['dudley:0'].flipped,true)
      assert.equal(history[2].players[1].pos,13)
      assert.equal(history[1].players[0].money,15)
      assert.equal(tiles.cotton[p.stock.cotton].level,2)
      assert.equal(state.buildings['derby:2'].flipped,true)
      break
    case 4:assert.deepEqual([p.money,p.pos,income(p.pos)],[32,26,8]);break
    case 5:assert.ok(['wildCity','wildIndustry'].every(k=>p.hand.includes(k)));break
    case 6:
      assert.equal(history[0].players[0].pos,19)
      for(const slot of ['north:0','birmingham:1'])assert.equal(history[0].buildings[slot].flipped,true)
      assert.equal(history[1].players[1].pos,15)
      assert.equal(history[1].buildings['walsall:1'].flipped,true)
      assert.equal(history[1].phase,'sell')
      assert.equal(history[1].players[0].pos,17)
      assert.equal(p.pos,21)
      assert.equal(history[1].players[0].hand.length,p.hand.length)
      assert.equal(state.remaining,1)
      break
    case 7:
      assert.deepEqual([p.money,p.pos,state.market.coal],[2,15,11])
      assert.equal(Object.keys(state.links).length,2)
      assert.equal(state.buildings['north:0'].flipped,true)
      break
    case 8:
      assert.deepEqual([history[0].players[0].money,p.money,state.market.iron],[19,9,6])
      assert.equal(state.buildings['dudley:0'].qty,4)
      assert.equal(state.buildings['north:0'].qty,2)
      assert.equal(state.buildings['dudley:0'].owner,0)
      break
    case 9:
      assert.equal(history[0].phase,'liquidate')
      assert.equal(history[0].players[0].money,-3)
      assert.equal(p.money,0)
      break
    case 10:
      assert.equal(history[0].era,'rail')
      assert.equal(history[0].players[0].vp,4)
      assert.equal(history[0].players[1].vp,5)
      assert.deepEqual(history[1].settlements.at(-1).rows.map(r=>[r.before,r.network,r.industry,r.total]),[[54,6,5,65],[60,0,5,65]])
      assert.deepEqual(history[1].players.map(p=>[income(p.pos),p.money]),[[9,5],[8,28]])
      assert.equal(history[1].result.winner,0)
      assert.equal(p.vp,28)
      assert.equal(state.settlements[0].rows[0].extra,8)
  }
})
