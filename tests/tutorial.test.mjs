import {test} from 'node:test'
import assert from 'node:assert/strict'
import {placement} from '../ui/lesson-layout.js'
import {JSDOM} from 'jsdom'
import {games} from '../games/index.mjs'
import {tutorial,lessonLabel} from '../ui/tutorial.js'
import {readFileSync} from 'node:fs'
import {chapters as deck} from '../ui/learn-twilight-cards.js'
import {cards} from '../games/ts-cards.mjs'

const registry=['main.js','extra-catalogue.js'].map(f=>readFileSync(new URL('../ui/'+f,import.meta.url),'utf8')).join('\n')
for(const id of Object.keys(games).filter(k=>k!=='poles')){
  test('每款公开游戏都须接入实战教学 · '+id,async()=>{
    assert.ok(registry.includes("import('./learn-"+id+".js')"))
    const {chapters}=await import('../ui/learn-'+id+'.js')
    assert.ok(chapters.length)
    for(const c of chapters){
      assert.ok(c.title&&c.steps.length)
      const initial=c.room(c.start())
      assert.equal(initial.game,id)
      assert.ok(initial.view)
      assert.equal(typeof c.play,'function')
      assert.ok(c.steps.some(s=>s.target&&s.submit))
      for(const step of c.steps){
        assert.ok(step.text)
        assert.ok(!('answer' in step||'choices' in step))
        if(step.submit)assert.ok(step.target)
      }
    }
  })
}

test('110 张独立演练均可从手牌打出、结算，重新演练时公开结果一致',()=>{
  assert.equal(deck.length,110)
  for(const [i,c] of deck.entries()){
    const id=i+1
    assert.equal(c.title,'#'+id+'　'+cards[id].name)
    const run=()=>{
      const initial=c.start(),before=c.room(initial)
      assert.ok(before.view.options.some(o=>o.value===c.example[0].value),c.title)
      const result=c.room(c.example.reduce(c.play,initial))
      const r=result.view.receipts.find(x=>x.number>initial.read&&x.card===id)
      assert.ok(r,c.title)
      if(id===6)assert.equal(result.view.china,1)
      if(id===100)assert.equal(result.result.winner,0)
      if(id===106)assert.ok(result.view.flags[106])
      return result.logs.slice(before.logs.length)
    }
    assert.deepEqual(run(),run(),c.title)
  }
})

test('引导器按账号恢复章节及按钮步骤，独立练习不写进度',async t=>{
  const {window:w}=new JSDOM('<main></main>',{url:'https://example.test'})
  Object.assign(globalThis,{localStorage:w.localStorage,Option:w.Option})
  t.after(()=>{w.close();delete globalThis.localStorage;delete globalThis.Option})
  let replay,handlers,closed=false
  const root=w.document.querySelector('main')
  const q=s=>root.querySelector(s)
  const parts=[0,1].map(()=>({title:'开局',steps:[{text:'点棋盘',target:'button'},{text:'查看落子'}]}))
  async function begin(practice){
    tutorial(root,{id:'gomoku',title:'五子棋',practice})
    const frame=q('iframe')
    frame.contentWindow.lessonTable=async(id,cards,callbacks)=>{
      handlers=callbacks
      return {chapters:parts,load:async(c,i,restart)=>{replay=[parts.indexOf(c),i,restart]},proceed:callbacks.next}
    }
    await frame.onload()
    assert.equal(q('.lr').dataset.ready,'yes')
  }
  const next=async()=>{handlers.next();await Promise.resolve()}
  w.localStorage.setItem('guided-v2:gomoku:guest',JSON.stringify({started:true,chapter:1,index:1}))
  await begin()
  assert.deepEqual(replay,[0,0,true])
  assert.equal(lessonLabel('gomoku'),'新手教学')
  assert.ok(q('[data-lr=next]').hidden)
  await next()
  assert.deepEqual(replay,[0,1,false])
  assert.equal(lessonLabel('gomoku'),'继续教学')
  assert.equal(lessonLabel('gomoku','其他账号'),'新手教学')
  await begin()
  assert.deepEqual(replay,[0,1,true])
  q('[data-lr=prev]').click()
  await Promise.resolve()
  assert.deepEqual(replay,[0,0,true])
  await begin({index:1,close(){closed=true}})
  assert.deepEqual(replay,[1,0,true])
  await next();await next()
  assert.ok(closed)
  await begin()
  assert.deepEqual(replay,[0,0,true])
  for(let i=0;i<4;i++)await next()
  assert.ok(q('.lr-end [data-do="ai:gomoku"]'))
  assert.equal(lessonLabel('gomoku'),'复习教学')
})

test('每套教学先讲玩法、胜负和本局目标，再导览棋桌。每次动手前解释原因',async()=>{
  const lessons=[deck]
  for(const id of Object.keys(games).filter(id=>id!=='poles')){
    lessons.push((await import('../ui/learn-'+id+'.js')).chapters)
  }
  for(const chapters of lessons){
    const [first]=chapters
    const [intro,...rest]=first.steps
    assert.equal(intro.kind,'intro',first.title)
    assert.ok(intro.title&&intro.text&&intro.win&&intro.goal&&!intro.target&&!intro.focus)
    const start=rest.findIndex(step=>step.target)
    const tour=rest.slice(0,start).filter(step=>step.kind==='tour')
    assert.ok(start>=3&&tour.length>=3,first.title)
    assert.ok(tour.every(step=>step.title&&step.focus&&step.text))
    for(const {steps,title} of chapters)for(const step of steps){
      if(step.target)assert.ok(step.rule?.trim()&&step.text.trim(),title+' '+step.text)
      if(step.kind==='concept')assert.ok(step.title&&!step.target&&!step.focus,title)
    }
  }
})

test('说明框避开高亮位置和关联信息，保持在窗口内',()=>{
  const separate=(a,b)=>a.x+a.w<=b.x||a.y+a.h<=b.y||b.x+b.w<=a.x||b.y+b.h<=a.y
  for(const [width,height] of [[320,525],[390,801],[844,347],[820,1120],[1280,670]]){
    for(const x of [0,width/2,width-40])for(const y of [0,height/2,height-40]){
      const a={x,y,w:40,h:40}
      const b={...a,x:x?x-50:50}
      const card=placement(width,height,a,b,()=>145)
      assert.ok(card&&card.x>=0&&card.y>=0&&card.x+card.w<=width&&card.y+card.h<=height)
      assert.ok(separate(card,a)&&separate(card,b))
      assert.equal(card.h,145)
    }
  }
})
