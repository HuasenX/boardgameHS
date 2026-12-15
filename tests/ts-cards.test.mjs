import {test} from 'node:test'
import assert from 'node:assert/strict'
import { cards } from '../games/ts-cards.mjs'

const deck = Object.values(cards)
test('Deluxe 牌组的编号、牌名、文字与交叉引用',()=>{
  assert.deepEqual(deck.map(c=>c.id),Array.from({length:110},(_,i)=>i+1))
  const names=new Set(deck.map(c=>c.name))
  assert.equal(names.size,110)
  assert.equal(new Set(deck.map(c=>c.en)).size,110)
  for(const c of deck){
    assert.equal(c,cards[c.id])
    assert.match(c.name,/\p{Script=Han}/u)
    assert.match(c.en,/[a-z]/i)
    assert.match(c.text,/\p{Script=Han}/u)
    for(const [,name] of c.text.matchAll(/《([^》]+)》/g)) assert.ok(names.has(name),name)
    assert.equal(typeof c.star,'boolean')
    assert.equal(c.era,c.id<36||c.id>=103&&c.id<107?1:c.id<82||[107,108].includes(c.id)?2:3)
  }
  assert.equal(cards[98].en,'Aldrich Ames Remix')
  assert.equal(cards[103].en,'Defectors')
})
test('各时期阵营、行动点、一次性牌数量与来源一致',()=>{
  for(const [era,sides,ops,stars] of [
    [1,[15,14,10],[3,7,12,11,6],21],
    [2,[15,18,15],[4,7,18,15,4],28],
    [3,[10,10,3],[0,0,10,10,3],21],
  ]){
    const subset=deck.filter(c=>c.era===era)
    assert.deepEqual([0,1,null].map(p=>subset.filter(c=>c.side===p).length),sides)
    assert.deepEqual([0,1,2,3,4].map(n=>subset.filter(c=>c.ops===n).length),ops)
    assert.equal(subset.filter(c=>c.star).length,stars)
  }
})
test('仅七张计分牌为零行动点，东南亚计分为一次性',()=>{
  const scoring={1:'as',2:'eu',3:'me',37:'ca',38:'sea',79:'af',81:'sa'}
  for(const c of deck){
    assert.equal(c.scoring,scoring[c.id]??null)
    assert.equal(c.ops===0,!!c.scoring)
    if(c.scoring){
      assert.equal(c.side,null)
      assert.equal(c.star,c.id===38)
    }
  }
  assert.equal(cards[6].ops,4)
  assert.equal(cards[6].side,null)
})
