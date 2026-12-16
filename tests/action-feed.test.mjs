import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {updateFeed,replayFeed,disposeFeed} from '../ui/action-feed.js'
import {describeBrass} from '../ui/brass-feedback.js'
import {cursor,packet,unpack} from '../ui/room-sync.js'
import {create,legal,play,view,logs} from '../games/brass.mjs'
import {tiles} from '../games/brass-data.mjs'

function setup(t){
  const {window}=new JSDOM('<main></main>',{url:'https://test.invalid'})
  Object.assign(globalThis,{document:window.document,localStorage:window.localStorage})
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new window.Event('close'))}
  t.after(()=>{disposeFeed();window.close();delete globalThis.document;delete globalThis.localStorage})
  return s=>document.querySelector(s)
}
const describe=(item,room)=>({title:room.logs[item.from],effects:['得分 +1'],target:true,context:'第 1 轮'})
const project=(actors,seat=0)=>({id:'TEST00',createdAt:3,game:'demo',seat,version:actors.length,status:'playing',players:['甲','<svg onload="bad">','乙'],
  logs:actors.map((_,i)=>'行动 '+(i+1)),view:{turn:0,receipts:actors.map((actor,i)=>({actor,number:i+1,from:i,until:i+1,kind:'test'}))}})

test('自己即时提示，多人按序追加，展开内容不丢失，确认一次才交还控制',t=>{
  const $=setup(t)
  let ready=0
  const render=room=>updateFeed({room,describe,onReady:()=>ready++})
  render(project([0]))
  assert.equal(ready,1)
  assert.ok($('#action-toast'))
  render(project([0,0,1]))
  assert.ok(!$('#action-toast')&&!$('svg'))
  assert.equal(ready,1)
  $('details').open=true
  render(project([0,0,1,2]))
  assert.ok($('details').open)
  assert.ok($('[data-feed-new]'))
  assert.deepEqual(Array.from(document.querySelectorAll('article'),n=>n.dataset.receipt),['2','3','4'])
  $('[data-feed-accept]').click()
  assert.equal(ready,2)
  render(project([0,0,1,2]))
  assert.ok(!$('#action-feed'))
  replayFeed(project([0,0,1,2]),describe)
  assert.equal($('article').dataset.receipt,'4')
  $('[data-feed-accept]').click()
  assert.equal(ready,3)
  render(project([0,0,1,2],2))
  assert.equal(document.querySelectorAll('article').length,4)
})

test('打开资料时延后反馈，定位往返不标已读，离开未读重进仍可见',t=>{
  const $=setup(t)
  const modal=document.createElement('dialog')
  document.body.append(modal)
  modal.showModal()
  let back,count=0
  const opts={room:{...project([1]),id:'TEST01'},describe,locate:(item,fn)=>{back=fn;return ()=>count++}}
  updateFeed(opts)
  assert.equal($('#action-feed'),null)
  modal.close()
  $('[data-feed-map]').click()
  assert.ok(!$('#action-feed').open)
  back()
  assert.ok($('#action-feed').open)
  assert.equal(count,1)
  disposeFeed()
  updateFeed(opts)
  assert.ok($('#action-feed').open)
  $('[data-feed-accept]').click()
  updateFeed(opts)
  assert.ok(!$('#action-feed'))
})

test('无需硬编码游戏名即可按序传输回执和日志，房间、座位与历史不匹配时回退',async()=>{
  const base=project([1,0,2]),next=project([1,0,2,0,1])
  const id=await cursor(base)
  const delta=await packet(next,id)
  assert.deepEqual(delta.room.view.receipts.map(r=>r.number),[4,5])
  assert.deepEqual(unpack(delta,base),next)
  const changed=structuredClone(next)
  changed.view.receipts[2].actor=0
  assert.ok(!(await packet(changed,id)).prefix)
  assert.ok(!(await packet({...next,seat:1},id)).prefix)
  assert.throws(()=>unpack(delta,{...base,id:'OTHER'}))
})

test('对手取走我方资源即高亮，记录清空棋盘后仍可回看，不依赖当前产业',()=>{
  const s=create()
  Object.assign(s,{turn:0,order:[0,1]})
  s.buildings['dudley:1']={owner:1,type:'iron',index:tiles.iron.findIndex(x=>x.level===2),qty:2}
  const choice=legal(s).findIndex(p=>p.kind==='develop'&&p.types.length===1)
  const next=play(s,0,{serial:0,choice,discards:s.players[0].hand.slice(0,1)})
  next.buildings={}
  const room={seat:1,view:view(next,1),logs:logs(next)}
  const result=describeBrass(room.view.receipts[0],room)
  assert.match(result.focus.join(''),/使用了你在达德利的 1 铁/)
  assert.match(result.effects.join(''),/铁 2 → 1/)
  assert.equal(result.target,true)
})

test('历史按关键词和与我有关筛选，阅读时不丢查询，退出再看新的未读行动',t=>{
  const $=setup(t)
  const explain=(r,room)=>({...describe(r,room),focus:r.number===2?['使用你的煤']:[]})
  const room={...project([0,1,2]),id:'TEST06'}
  updateFeed({room,describe:explain})
  $('[data-feed-accept]').click()
  replayFeed(room,explain)
  $('[data-feed-personal]').click()
  assert.ok($('article[data-receipt="3"]').hidden)
  assert.ok(!$('article[data-receipt="2"]').hidden)
  $('input').value='煤'
  $('input').oninput()
  assert.ok($('article[data-receipt="1"]').hidden)
  assert.ok(!$('article[data-receipt="2"]').hidden)
  updateFeed({room:{...project([0,1,2,1]),id:room.id},describe:explain})
  assert.equal($('input').value,'煤')
  assert.equal($('[data-feed-accept]').textContent,'查看新进展')
  $('[data-feed-accept]').click()
  assert.equal($('article').dataset.receipt,'4')
  assert.equal($('input'),null)
})
