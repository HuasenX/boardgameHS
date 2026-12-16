import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters} from '../ui/learn-twilight-cards.js'
import {breakdown,control,countries,ids,status} from '../games/ts-map.mjs'
import {cards} from '../games/ts-cards.mjs'
import {scoreChange,relatedTerms} from '../ui/learn-ts-reference.js'

function example(id){
  const chapter=chapters[id-1]
  const state=chapter.start()
  const {s:after}=chapter.example.reduce(chapter.play,state)
  const {rule,details}=chapter.steps.find(step=>step.target==='[data-ack]')
  return {before:state.s,after,rule,details}
}

test('每张练习牌都有对应的实例、原牌条件与可展开说明',()=>{
  const results=new Set()
  assert.equal(chapters.length,110)
  for(const [i,c] of chapters.entries()){
    const ack=c.steps.find(step=>step.target==='[data-ack]')
    assert.ok(ack?.rule&&ack.details.includes(cards[i+1].text),c.title)
    assert.equal(c.steps.find(step=>step.submit).details,ack.details)
    assert.ok(!results.has(ack.rule),c.title)
    results.add(ack.rule)
  }
})

test('七张计分牌核对控国、战场国、两方得分与净变化',()=>{
  for(const [id,count,bg,points] of [
    [1,[2,3],[1,2],[4,9]], [2,[3,4],[2,2],[5,5]], [3,[1,1],[1,1],[4,4]],
    [37,[0,4],[0,2],[0,5]], [38,[1,1],[0,1],[1,2]], [79,[1,0],[1,0],[2,0]], [81,[0,1],[0,1],[0,3]]
  ]){
    const {before,after,rule}=example(id)
    const score=breakdown(before,cards[id].scoring)
    assert.deepEqual(score.count,count)
    assert.deepEqual(score.bg,bg)
    assert.deepEqual(score.points,points)
    assert.equal(after.vp-before.vp,points[1]-points[0])
    for(const n of points)assert.ok(rule.includes(n+' 分'),rule)
  }
})

test('战争逐个检查邻国、本国修正、胜负、军事行动和影响力转移',()=>{
  for(const [id,place,penalty] of [[11,'southkorea',1],[13,'israel',1],[24,'india',0],[36,'mexico',1],[102,'iran',0]]){
    const {before,after,rule,details}=example(id)
    const adjacent=countries[place].links.filter(k=>control(before,k)===1)
    assert.equal(adjacent.length+Number(id===13&&control(before,place)===1),penalty)
    assert.ok(rule.includes('5－'+penalty+'＝'+(5-penalty)))
    assert.ok(details.includes('至少 '+(id===36?3:4)))
    assert.equal(before.vp-after.vp,id===36?1:2)
    assert.equal(after.mil[0],id===36?3:2)
    assert.deepEqual(after.inf[place],[before.inf[place][0]+before.inf[place][1],0])
  }
})

test('首脑峰会、厨房辩论、战争游戏与事件政变逐项核对',()=>{
  const summit=example(45)
  const regions=['eu','as','af','ca','sa','me']
  assert.deepEqual(regions.filter(k=>status(summit.before,k)[1]>=2),['as','ca'])
  assert.equal(summit.after.defcon,4)
  const debate=example(48)
  assert.deepEqual([0,1].map(p=>ids.filter(k=>countries[k].bg&&control(debate.before,k)===p).length),[6,8])
  const end=example(100)
  assert.deepEqual([end.before.defcon,end.before.vp,end.after.vp,end.after.result.winner],[2,-10,-4,0])
  for(const [id,place,inf] of [[47,'mexico',[3,0]],[96,'france',[0,4]],[107,'nicaragua',[5,0]],[107,'haiti',[5,0]]]){
    const {after,rule}=example(id)
    const value=5+cards[id].ops-2*countries[place].stability
    assert.ok(rule.includes('5＋'+cards[id].ops+'－2×'+countries[place].stability+'＝'+value))
    assert.deepEqual(after.inf[place],inf)
    assert.deepEqual(after.mil,id===107?[5,0]:[0,0])
    assert.equal(after.defcon,id===107?5:4)
  }
})

test('查术语能直接找到控制和政变公式，演练分数逐一从公开回执推导',()=>{
  assert.ok(relatedTerms({text:'占领'}).some(([,body])=>body.includes('≥ 该国稳定度')))
  assert.ok(relatedTerms({text:'政变'}).some(([,body])=>body.includes('2 × 稳定度')))
  for(const c of chapters){
    const state=c.start(),room=c.room(c.example.reduce(c.play,state))
    const step=c.steps.find(s=>s.target==='[data-ack]')
    const r=room.view.receipts.findLast(item=>item.card===step.scoreCard&&item.number>room.tutorialRead)
    assert.ok(r,c.title)
    if(r.vp===r.afterVP)assert.equal(scoreChange(r),'')
    else {
      assert.ok(scoreChange(r).includes('净得 '+Math.abs(r.afterVP-r.vp)+' 分'),c.title)
      assert.ok(scoreChange(r).includes('= '+Math.abs(r.afterVP)+'。'),c.title)
    }
  }
  assert.match(scoreChange({vp:1,afterVP:6}),/1 \+ 5 = 6/)
  assert.match(scoreChange({vp:1,afterVP:-1}),/2 − 1 = 1。现在苏联领先/)
})
