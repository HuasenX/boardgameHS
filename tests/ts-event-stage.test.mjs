import test from 'node:test'
import assert from 'node:assert/strict'
import {create,play,logs,view} from '../games/twilight.mjs'

const move=(s,p,value,extra={})=>play(s,p,{serial:s.serial,value,...extra})
const resume=s=>JSON.parse(JSON.stringify(s))
function firstAction(card){
  let s=create()
  s.hands=[[8,card,7,31],[18,20,23]]
  s=move(s,0,'romania')
  s=move(s,0,'poland',{count:5})
  s=move(s,1,'italy',{count:7})
  s=move(s,0,8)
  return move(s,1,18)
}

test('独立的共产党：对方公开选择和影响变化先于出牌方的行动，重连保留同一段',()=>{
  const w=move(firstAction(22),0,'before:22')
  assert.equal(view(w,0).resolving.eventResult,undefined)
  assert.equal(view(w,0).retract,null)
  const s=move(resume(w),1,'romania')
  const v=view(resume(s),0)
  const r=v.resolving.eventResult
  assert.equal(r.actor,1)
  assert.equal(r.card,22)
  assert.equal(r.serial,w.serial)
  assert.deepEqual(r.choices,[{seat:1,country:'romania',name:'罗马尼亚',count:1}])
  assert.deepEqual(logs(s,0).slice(r.from,r.until),['结算《独立的共产党》','罗马尼亚 · 美国影响力 0 → 1'])
  assert.deepEqual(view(s,1).resolving.eventResult,r)
  assert.equal(v.opsPower,2)
  assert.equal(v.opsUsed,0)
  assert.ok(v.options.some(o=>o.value==='influence'))
  const placed=move(move(s,0,'influence'),0,'poland')
  assert.equal(view(placed,0).opsUsed,1)
  const done=move(placed,0,'stop')
  const final=view(done,0).receipts.at(-1)
  assert.deepEqual(final.eventResult,r)
  assert.equal(final.number,v.receipts.length+1)
  assert.match(logs(done,0)[r.until],/波兰/)
  assert.ok(final.until>r.until)
  // Older rooms may already have been saved at this exact handoff.
  const old=resume(s)
  delete old.resolving.eventResult
  const oldResult=view(old,0).resolving.eventResult
  assert.equal(oldResult.until,r.until)
  assert.deepEqual(view(move(old,0,'influence'),0).resolving.eventResult,oldResult)
})

test('自动事件仍可私下收回，重打同一张牌有不同的分段标识',()=>{
  const start=firstAction(27)
  const auto=move(start,0,'before:27')
  const first=view(auto,0).resolving.eventResult
  assert.match(logs(auto,0).slice(first.from,first.until).join(' '),/日本/)
  assert.deepEqual(view(auto,1),view(start,1))
  assert.deepEqual(logs(auto,1),logs(start,1))
  const restored=move(auto,0,'retract')
  assert.equal(view(restored,0).resolving,null)
  const replay=view(move(restored,0,'before:27'),0).resolving.eventResult
  assert.notEqual(replay.serial,first.serial)
})

test('事件内的免费行动结束后再结算，不向结算记录写入归还的隐藏手牌',()=>{
  const w=move(firstAction(67),0,'before:67')
  const free=move(w,1,'done')
  assert.equal(view(free,0).resolving.eventResult,undefined)
  const allocated=move(move(free,1,'influence'),1,'italy')
  const s=move(allocated,1,'stop')
  const r=view(s,0).resolving.eventResult
  assert.deepEqual(r.choices,[{seat:1,country:'italy',name:'意大利',count:1}])
  assert.equal(r.actor,1)
  assert.match(logs(s,0).slice(r.from,r.until).join(' '),/归还抽中的牌.*意大利/)
  assert.doesNotMatch(JSON.stringify(r),/drawn|hand|deck/)
  assert.equal(s.wait.seat,0)
})

test('撤回的国家不进入事件结算，保留实际完成的多点选择',()=>{
  let s=move(firstAction(74),0,'before:74')
  s=move(s,1,'syria')
  s=move(resume(s),1,'undo')
  s=move(s,1,'cuba',{count:2})
  s=move(s,1,'northkorea',{count:2})
  const r=view(s,0).resolving.eventResult
  assert.deepEqual(r.choices.map(o=>[o.country,o.count]),[['cuba',2],['northkorea',2]])
  assert.doesNotMatch(logs(s,0).slice(r.from,r.until).join(' '),/叙利亚/)
})

test('从手牌直接选择行动保持与分两步操作相同的合法目标、私密草稿和收回能力',()=>{
  const s=firstAction(22)
  for(const value of ['ops:7','after:22']){
    const modes=view(s,0).options.find(o=>o.value===value).operations
    assert.deepEqual(modes,['influence','coup','realign'])
    for(const operation of modes){
      const v=move(s,0,value,{operation})
      const separate=move(move(s,0,value),0,operation)
      assert.equal(v.serial,s.serial+1)
      assert.deepEqual(view(v,0).options,view(separate,0).options)
      assert.deepEqual(view(v,1),view(s,1))
      assert.deepEqual(move(v,0,'retract').hands,s.hands)
      assert.deepEqual(view(move(v,0,'back'),0).options,view(move(s,0,value),0).options)
    }
  }
  for(const value of ['before:22','event:7','space:7'])assert.throws(()=>move(s,0,value,{operation:'coup'}))
  for(const operation of [null,'stop','back',{},'unknown'])assert.throws(()=>move(s,0,'ops:7',{operation}))
  for(const a of Object.values(s.inf))a[1]=0
  assert.deepEqual(view(s,0).options.find(o=>o.value==='ops:7').operations,['influence'])
  assert.throws(()=>move(s,0,'ops:7',{operation:'coup'}))
})

test('政变预览与投骰采用相同的数值修正及核危机限制',()=>{
  const s=firstAction(22)
  s.flags[69]=0
  s.flags[43]=true
  s.defcon=2
  s.inf.mexico=[0,2]
  const action=move(s,0,'ops:7',{operation:'coup'})
  const preview=id=>view(action,0).options.find(o=>o.country===id).coupPreview
  assert.deepEqual(preview('mexico'),{power:3,modifier:0,defconDrop:true,fatal:true})
  assert.deepEqual(preview('panama'),{power:3,modifier:0,defconDrop:true,fatal:true})
  assert.deepEqual(preview('southafrica'),{power:3,modifier:-1,defconDrop:true,fatal:true})
  const done=move(action,0,'mexico')
  assert.equal(done.result.winner,1)
  assert.match(logs(done,0).join(' '),/墨西哥政变 · 掷骰 [1-6]，行动 3，修正 0/)
})

test('公开事件分支也显示在结算中，包括南非动乱与切尔诺贝利',()=>{
  const region=move(move(firstAction(94),0,'before:94'),1,'eu')
  assert.deepEqual(view(region,0).resolving.eventResult.choices,[{seat:1,branch:true,name:'欧洲'}])
  let s=firstAction(22)
  s.hands[1].push(53)
  s=move(move(s,0,'ops:7'),0,'stop')
  s=move(move(s,1,'before:53'),0,'split')
  s=move(s,0,'angola',{count:2})
  const choices=view(s,1).resolving.eventResult.choices
  assert.match(choices[0].name,/南非增加 1 点/)
  assert.equal(choices[1].country,'angola')
})
