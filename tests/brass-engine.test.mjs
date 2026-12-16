import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,legal,play,tally,view,logs,bot,price} from '../games/brass.mjs'
import {income,deck,tiles,edges} from '../games/brass-data.mjs'
import {packet,cursor,unpack} from '../ui/room-sync.js'

function table(playerCount=2){
  const s=create({playerCount})
  s.order.sort()
  s.turn=0
  return s
}
function action(s,kind,discards){
  const choice=legal(s).findIndex(p=>p.kind===kind)
  assert.notEqual(choice,-1,kind)
  return {choice,serial:s.serial,discards:discards??(s.phase==='act'?s.players[s.turn].hand.slice(0,kind==='scout'?3:1):[])}
}
const act=(s,kind,discards)=>play(s,s.turn,action(s,kind,discards))
const place=(s,key,owner,type,level,flipped=true,qty=0)=>{
  const index=tiles[type].findIndex(t=>t.level===level)
  s.buildings[key]={owner,type,index,flipped,qty}
}
function last(s,era){
  s.turn=0
  s.era=era
  s.round=s.rounds
  s.remaining=1
  s.deck=[]
  for(const p of s.players)p.hand=[]
  s.players[s.turn].hand=['beer']
  s.order=[1,0]
}
test('两个时代对应人数的轮数、暗弃、补手、无额外收入及和局',()=>{
  for(const count of [2,3,4]){
    let s=table(count)
    const n=12-count
    assert.equal(s.deck.length,deck(count).length-9*count)
    assert.equal(price(s,'coal'),1)
    assert.equal(price(s,'iron'),2)
    assert.ok(s.players.every(p=>p.discard.length===1&&p.top===null&&p.hand.length===8&&p.money===17&&income(p.pos)===0))
    for(const era of ['canal','rail']){
      if(era==='rail'){
        assert.equal(s.deck.length,deck(count).length-8*count)
        assert.ok(s.players.every(p=>!p.discard.length&&p.hand.length===8&&p.top===null))
      }
      for(let round=1;round<=n;round++){
        for(let i=0;i<count;i++){
          for(let j=era==='canal'&&round===1?1:2;j>0;j--){
            assert.deepEqual([s.era,s.round,s.turn,s.remaining],[era,round,i,j])
            s=act(s,'pass')
          }
        }
      }
    }
    assert.equal(s.serial,(4*n-1)*count)
    assert.equal(s.settlements.length,2)
    assert.deepEqual(s.result.winners,s.order)
    assert.equal(s.result.winner,null)
    assert.equal(s.turn,null)
    assert.ok(s.players.every(p=>p.hand.length===0))
    assert.deepEqual(s.players.flatMap(p=>p.discard).sort(),deck(count).sort())
  }
})
test('探查弃三换二、手中有万能牌不可再探查、万能牌不入弃牌堆',()=>{
  let s=table()
  s.round=2
  s.remaining=2
  s=act(s,'scout')
  assert.equal(s.players[0].hand.length,7)
  assert.equal(s.players[0].discard.length,4)
  assert.deepEqual(s.players[0].hand.slice(-2),['wildIndustry','wildCity'])
  assert.ok(!legal(s).some(x=>x.kind==='scout'))
  const top=s.players[0].top
  s=act(s,'pass',['wildIndustry'])
  assert.equal(s.players[0].discard.length,4)
  assert.equal(s.players[0].top,top)
  assert.equal(s.players[0].hand.length,8)
})
test('贷款降低三个等级至最高格，支出而非现金决定顺序，同支出保持原序',()=>{
  let s=table(3)
  s.players[0].pos=33
  s=act(s,'loan')
  assert.equal(s.players[0].money,47)
  assert.equal(s.players[0].pos,26)
  assert.equal(s.players[0].spent,0)
  s.players[1].pos=2
  assert.ok(!legal(s).some(p=>p.kind==='loan'))
  s=act(s,'pass')
  s.players[0].spent=3;s.players[1].spent=1;s.players[2].spent=1
  s=act(s,'pass')
  assert.deepEqual(s.order,[1,2,0])
  assert.equal(s.turn,1)
  assert.equal(s.players[0].money,55)
  assert.equal(s.players[1].money,9)
  assert.ok(!s.players.some(p=>p.spent))
})
test('负收入需逐块变卖，拿够立即停止；无力付清最多扣至零分',()=>{
  let s=table()
  s.players[0].pos=6;s.players[0].money=0
  s.players[1].pos=0;s.players[1].money=1;s.players[1].vp=2
  place(s,'cannock:1',0,'coal',1)
  place(s,'burton:1',0,'beer',1)
  place(s,'stoke:1',0,'pottery',1)
  s=act(act(s,'pass'),'pass')
  assert.equal(s.phase,'liquidate')
  assert.equal(s.players[0].money,-4)
  assert.equal(s.turn,0)
  const choice=legal(s).findIndex(p=>p.slot==='stoke:1')
  s=play(s,0,{choice,serial:s.serial,discards:[]})
  assert.equal(s.phase,'act')
  assert.equal(s.round,2)
  assert.equal(s.players[0].money,4)
  assert.equal(Object.keys(s.buildings).length,2)
  assert.equal(s.players[1].vp,0)
  assert.equal(s.players[1].money,0)
})
test('同一次出售可以连卖两家，补充出售不弃牌，能够主动结束',()=>{
  let s=table()
  s.era='rail';s.remaining=2
  s.merchants=[{city:'gloucester',types:['cotton'],beer:1}]
  place(s,'worcester:0',0,'cotton',2,false)
  place(s,'worcester:1',0,'cotton',2,false)
  place(s,'north:0',0,'beer',2,false,2)
  s.links[edges.findIndex(e=>e.a==='worcester'&&e.b==='gloucester')]=1
  s=act(s,'sell')
  assert.equal(s.phase,'sell')
  assert.equal(s.remaining,2)
  const done=act(s,'done')
  assert.equal(done.phase,'act')
  assert.equal(done.remaining,1)
  assert.equal(done.players[0].hand.length,7)
  s=act(s,'sell')
  assert.equal(s.phase,'act')
  assert.equal(s.remaining,1)
  assert.equal(s.players[0].hand.length,7)
  assert.equal(s.players[0].discard.length,2)
  assert.ok(s.buildings['worcester:0'].flipped&&s.buildings['worcester:1'].flipped)
})
test('南农场计入三端线路，商人空位有两个图标，未翻面不计分；运河结束清场并补酒',()=>{
  let s=table()
  last(s,'canal')
  place(s,'worcester:0',0,'cotton',2)
  place(s,'kidderminster:0',1,'coal',1)
  place(s,'south:0',1,'beer',1)
  place(s,'burton:1',0,'beer',2,false,1)
  s.links[edges.findIndex(e=>e.c==='south')]=0
  s.links[edges.findIndex(e=>e.b==='gloucester'&&e.a==='worcester')]=1
  for(const m of s.merchants)m.beer=0
  assert.deepEqual(tally(s).map(r=>[r.network,r.industry]),[[6,5],[4,5]])
  s.players[0].pos=11
  s=act(s,'pass')
  assert.equal(s.players[0].money,18)
  assert.equal(s.era,'rail')
  assert.equal(s.remaining,2)
  assert.equal(s.players[0].vp,11)
  assert.deepEqual(s.links,{})
  assert.deepEqual(Object.keys(s.buildings),['worcester:0','burton:1'])
  assert.ok(s.merchants.every(m=>m.beer===Number(m.types.length>0)))
  last(s,'rail')
  s=act(s,'pass')
  assert.equal(s.players[0].vp,16)
  assert.equal(s.players[0].money,18)
  assert.equal(s.result.winner,0)
})
test('铁路末轮不发工资，按胜利点、收入等级、现金逐项破同分',()=>{
  const s=table()
  last(s,'rail')
  s.players[1].money=35
  s.players[0].pos=11
  assert.equal(act(s,'pass').result.winner,0)
  s.players[1].pos=12
  assert.equal(act(s,'pass').result.winner,1)
  s.players[0].vp=1
  assert.equal(act(s,'pass').result.winner,0)
})
test('服务端拒绝过期、越权、伪造手牌与动作索引，私牌和暗弃不会外泄',()=>{
  const s=table()
  const p=s.players[0]
  const snapshot=JSON.stringify(s)
  assert.throws(()=>play(s,1,action(s,'pass')))
  assert.throws(()=>play(s,0,{...action(s,'pass'),serial:9}))
  assert.throws(()=>play(s,0,{...action(s,'pass'),choice:123456}))
  assert.throws(()=>play(s,0,action(s,'scout',[p.hand[0],'wildCity','wildCity'])))
  assert.equal(JSON.stringify(s),snapshot)
  const v=view(s,1)
  assert.equal(v.players[0].hand,8)
  assert.equal(v.players[0].discard,1)
  assert.equal(v.players[0].top,null)
  assert.equal(v.deck,22)
  assert.deepEqual(legal(v),[])
})
test('完整 4 人存档逐步重连，日志只发差量并防止串桌拼接',async()=>{
  let s=table(4)
  const project=()=>({id:'TEST01',createdAt:1,game:'brass',seat:0,status:s.result?'finished':'playing',version:s.serial+1,view:view(s,0),logs:logs(s)})
  let before=project()
  while(!s.result&&s.serial<200){
    const a=bot(s,s.turn)
    const restored=JSON.parse(JSON.stringify(s))
    assert.deepEqual(legal(view(restored,s.turn)),legal(restored))
    s=play(restored,s.turn,a)
    const after=project()
    const delta=await packet(after,await cursor(before))
    assert.equal(delta.prefix.length,before.logs.length)
    assert.deepEqual(unpack(delta,before),after)
    assert.throws(()=>unpack(delta,{...before,id:'OTHER'}))
    before=after
  }
  assert.ok(s.result)
  assert.deepEqual(s.players.flatMap(p=>p.discard).sort(),deck(4).sort())
})
