import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {games} from '../games/index.mjs'
import {tutorial,lessonLabel} from '../ui/tutorial.js'
import {readFileSync} from 'node:fs'

const registry=['main.js','extra-catalogue.js'].map(f=>readFileSync(new URL('../ui/'+f,import.meta.url),'utf8')).join('\n')
// poles is a compatibility reader for old saves, absent from the public lobby.
for(const id of Object.keys(games).filter(k=>k!=='poles')){
  test('可玩游戏必须有逐步教学 · '+id,async t=>{
    assert.ok(registry.includes("import('./learn-"+id+".js')"),'Missing lesson registration')
    const {lessons,scene,inlineChoices}=await import('../ui/learn-'+id+'.js')
    const {window}=new JSDOM('<main></main>',{url:'https://test.invalid'})
    window.scrollTo=()=>{}
    Object.assign(globalThis,{window,localStorage:window.localStorage,innerHeight:650})
    t.after(()=>{window.close();delete globalThis.window;delete globalThis.localStorage;delete globalThis.innerHeight})
    const root=window.document.querySelector('main')
    const q=s=>root.querySelector(s)
    const start=()=>tutorial(root,{id,user:null,title:id,lessons,scene,inlineChoices})
    const steps=lessons.flatMap(part=>{
      assert.ok(part.title&&part.steps.length)
      return part.steps
    })
    assert.ok(steps.length>0)
    assert.equal(lessonLabel(id,null),'新手教学')
    start()
    for(const [i,step] of steps.entries()){
      const {answer,choices,prompt,hint,explain,before,after}=step
      assert.ok(prompt&&hint&&explain)
      assert.ok(choices.length>1&&choices.length<=4&&Number.isInteger(answer)&&choices[answer])
      assert.equal(new Set(choices).size,choices.length)
      for(const list of [before,after]){
        assert.ok(list.length>=2&&list.length<=4)
        for(const pair of list)assert.ok(pair.length===2&&pair.every(v=>v!=null))
      }
      assert.equal(q('.lr-prompt').textContent,prompt)
      const original=JSON.stringify(step)
      const stats=q('.lr-stats').innerHTML
      const image=q('.lr-scene').innerHTML
      assert.ok(image&&!image.includes('undefined'))
      q('button[data-pick="'+((answer+1)%choices.length)+'"]').click()
      assert.equal(q('.lr-feedback b').textContent,'再试一次')
      assert.equal(q('.lr-stats').innerHTML,stats)
      assert.equal(q('.lr-cue').dataset.pick,String(answer))
      assert.equal(q('[data-lr=next]'),null)
      assert.equal(q('progress').value,i)
      q('button[data-pick="'+answer+'"]').click()
      assert.ok(q('.lr-feedback').textContent.includes(explain))
      assert.equal(q('progress').value,i+1)
      assert.equal(JSON.stringify(step),original)
      if(i===1){
        start()
        assert.equal(q('.lr').dataset.step,'1')
        assert.ok(q('.lr-success'))
        assert.equal(lessonLabel(id,'另一玩家'),'新手教学')
      }
      q('[data-lr=next],[data-lr=finish]').click()
    }
    assert.ok(q('.lr-end [data-do="ai:'+id+'"]'))
    assert.equal(lessonLabel(id,null),'复习教学')
    q('[data-lr=repeatAll]').click()
    assert.equal(q('.lr').dataset.step,'0')
    assert.ok(!q('.lr-success'))
  })
}

test('冷战逐张练牌 · 对应全部 110 张牌，顺序练习与按牌号复习独立于基础进度',async t=>{
  const {cards}=await import('../games/ts-cards.mjs')
  const module=await import('../ui/learn-twilight-cards.js')
  const {window}=new JSDOM('<main></main>',{url:'https://test.invalid'})
  window.scrollTo=()=>{}
  Object.assign(globalThis,{window,localStorage:window.localStorage,innerHeight:650})
  t.after(()=>{window.close();delete globalThis.window;delete globalThis.localStorage;delete globalThis.innerHeight})
  const root=window.document.querySelector('main')
  const q=s=>root.querySelector(s)
  const start=()=>tutorial(root,{id:'twilight',course:'twilight/cards',title:'冷战热斗',...module})
  start()
  const steps=module.lessons.flatMap(l=>l.steps)
  assert.equal(steps.length,110)
  const jump=q('.lr-jump')
  jump.value='109'
  jump.dispatchEvent(new window.Event('change',{bubbles:true}))
  assert.equal(q('.lr').dataset.step,'109')
  q('[data-pick="'+steps[109].answer+'"]').click()
  assert.equal(q('[data-lr=finish]'),null)
  q('[data-lr=next]').click()
  for(const [i,s] of steps.entries()){
    const c=cards[i+1]
    assert.ok(s.label.startsWith('#'+c.id+'　'+c.name))
    assert.equal(s.explain,c.text)
    assert.equal(new Set(s.choices).size,2)
    assert.equal(q('.lr-prompt').textContent,s.prompt)
    q('[data-pick="'+(1-s.answer)+'"]').click()
    assert.ok(q('.lr-feedback').textContent.includes(s.hint))
    q('[data-pick="'+s.answer+'"]').click()
    assert.ok(q('.lr-success').textContent.includes(c.text))
    if(i===105){start();assert.equal(q('.lr-jump').value,'105')}
    q('[data-lr=next],[data-lr=finish]').click()
  }
  assert.ok(q('.lr-end [data-do="ai:twilight"]'))
  assert.equal(lessonLabel('twilight'),'新手教学')
})
