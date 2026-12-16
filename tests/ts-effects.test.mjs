import test from 'node:test'
import assert from 'node:assert/strict'
import {create,play,view} from '../games/twilight.mjs'
import {effectInfo} from '../ui/ts-effects.js'

const move=(s,p,value,extra={})=>play(s,p,{serial:s.serial,value,...extra})
function start(){
  let s=create()
  s.hands=[[8,7,46,40,42,1],[106,25,22,34,20,4]]
  s=move(s,0,'poland',{count:6})
  s=move(s,1,'canada',{count:2})
  s=move(s,1,'westgermany',{count:5})
  return move(move(s,0,8),1,106)
}
test('每种持续状态均有摘要和期限，依当前阵营、叠加次数和跨回合状态变化',()=>{
  const ids=[9,16,17,21,23,25,27,31,35,40,41,42,43,44,49,50,51,55,59,60,65,68,69,73,82,83,86,87,93,94,96,97,98,106,109,110]
  for(const id of ids){
    const [summary,duration]=effectInfo(id,{31:0,40:0,49:1,69:0,94:'as'})
    assert.ok(summary&&duration&&!(summary+duration).includes('undefined'),String(id))
  }
  assert.match(effectInfo(31,{31:0,purgeBySeat:[1,2]})[0],/苏联 −1，美国 −2/)
  assert.match(effectInfo(40,{40:0})[0],/古巴/)
  assert.match(effectInfo(40,{40:1})[0],/土耳其/)
  assert.match(effectInfo(86,{oil:true,86:true})[0],/第 8 轮/)
  assert.doesNotMatch(effectInfo(86,{oil:true})[0],/第 8 轮/)
})
test('北美防空同一时点向两方显示不同提示，重连保留，完成或跳过后清除',()=>{
  const s=start()
  assert.deepEqual(view(s,1).effectHints,{})
  const pending=move(move(s,0,'event:46'),0,2)
  const restored=JSON.parse(JSON.stringify(pending))
  assert.match(view(restored,1).effectHints[106],/可加 1 点/)
  assert.match(view(restored,0).effectHints[106],/美国选择中/)
  for(const value of ['stop','uk']){
    const done=move(restored,1,value)
    assert.equal(view(done,1).effectHints[106],undefined)
    assert.ok(done.log.some(l=>l.includes('触发《北美防空司令部》')))
  }
  s.defcon=2
  assert.equal(view(move(move(s,0,'event:46'),0,2),1).effectHints[106],undefined)
  s.defcon=5
  s.inf.canada=[0,0]
  assert.equal(view(move(move(s,0,'event:46'),0,2),1).effectHints[106],undefined)
})
test('政变和行动点提示仅对选择者可见，收回后消失',()=>{
  const s=start()
  Object.assign(s.flags,{43:true,51:true})
  const draft=move(s,0,'ops:7',{operation:'coup'})
  assert.match(view(draft,0).effectHints[43],/掷骰/)
  assert.match(view(draft,0).effectHints[51],/行动点/)
  assert.deepEqual(view(draft,1),view(s,1))
  assert.deepEqual(view(move(draft,0,'retract'),0).effectHints,{})
})
test('穿梭外交仅在实际需要美方选择时提醒，泥潭取消旧效果并提示脱困',()=>{
  let s=start()
  s.flags[73]=true
  s.inf.india=[5,0]
  s.inf.pakistan=[5,0]
  const score=move(s,0,'score:1')
  assert.match(view(score,1).effectHints[73],/战场国/)
  assert.equal(view(move(score,1,'india'),1).effectHints[73],undefined)
  s=move(start(),0,'event:42')
  assert.equal(view(s,1).flags[106],undefined)
  assert.match(view(s,1).effectHints[42],/脱困/)
})
test('自动触发的封锁与奖励在公开结算标明来源，不改变胜利点计算',()=>{
  const s=start()
  s.flags[83]=true
  const blocked=move(s,0,'event:7')
  assert.ok(blocked.log.includes('触发《铁娘子》 · 《社会主义政府》事件未生效'))
  const actions=move(s,0,'ops:7')
  const us=move(actions,0,'stop')
  us.flags[50]=true
  const after=move(us,1,'event:25')
  assert.equal(after.vp,us.vp-3)
  assert.ok(after.log.some(line=>line.startsWith('触发《我们将埋葬你们》 · 苏联 +3 VP')))
})
