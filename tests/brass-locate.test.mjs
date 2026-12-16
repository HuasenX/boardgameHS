import {test} from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {edges,merchants} from '../games/brass-data.mjs'
import {locateAction,renderBoard} from '../ui/brass-board.js'

function board(t){
  const dom=new JSDOM('<div id="board"></div>')
  const {window}=dom
  const root=window.document.querySelector('#board')
  const previous=globalThis.ResizeObserver
  globalThis.ResizeObserver=class {observe(){} disconnect(){}}
  t.after(()=>{
    if(previous)globalThis.ResizeObserver=previous
    else delete globalThis.ResizeObserver
    window.close()
  })
  const v={buildings:{},era:'rail',links:{},merchants:merchants(4)}
  const clicks=[]
  const picks={slots:['leek:0'],edges:[26],room:{id:'test',players:['红','蓝']},
    select:(kind,id)=>clicks.push([kind,id])}
  renderBoard(root,v,picks)
  const q=s=>root.querySelector(s)
  const svg=q('.bmb-paper')
  svg.getBoundingClientRect=()=>({width:390,height:300,left:0,top:0})
  q('[data-bmb-zoom="0"]').click()
  const frame=()=>svg.getAttribute('viewBox').split(' ').map(Number)
  return {root,q,frame,clicks,draw:()=>renderBoard(root,v,picks),
    click:s=>q(s).dispatchEvent(new window.MouseEvent('click',{bubbles:true}))}
}

test('回看聚焦行动地、资源和首个商人，返回恢复切换前视角，仅手动返回通知调用方',t=>{
  const {root,q,click,clicks,frame,draw}=board(t)
  click('[data-bmb-zone="东南"]')
  const before=frame()
  let returns=0
  const replay=data=>locateAction(root,data,()=>returns++)
  assert.equal(replay({slot:'leek:0',resources:[['leek:0',0,3],['leek:1',2,1]]}),true)
  assert.ok(q('[data-slot="leek:0"][data-bmb-mark="site"]'))
  assert.ok(q('[data-slot="leek:1"][data-bmb-mark="resource"]'))
  assert.ok(frame()[2]<before[2])
  click('[data-slot="leek:0"]')
  assert.deepEqual(clicks,[['slot','leek:0']])
  replay({merchant:0})
  assert.ok(q('[data-merchant="0"][data-bmb-mark="site"]'))
  assert.equal(q('[data-slot][data-bmb-mark]'),null)
  click('[data-bmb-back]')
  assert.equal(returns,1)
  assert.deepEqual(frame(),before)
  assert.equal(q('.bmb-ring'),null)
  assert.equal(replay({slot:'leek:1'}),true)
  draw()
  assert.equal(returns,1)
  assert.deepEqual(frame(),before)
  assert.equal(q('.bmb-locating'),null)
  assert.equal(q('.bmb-ring'),null)
})

test('三通线路和跨时代消失的运河均可回看，空定位安全忽略',t=>{
  const {root,q,frame}=board(t)
  assert.equal(locateAction(root,{edges:[-1,null,200],resources:[['market',1,2]]}),false)
  const route=edges.findIndex(e=>e.c==='south')
  const canal=edges.findIndex(e=>e.canal&&!e.rail)
  assert.equal(q('[data-edge="'+canal+'"]'),null)
  assert.equal(locateAction(root,{edges:[route,canal],era:'canal'}),true)
  assert.ok(q('[data-bmb-route="'+canal+'"] [stroke-dasharray]'))
  assert.ok(q('[data-bmb-route="'+route+'"]'))
  const [x,y,w,h]=frame()
  for(const city of ['south','worcester','kidderminster',edges[canal].a,edges[canal].b]){
    const node=q('[data-bmb-city="'+city+'"]')
    const [cx,cy]=node.getAttribute('transform').match(/\d+/g).map(Number)
    const half=Number(node.querySelector('rect').getAttribute('width'))/2
    assert.ok(x<=cx-half&&x+w>=cx+half&&y<=cy-47&&y+h>=cy+47,city)
  }
  assert.equal(locateAction(root,{}),false)
  assert.equal(q('[data-bmb-route]'),null)
})
