import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {create,play,view,logs} from '../games/twilight.mjs'
import {renderTable,disposeTable} from '../ui/ts.js'
import {regionView} from '../ui/ts-map.js'

function table(t){
  const {window}=new JSDOM('<main></main>',{url:'https://test.invalid/'})
  Object.assign(globalThis,{window,document:window.document,localStorage:window.localStorage,
    ResizeObserver:class {observe(){}disconnect(){}}})
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  window.HTMLDialogElement.prototype.close=function(){this.open=false}
  window.HTMLElement.prototype.scrollIntoView=()=>{}
  t.after(()=>{disposeTable();window.close()})
  const root=document.querySelector('main')
  let s=create({civilWar:true})
  s.hands=[[8,7,31,33],[18,20,28,25]]
  const room={id:'TABLE1',seat:0,status:'playing',players:['甲','乙']}
  function act(p,value,count){s=play(s,p,{serial:s.serial,value,count})}
  function render(){
    room.view=view(s,room.seat)
    room.logs=logs(s,room.seat)
    renderTable(root,room,async a=>{s=play(s,room.seat,a);render()})
  }
  const q=sel=>root.querySelector(sel)
  const click=sel=>{assert.ok(q(sel),sel);q(sel).click()}
  const choose=value=>{
    const i=room.view.options.findIndex(o=>o.value===value)
    assert.ok(i>=0,String(value))
    click(q('dialog').open?'[data-commit="'+i+'"]':'[data-select="'+i+'"]')
  }
  function open(){
    act(0,'poland',6)
    act(1,'westgermany',7)
    act(0,8)
    act(1,18)
    render()
    assert.equal(root.querySelectorAll('dialog .ts-receipt').length,2)
    click('[data-ack]')
    assert.ok(!q('dialog').open)
  }
  return {render,act,q,click,choose,open,room,window}
}

test('分区切换自动取景，子区、连线、太空奖励、核危机禁区与计分可以随时查看',t=>{
  const {render,q,click}=table(t)
  render()
  assert.equal(document.querySelectorAll('[data-place]').length,85)
  assert.equal(document.querySelectorAll('.ts-paper .ts-bg .ts-label i').length,29)
  assert.match(q('[data-place=thailand]').title,/战场国，稳定度 2/)
  assert.doesNotMatch(q('[data-place=turkey]').title,/战场国/)
  const before=q('.ts-paper').style.transform
  click('[data-all-areas]')
  click('[data-area=west]')
  assert.ok(q('[data-place=turkey].ts-match'))
  click('[data-area=sea]')
  assert.ok(q('[data-place=thailand].ts-match'))
  assert.equal(q('[data-place=taiwan].ts-match'),null)
  assert.notEqual(q('.ts-paper').style.transform,before)
  click('[data-area=sea]')
  assert.ok(q('[data-place=turkey].ts-match'))
  click('[data-area=west]')
  assert.equal(q('.ts-match'),null)
  assert.ok(q('.ts-line-cross')&&q('.ts-line-us')&&q('.ts-line-ussr'))
  assert.equal(document.querySelectorAll('.tst-space li').length,8)
  assert.match(q('.tst-zones').textContent,/无地区限制/)
  click('[data-scores]')
  assert.equal(document.querySelectorAll('.tst-scores tbody').length,7)
  assert.match(q('.tst-scores').textContent,/支配|存在/)
})
test('默认全选、部分选取、东西欧重叠及跨区多选，棋盘更新保留选择',t=>{
  const {render,q,click,room}=table(t)
  const count=sel=>document.querySelectorAll(sel).length
  const toggle=area=>click('[data-area='+area+']')
  const status=area=>q('[data-area='+area+']').getAttribute('aria-pressed')
  const matches=id=>q('[data-place='+id+']').classList.contains('ts-match')
  const all=()=>q('[data-all-areas]')
  render()
  assert.ok(all().checked)
  assert.equal(count('[data-area][aria-pressed=true]'),9)
  assert.equal(count('[data-area][aria-expanded],.ts-areas [hidden]'),0)
  assert.equal(count('.ts-match'),84)
  assert.ok(!q('.ts-filtered'))
  toggle('east')
  assert.equal(status('eu'),'mixed')
  assert.ok(matches('finland') && matches('austria') && !matches('turkey'))
  assert.ok(all().indeterminate)
  toggle('east')
  assert.equal(status('eu'),'false')
  assert.ok(!matches('finland') && !matches('austria'))
  assert.ok(q('[data-place=poland].ts-legal'))
  toggle('west')
  toggle('as')
  toggle('sea')
  render()
  assert.ok(matches('finland') && matches('austria') && matches('turkey'))
  assert.ok(!matches('poland') && !matches('thailand') && matches('taiwan'))
  assert.equal(status('as'),'mixed')
  assert.ok(all().indeterminate)
  toggle('eu')
  assert.equal(status('east'),'true')
  assert.equal(status('west'),'true')
  toggle('eu')
  assert.ok(!matches('austria'))
  all().click()
  assert.ok(all().checked && !all().indeterminate)
  assert.ok(!q('.ts-filtered'))
  all().click()
  toggle('as')
  assert.equal(status('sea'),'true')
  assert.ok(matches('thailand') && matches('taiwan'))
  toggle('me')
  assert.ok(matches('iran') && matches('taiwan') && !matches('austria'))
  assert.notEqual(q('[data-place=iran]').style.getPropertyValue('--spot'),q('[data-place=taiwan]').style.getPropertyValue('--spot'))
  room.id='TABLE2'
  render()
  assert.ok(all().checked)
})
test('开局一次分配多点，上下调整目标值，点按即可撤回',t=>{
  const {render,q,click,room}=table(t)
  render()
  click('[data-place=eastgermany]')
  click('[data-more]');click('[data-more]');click('[data-less]')
  assert.equal(q('output').textContent,'3 → 5')
  click('[data-commit]')
  assert.equal(room.view.inf.eastgermany[0],5)
  click('[data-undo]')
  assert.equal(room.view.inf.eastgermany[0],3)
})
test('社会主义政府移除意大利影响力时，向上提高最终值，向下降低最终值',t=>{
  const {act,render,click,q,room}=table(t)
  act(0,'poland',6)
  act(1,'italy',3)
  act(1,'westgermany',4)
  act(0,7)
  act(1,18)
  render()
  click('[data-place=italy]')
  const check=(end)=>{
    assert.equal(q('output').textContent,'3 → '+end)
    assert.equal(q('[data-more]').disabled,end===2)
    assert.equal(q('[data-less]').disabled,end===1)
    assert.equal(q('[data-commit]').textContent,'移除 '+(3-end)+' 点影响力')
    assert.equal(room.view.inf.italy[1],3)
  }
  check(2)
  click('[data-less]');check(1)
  click('[data-more]');check(2)
  click('[data-less]');check(1)
  click('[data-commit]')
  assert.equal(room.view.inf.italy[1],1)
  click('[data-undo]')
  assert.equal(room.view.inf.italy[1],3)
})
test('手牌悬浮、直接重选行动、整张收回、点击历史及政变结算',t=>{
  const {open,q,click,choose,room,window}=table(t)
  open()
  assert.equal(q('.ts-prompt .ts-candidates [data-card]'),null)
  const selector='.ts-fan [data-card="7"]'
  q(selector).dispatchEvent(new window.Event('pointerover',{bubbles:true}))
  assert.match(q('.ts-hover-card').textContent,/社会主义/)
  click(selector)
  assert.ok(!q('.ts-sidebar [data-select]'))
  click('[data-operation=influence]')
  assert.ok(!q('dialog').open)
  choose('back')
  assert.ok(!q('dialog').open)
  choose('influence')
  click('[data-place=china]');click('[data-more]')
  click('[data-commit]')
  assert.equal(room.view.chinaPoints,2)
  click('[data-retract]')
  assert.ok(room.view.hand.includes(7))
  assert.equal(room.view.chinaPoints,0)
  click(selector);click('[data-operation=coup]')
  click('[data-place=iran]')
  assert.ok(q('.ts-coup-outlook'))
  click('[data-commit]')
  assert.match(q('.ts-receipt').textContent,/掷骰/)
  assert.match(q('.ts-receipt').textContent,/政变结果/)
  click('[data-ack]')
  click('[data-read-card="7"]')
  assert.match(q('.ts-detailcard').textContent,/社会主义/)
  assert.equal(q('[data-commit]'),null)
})

test('顶部显示当前行动轮和本回合总轮数，同一对局双方看到同一个进度',async ()=>{
  const {tracks}=await import('../ui/ts-tracks.js')
  const state=create()
  state.phase='action'
  const cases=[
    [1,1,[0,0],false,6,6],
    [3,6,[0,0],false,6,6],
    [4,3,[0,0],false,7,7],
    [8,5,[0,0],true,7,8],
    [9,8,[8,6],false,8,7],
    [9,8,[8,6],true,8,8],
    [10,7,[8,8],false,7,7]
  ]
  for(const [turn,ar,space,oil,red,blue] of cases){
    Object.assign(state,{turn,ar,space,flags:{86:oil}})
    for(const seat of [0,1]){
      const v=view(state,seat)
      assert.deepEqual(v.roundLimits,[red,blue])
      const html=tracks({seat,players:['甲','乙'],view:v,status:'playing'})
      const progress=JSDOM.fragment(html).querySelector('.tst-turn')
      assert.equal(progress.querySelector('b').textContent,'行动轮 '+ar+' / '+Math.max(red,blue))
      assert.equal(progress.title,'本回合苏联 '+red+' 轮，美国 '+blue+' 轮')
    }
  }
})

test('房间和太空默认折叠，手牌跟随操作，布局随局面刷新保留',t=>{
  const {render,q,click,act,window}=table(t)
  const bar=window.document.createElement('div')
  bar.id='ts-room-bar'
  window.document.body.prepend(bar)
  render()
  assert.ok(bar.hidden && q('#ts-race').hidden && q('.ts-fan').hidden)
  for (const key of ['room','race','hand']) {
    const sel='[data-fold='+key+']'
    assert.equal(q(sel).getAttribute('aria-expanded'),'false')
    click(sel)
    assert.equal(q(sel).getAttribute('aria-expanded'),'true')
  }
  render()
  assert.ok(!bar.hidden && !q('#ts-race').hidden && !q('.ts-fan').hidden)
  click('[data-fold=hand]')
  click('[data-fold=room]')
  act(0,'poland',6)
  act(1,'westgermany',7)
  render()
  assert.ok(bar.hidden && !q('#ts-race').hidden && !q('.ts-fan').hidden)
  assert.ok(q('.ts-fan [data-card]'))
})

test('取景随地区组合变化、跨区全覆盖、全图单击选国、双击放大后恢复',async t=>{
  const {render,q,click,window,room}=table(t)
  let w,h
  Object.defineProperties(window.HTMLElement.prototype,{
    clientWidth:{get(){return this.matches('.ts-viewport')?w:0}},
    clientHeight:{get(){return this.matches('.ts-viewport')?h:0}}
  })
  const zoom=()=>parseFloat(q('.ts-paper').style.transform.split('scale(')[1])
  const viewport=()=>['x','y','width','height'].map(k=>+q('[data-window]').getAttribute(k))
  for ([w,h] of [[984,490],[360,340],[596,210]]) {
    room.id='TEST'+w
    render()
    const full=zoom()
    assert.equal(q('[data-locate],.ts-tools,[data-frame],[data-zoom]'),null)
    click('[data-area=eu]')
    assert.ok(zoom()>full)
    assert.ok(q('[data-place=canada].ts-match'))
    assert.equal(q('[data-place=iran].ts-match'),null)
    const europe=zoom()
    click('[data-area=as]')
    assert.ok(zoom()<=europe)
    const [vx,vy,vw,vh]=viewport()
    for(const btn of window.document.querySelectorAll('.ts-match')){
      const x=parseFloat(btn.style.left),y=parseFloat(btn.style.top)
      assert.ok(x-67>=vx && x+67<=vx+vw && y-44>=vy && y+44<=vy+vh,btn.dataset.place)
    }
    const local=viewport()
    render()
    assert.deepEqual(viewport(),local)
    click('[data-all-areas]')
    assert.equal(zoom(),full)
    const tap=(sel,detail=1)=>q(sel).dispatchEvent(new window.MouseEvent('click',{bubbles:true,detail,clientX:w/2,clientY:h/2}))
    const poland='[data-place=poland]'
    tap(poland)
    await new Promise(done=>setTimeout(done,310))
    assert.equal(zoom(),full)
    assert.ok(q('dialog').open && q('.ts-details').textContent.includes('波兰'))
    q('dialog').close()
    tap(poland);tap(poland,2)
    assert.ok(zoom()>full && !q('dialog').open)
    const enlarged=viewport()
    render()
    assert.deepEqual(viewport(),enlarged)
    tap('.ts-print');tap('.ts-print',2)
    assert.equal(zoom(),full)
    tap(poland)
    render()
    assert.equal(zoom(),full)
    const [x,y,width,height]=viewport()
    for (const node of window.document.querySelectorAll('.ts-legal')){
      assert.ok(parseFloat(node.style.left)>=x && parseFloat(node.style.left)<=x+width)
      assert.ok(parseFloat(node.style.top)>=y && parseFloat(node.style.top)<=y+height)
    }
    q('[data-navigator] svg').getBoundingClientRect=()=>({left:0,top:0,width:150,height:80})
    q('[data-navigator]').dispatchEvent(new window.MouseEvent('click',{bubbles:true,detail:1,clientX:120,clientY:40}))
    const [left,top,bw,bh]=viewport()
    assert.ok(Math.abs(left+bw/2-1920)<100 && Math.abs(top+bh/2-640)<1)
  }
})

test('双指、拖动、改选地区会取消待处理的单击，双击恢复多选和手动视野',async t=>{
  const {render,q,click,window}=table(t)
  render()
  click('[data-area=eu]')
  click('[data-area=me]')
  const map=q('.ts-viewport'),tile=q('[data-place=poland]')
  map.setPointerCapture=()=>{}
  function point(type,id,x,y=250){
    const e=new window.MouseEvent(type,{clientX:x,clientY:y,bubbles:true,detail:1})
    Object.defineProperties(e,{pointerId:{value:id},pointerType:{value:'touch'}})
    tile.dispatchEvent(e)
  }
  const camera=()=>q('.ts-paper').style.transform
  const before=camera()
  point('click',1,420)
  point('pointerdown',1,420)
  point('pointerdown',2,540)
  point('pointermove',2,660)
  point('pointerup',1,420)
  point('pointerup',2,660)
  point('click',1,420)
  assert.notEqual(camera(),before)
  await new Promise(done=>setTimeout(done,330))
  assert.ok(!q('dialog').open)
  point('pointerdown',1,450)
  point('pointermove',1,380)
  point('pointerup',1,380)
  point('click',1,380)
  await new Promise(done=>setTimeout(done,330))
  assert.ok(!q('dialog').open)
  const manual=camera()
  q('.ts-print').dispatchEvent(new window.MouseEvent('click',{bubbles:true,detail:1,clientX:25,clientY:60}))
  await new Promise(done=>setTimeout(done,310))
  assert.equal(camera(),manual)
  assert.ok(!q('dialog').open)
  const tap=()=>{point('pointerdown',1,480);point('pointerup',1,480);point('click',1,480)}
  tap();tap()
  assert.notEqual(camera(),manual)
  tap();tap()
  assert.equal(camera(),manual)
  for(const k of ['eu','me'])assert.equal(q('[data-area='+k+']').getAttribute('aria-pressed'),'true')
  tap()
  click('[data-area=sa]')
  await new Promise(done=>setTimeout(done,330))
  assert.ok(!q('dialog').open)
  click('[data-place=poland]')
  assert.ok(q('dialog').open)
})

test('所有地区组合在不同宽高均包含完整的国家框和高亮',t=>{
  const {render,window}=table(t)
  render()
  const keys=['west','east','as','sea','af','me','ca','sa']
  const nodes=[...window.document.querySelectorAll('[data-region]')].map(el=>({
    id:el.dataset.place,x:parseFloat(el.style.left),y:parseFloat(el.style.top),
    mask:(el.dataset.subregions || el.dataset.region).split(' ').reduce((m,k)=>m|(1<<keys.indexOf(k)),0)
  }))
  for(let mask=1;mask<256;mask++){
    const selected=nodes.filter(n=>n.mask&mask)
    for(const [w,h] of [[984,490],[380,380],[615,168],[810,718],[1540,800]]){
      const {x,y,z}=regionView(selected.map(n=>n.id),w,h)
      assert.ok(z>0 && Number.isFinite(z))
      for(const node of selected){
        assert.ok((Math.abs(node.x-x)+67)*z<w/2 && (Math.abs(node.y-y)+44)*z<h/2)
      }
    }
  }
})

test('选牌、牌库、记录和持续效果共用预览，长按松手不会选牌',async t=>{
  const {open,room,q,click,window}=table(t)
  open()
  const root=document.querySelector('main')
  const sent=[]
  const v=room.view
  Object.assign(v,{current:43,flags:{106:true},discard:[5,30],removed:[106],
    enemyHand:[20],peek:[17],options:[5,30].map(card=>({card,value:card}))})
  renderTable(root,room,a=>sent.push(a))
  const tip=()=>q('.ts-hover-card')
  const first='.ts-commands [data-card="5"]'
  const hover=(selector,pattern)=>{
    q(selector).dispatchEvent(new window.Event('pointerover',{bubbles:true}))
    assert.match(tip().textContent,pattern)
    assert.equal(root.querySelectorAll('.ts-hover-card').length,1)
  }
  hover(first,/五年计划/)
  hover('.ts-commands [data-card="30"]',/非殖民化/)
  hover('.ts-current',/限制战略武器谈判/)
  hover('.ts-special [data-card="106"]',/跨回合反复触发/)
  hover('.ts-special [data-card="20"]',/奥运会/)
  hover('.ts-special [data-card="17"]',/戴高乐/)
  hover('.ts-logs [data-read-card="8"]',/菲德尔/)
  assert.equal(q('dialog').open,false)
  click('[data-info=piles]')
  hover('dialog [data-card="5"]',/五年计划/)
  assert.ok(q('dialog .ts-hover-card'))
  q('dialog').dispatchEvent(new window.Event('scroll'))
  assert.equal(tip(),null)
  click('[data-dismiss]')
  const item=q(first)
  function touch(type){
    item.dispatchEvent(Object.assign(new window.Event(type,{bubbles:true}),{pointerId:1,pointerType:'touch',isPrimary:true}))
  }
  touch('pointerdown')
  await new Promise(resolve=>setTimeout(resolve,440))
  assert.match(tip().textContent,/五年计划/)
  touch('pointerup')
  item.dispatchEvent(new window.MouseEvent('click',{bubbles:true,detail:1}))
  assert.equal(tip(),null)
  assert.equal(q('dialog').open,false)
  assert.deepEqual(sent,[])
  touch('pointerdown');touch('pointerup');click(first)
  assert.ok(q('dialog [data-commit]'))
  assert.deepEqual(sent,[])
})
