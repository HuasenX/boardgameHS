import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,view,legal,play,bot,preview} from '../games/brass.mjs'
import {edges,tiles} from '../games/brass-data.mjs'

function start(){
  const s=create()
  s.order=[0,1]
  s.turn=0
  return s
}
function move(s,kind,filter=()=>true){
  const plans=legal(s)
  const choice=plans.findIndex(p=>p.kind===kind&&filter(p))
  assert.notEqual(choice,-1,kind)
  const hand=s.players[s.turn].hand
  const discards=s.phase!=='act'?[]:plans[choice].cards?.slice(0,1)??hand.slice(0,kind==='scout'?3:1)
  return play(s,s.turn,{serial:s.serial,choice,discards})
}
function put(s,slot,owner,type,level,qty){
  const index=tiles[type].findIndex(t=>t.level===level)
  s.buildings[slot]={type,index,qty,owner,flipped:false}
}
const edge=(a,b)=>edges.findIndex(e=>e.a===a&&e.b===b)
const last=s=>s.receipts.at(-1)
const actLogs=(s,r=last(s))=>s.logs.slice(r.from,r.until)
const settlement=(s,r=last(s))=>s.logs.slice(r.until,r.end)
const restore=s=>JSON.parse(JSON.stringify(s))

test('伯明翰回执 · 从旧局当前序号续写，保留自动入市、总支出和净收益，绝不复制候选手牌',()=>{
  const s=start()
  delete s.receipts
  s.serial=56
  s.logs.push('旧版日志')
  const actor=s.players[0]
  actor.hand=['birmingham','wildCity','wildIndustry','iron','secret-hand']
  actor.discard=['secret-discard']
  s.deck=['secret-deck']
  s.links[edge('birmingham','oxford')]=0
  s.market.iron=0
  assert.deepEqual(view(s,0).receipts,[])
  const before=restore(s)
  const build=p=>p.kind==='build'&&p.slot==='birmingham:2'
  const plan=legal(s).find(build)
  assert.ok(plan.cards.length>1)
  preview(view(s,0),plan)
  assert.throws(()=>play(s,0,{serial:s.serial,choice:legal(s).findIndex(build),discards:['wrong']}))
  const next=move(s,'build',build)
  assert.deepEqual(before,s)
  assert.equal(next.receipts.length,1)
  const r=last(next)
  assert.deepEqual(r,{number:57,actor:0,era:'canal',round:1,action:1,kind:'build',
    slot:'birmingham:2',type:'iron',level:1,cost:6,
    from:2,until:6,end:6,market:[['coal',13,12],['iron',0,4]],
    changes:[[0,17,29,10,13,0,0]]})
  assert.match(actLogs(next).join(' '),/弃牌 伯明翰.*市场出售 4 铁.*翻面/)
  const visible=view(next,1)
  assert.deepEqual(visible.receipts,view(next,0).receipts)
  assert.doesNotMatch(JSON.stringify([visible,next.logs]),/secret-|wildCity|wildIndustry/)
  assert.equal(visible.players[0].discard,2)
})

test('伯明翰回执 · 轮末结账、下轮顺位和时代计分不混入行动自身变化',()=>{
  let s=start()
  s=move(s,'network')
  const initial=last(s)
  assert.deepEqual(initial.edges,Object.keys(s.links).map(Number))
  assert.equal(initial.cost,3)
  assert.equal(initial.order,undefined)
  assert.equal(initial.end,initial.until)
  s=move(s,'loan')
  assert.deepEqual(last(s).changes,[[1,17,47,10,7,0,0]])
  assert.equal(s.players[1].money,44)
  assert.equal(last(s).action,1)
  assert.deepEqual(last(s).order,[1,0])
  assert.equal(last(s).from,initial.end)
  assert.match(settlement(s).join(' '),/轮结账.*第 2 .*轮/)
  assert.equal(last(move(s,'pass')).action,1)
  Object.assign(s,{round:s.rounds,remaining:1,turn:0})
  put(s,'north:0',0,'beer',1,1)
  s=move(s,'pass')
  assert.equal(last(s).action,2)
  assert.equal(last(s).era,'canal')
  assert.deepEqual(last(s).order,s.order)
  assert.equal(s.era,'rail')
  assert.ok(!s.buildings['north:0'])
  assert.equal(last(s).resources,undefined)
  assert.equal(last(s).changes,undefined)
  assert.match(settlement(s).join(' '),/运河结算.*铁路时代 · 第 1/)
  Object.assign(s,{round:s.rounds,remaining:1,turn:s.order.at(-1)})
  s=move(s,'pass')
  assert.equal(last(s).era,'rail')
  assert.equal(last(s).order,undefined)
  assert.equal(last(s).end,s.logs.length)
  assert.match(settlement(s).join(' '),/铁路结算/)
  assert.equal(s.phase,'end')
})

test('伯明翰回执 · 双铁路保留铺设顺序，汇总同一矿场的两次消耗及多方翻面',()=>{
  const s=start()
  Object.assign(s,{era:'rail',remaining:2})
  put(s,'dudley:0',1,'coal',2,2)
  put(s,'north:0',0,'beer',2,1)
  put(s,'birmingham:0',0,'cotton',2,0)
  const a=edge('birmingham','dudley'),b=edge('birmingham','oxford')
  const next=move(s,'network',p=>p.edges[0]===a&&p.edges[1]===b)
  const r=last(next)
  assert.deepEqual(r.edges,[a,b])
  assert.equal(r.cost,15)
  assert.deepEqual(r.resources,[['dudley:0',2,0,'coal'],['north:0',1,0,'beer']])
  assert.deepEqual(r.changes,[[0,17,2,10,15,0,0],[1,17,17,10,17,0,0]])
  assert.equal(actLogs(next).filter(l=>l.includes('翻面')).length,2)
})

test('伯明翰回执 · 每次出售与主动结束单独留档，保留原行动编号、商人酒和免费研发',()=>{
  const s=start()
  Object.assign(s,{era:'rail',remaining:2})
  put(s,'worcester:0',0,'cotton',2,0)
  put(s,'worcester:1',0,'cotton',2,0)
  put(s,'south:0',1,'beer',2,1)
  s.links[edge('kidderminster','worcester')]=1
  s.links[edge('worcester','gloucester')]=1
  s.merchants=[{city:'gloucester',types:['cotton'],beer:1}]
  const first=move(s,'sell',p=>p.bonusType==='coal')
  assert.equal(first.phase,'sell')
  assert.equal(last(first).merchant,0)
  assert.equal(last(first).merchantBeer,true)
  assert.equal(last(first).action,1)
  assert.equal(last(first).type,'cotton')
  assert.equal(last(first).level,2)
  assert.match(actLogs(first).join(' '),/免费研发煤矿/)
  const done=move(first,'done')
  assert.equal(last(done).kind,'done')
  assert.equal(last(done).action,1)
  assert.deepEqual(actLogs(done),['1 号 · 结束出售'])
  assert.equal(last(move(done,'pass')).action,2)
  const again=move(restore(first),'sell')
  assert.equal(last(again).kind,'sell')
  assert.equal(last(again).action,1)
  assert.equal(last(again).merchantBeer,undefined)
  assert.equal(last(again).from,last(first).end)
  assert.deepEqual(last(again).resources,[['south:0',1,0,'beer']])
  assert.deepEqual(last(again).changes,[[0,17,17,14,18,0,0],[1,17,17,10,15,0,0]])
  assert.doesNotMatch(actLogs(again).join(' '),/弃牌/)
  assert.equal(first.receipts.length,1)
})

test('伯明翰回执 · 变卖记录移除前产业和资源，余债扣分留在结账部分',()=>{
  let s=start()
  Object.assign(s.players[0],{money:0,pos:5,vp:7})
  put(s,'north:0',0,'beer',1,1)
  s=move(move(s,'pass'),'pass')
  assert.equal(s.phase,'liquidate')
  assert.deepEqual(last(s).order,[0,1])
  s=move(s,'liquidate')
  const r=last(s)
  assert.equal(r.action,1)
  assert.equal(r.kind,'liquidate')
  assert.equal(r.type,'beer')
  assert.equal(r.level,1)
  assert.equal(r.order,undefined)
  assert.deepEqual(r.resources,[['north:0',1,0,'beer']])
  assert.deepEqual(r.changes,[[0,-5,-3,5,5,7,7]])
  assert.match(actLogs(s).join(' '),/变卖.*收回 £2/)
  assert.match(settlement(s).join(' '),/扣除 3 分/)
  assert.deepEqual([s.players[0].money,s.players[0].vp],[0,4])
})

test('伯明翰回执 · 研发、探查记录只读，读档后视图也不能反向修改存档',()=>{
  const s=start()
  s.players[0].hand=['coal','beer','cotton','secret-hand']
  const next=move(s,'develop',p=>p.types.length===2)
  assert.deepEqual(last(next).types,['cotton','cotton'])
  assert.deepEqual(last(next).market,[['iron',8,6]])
  assert.equal(last(next).cost,4)
  const resumed=restore(next)
  const old=restore(resumed)
  const v=view(resumed,1)
  assert.throws(()=>v.receipts.push({}),TypeError)
  assert.throws(()=>last(v).types[0]='coal',TypeError)
  assert.throws(()=>last(v).market[0][2]=99,TypeError)
  assert.deepEqual(resumed,old)
  const out=move(resumed,'scout')
  assert.equal(last(out).kind,'scout')
  assert.deepEqual(out.receipts[0],last(next))
  assert.throws(()=>out.receipts[0].changes[0][1]=0,TypeError)
  assert.deepEqual(resumed,old)
  assert.doesNotMatch(JSON.stringify(out.receipts),/secret-|discard|hand|deck|cards/)
})

test('伯明翰回执 · 四人全 AI 完整两时代，每步存取、序号和日志连续、体积受控',()=>{
  let s=create({playerCount:4})
  const start=s.logs.length
  while(!s.result&&s.serial<220){
    const seat=s.turn
    const move=bot(s,seat)
    const next=play(s,seat,move)
    const r=last(next)
    assert.equal(r.number,s.serial+1)
    assert.equal(r.actor,seat)
    assert.equal(r.from,s.logs.length)
    assert.ok(r.from<r.until&&r.until<=r.end)
    assert.equal(r.end,next.logs.length)
    assert.equal(next.receipts.length,s.receipts.length+1)
    assert.equal(last(s)?.end??start,r.from)
    s=restore(next)
  }
  assert.ok(s.result)
  assert.equal(s.receipts.length,s.serial)
  assert.equal(s.receipts[0].from,start)
  assert.equal(s.receipts.at(-1).end,s.logs.length)
  for(const i of s.order)assert.deepEqual(view(s,i).receipts,s.receipts)
  const bytes=Buffer.byteLength(JSON.stringify(s.receipts))
  assert.ok(bytes<300*s.serial,'平均回执过大 '+bytes/s.serial)
})
