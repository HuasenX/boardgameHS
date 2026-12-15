import test from 'node:test'
import assert from 'node:assert/strict'
import {create,view,play} from '../games/twilight.mjs'

// GMT Deluxe, Example of Play, Withers vs Mecay. Values in the book are
// US/USSR. Here the seat order is USSR, US. Tests alone control randomness.
test('豪华版示例对局 · 从部署到前三回合的 36 次行动及计分',t=>{
  let s=create({optional:false})
  const original=[...s.deck,...s.hands.flat()].sort((a,b)=>a-b)
  const random=[]
  let enteringMidWar=false
  t.mock.method(crypto,'getRandomValues',a=>{
    if(enteringMidWar&&!random.length){a[0]=0;return a}
    assert.ok(random.length,'示例中未安排的随机抽取')
    a[0]=random.shift()
    return a
  })
  function step(p,...moves){
    for(const value of moves){
      assert.ok(view(s,p).options.some(o=>o.value===value),
        `T${s.turn} AR${s.ar} P${p} ${value} · ${s.wait?.prompt} · ${s.log.slice(-2)}`)
      s=play(JSON.parse(JSON.stringify(s)),p,{serial:s.serial,value})
    }
  }
  const red=(...moves)=>step(0,...moves)
  const blue=(...moves)=>step(1,...moves)
  const dice=(...rolls)=>random.push(...rolls.map(n=>n-1))
  function check(turn,vp,defcon){
    assert.deepEqual([s.turn,s.vp,s.defcon],[turn,vp,defcon])
    assert.deepEqual(random,[])
    if(turn<=3)assert.deepEqual([...s.hands.flat(),...s.deck,...s.discard,...s.removed].sort((a,b)=>a-b),original)
  }
  // Supply a possible deal. Unplayed held cards are not listed in the book.
  s.hands=[[20,21,33,14,16,19,17,31],[3,35,25,32,8,2,11,26]]
  s.deck=[13,24,1,5,30,12,4,7,18,22,29,28,103,27,23,9,10,34,15].reverse()
  red('poland','poland','poland','poland','eastgermany','yugoslavia')
  blue('westgermany','westgermany','italy','italy','italy','italy','france')
  // The introduction says four bid points but its setup lists five. Use
  // the printed starting positions. This is not a change to standard setup.
  s.inf.iran[1]++
  s.inf.france[1]+=2
  s.inf.westgermany[1]+=2
  check(1,0,5)
  red(20)
  dice(4,3) // Olympics: only the Soviet victory is specified.
  blue(3,'enter')
  check(1,2,5)
  dice(6)
  red('before:21','coup','iran')
  assert.deepEqual(s.inf.iran,[4,0])
  assert.ok(s.discard.includes(21))
  blue('ops:35','influence','malaysia','colombia')
  red('event:33','finland','yugoslavia','iran','iran','chile','venezuela','thailand','malaysia')
  dice(1)
  blue('ops:25','coup','thailand')
  red('ops:14','influence','thailand','venezuela','afghanistan')
  dice(1)
  blue('event:32',8,'coup','venezuela')
  check(1,2,2)
  assert.deepEqual(s.mil,[4,5])
  red('ops:16','influence','brazil','argentina','indonesia')
  blue('score:2')
  check(1,7,2)
  red('before:19','influence','thailand')
  dice(1)
  blue('before:11','influence','southkorea','southkorea')
  // Initial 1 plus 2 from Korean War. The example's parenthesis omits 1.
  assert.deepEqual(s.inf.southkorea,[0,3])
  red('ops:17','influence','afghanistan','pakistan','pakistan')
  blue('ops:26','influence','jordan')
  check(2,7,3)
  red(31)
  blue(24)
  dice(5)
  blue('pakistan')
  assert.deepEqual(s.inf.pakistan,[2,0])
  dice(5)
  red('ops:13','coup','panama')
  blue('ops:5','influence','saudiarabia','saudiarabia')
  red('score:1')
  check(2,1,2)
  blue('before:12','influence','saudiarabia')
  red('event:30','burma','angola','nigeria','algeria')
  dice(1,3)
  blue('space:7')
  red('space:4')
  assert.deepEqual(s.space,[1,1])
  blue('ops:22','influence','southafrica')
  red('ops:18','influence','lebanon')
  blue('before:28')
  red('france','france','uk','uk')
  blue('influence','france','france')
  red('before:29')
  blue('romania','poland','eastgermany')
  red('influence','eastgermany','iraq','iraq')
  blue('ops:27','influence','france','france')
  // Program the actual Fisher-Yates reshuffle using only existing discards.
  const pile=[...s.discard,27]
  const top=[30,27,7,2,1,20,21,13,5,32]
  for(let i=pile.length-1;i>0;i--){
    const j=i>=pile.length-top.length?pile.indexOf(top[pile.length-1-i]):i
    assert.ok(j>=0&&j<=i)
    random.push(j)
    ;[pile[i],pile[j]]=[pile[j],pile[i]]
  }
  blue('southafrica')
  check(3,2,3)
  red(30)
  blue(23,'france','westgermany','uk','spain','greece','turkey','benelux')
  red('algeria','zaire','southafrica','malaysia')
  dice(5)
  red('before:103','coup','saudiarabia')
  check(3,3,2)
  blue('ops:27','influence','saudiarabia','egypt','egypt','greece')
  red('event:9')
  blue('score:2')
  check(3,8,2)
  red('ops:7','influence','burma','malaysia','laos','laos')
  blue('ops:20','influence','israel','israel')
  red('score:1')
  check(3,2,2)
  dice(6) // The example specifies a guaranteed failure, even on a six.
  blue('after:13','influence','israel','jordan')
  assert.deepEqual(s.inf.israel,[0,4])
  red('before:21','influence','syria','brazil','chile','chile')
  assert.equal(s.flags[21],true)
  blue('event:32',10,'influence','libya')
  red('ops:34','influence','argentina','costarica','costarica','costarica')
  blue('before:15','coup')
  assert.deepEqual(s.inf.egypt,[2,1])
  dice(5)
  // Mid War cards enter the draw pile after the last action.
  enteringMidWar=true
  blue('costarica')
  assert.deepEqual(s.inf.costarica,[3,0])
  check(4,1,3)
  assert.deepEqual(s.hands.map(h=>h.length),[9,9])
  assert.equal(s.log.filter(line=>line.includes(' · 行动轮 ')).length,36)
})
