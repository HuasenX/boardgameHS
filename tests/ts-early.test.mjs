import test from 'node:test'
import assert from 'node:assert/strict'
import { event } from '../games/ts-early.mjs'
import { countries, ids, control } from '../games/ts-map.mjs'
import { cards } from '../games/ts-cards.mjs'

function table() {
  const s = {
    inf: Object.fromEntries(ids.map(id => [id,[0,0]])),
    hands:[[],[]], discard:[], flags:{}, vp:0, defcon:5, active:0, turn:1,
    revealed:[false,false], mil:[0,0], space:[0,0]
  }
  const queue = [], rolls = [], log = []
  const h = {
    ask(p,prompt,options) {
      assert.ok(options.length, prompt)
      const values = options.map(o => o.value)
      assert.equal(new Set(values).size,values.length)
      return {p,prompt,values}
    },
    log:message => log.push(message),
    roll() { assert.ok(rolls.length > 0); return rolls.shift() },
    rand:() => 0,
    ops:(p,id,base) => base??cards[id].ops,
    mil(p,n) { s.mil[p] = Math.min(5,s.mil[p]+n) },
    vp(p,n) { s.vp += p ? n : -n },
    defcon(n) { s.defcon = n },
    space(p) { s.space[p]++ },
    add(p,id,n) { s.inf[id][p] = Math.max(0,s.inf[id][p]+n) },
    free(p,n) { queue.push(['free',p,n]) },
    trigger(id,p) { queue.push(['event',id,p]) },
    discard(p,id) {
      const i = s.hands[p].indexOf(id)
      assert.notEqual(i,-1)
      s.hands[p].splice(i,1)
      s.discard.push(id)
    }
  }
  function play(id, choices=[], actor=0, headline=false) {
    let e = {id,actor,p:cards[id].side ?? actor,headline}
    let q = event(s,e,h)
    for (const value of choices) {
      assert.ok(q?.values.includes(value),String(id) + ' unexpected choice: ' + value)
      // Simulate room restore at every choice boundary.
      e = JSON.parse(JSON.stringify(e))
      q = event(s,e,h,value)
    }
    return q
  }
  return {s,h,play,queue,rolls,log}
}

test('Duck and Cover and Nuclear Test Ban use different DEFCON timing', () => {
  const {s,play} = table()
  play(4)
  assert.deepEqual([s.defcon,s.vp],[4,1])
  play(34)
  assert.deepEqual([s.defcon,s.vp],[5,-1])
  s.defcon = 2
  play(4)
  assert.deepEqual([s.defcon,s.vp],[1,-1])
})

test('Five Year Plan discards scoring and neutral cards, queues only US events, never discards China', () => {
  const {s,play,queue} = table()
  s.hands[0] = [1,20,8,26,6]
  for (let i=0;i<5;i++) play(5)
  assert.deepEqual(s.discard,[1,20,8])
  assert.deepEqual(queue,[['event',26,0]])
  assert.deepEqual(s.hands[0],[6])
})

test('Socialist Governments and Suez respect per-country caps and shortage', () => {
  const {s,play} = table()
  s.inf.france[1] = 4
  s.inf.uk[1] = 2
  const next = play(7,['france','france'])
  assert.deepEqual(next.values,['uk'])
  assert.equal(play(28,['uk','uk','france','france']),undefined)
  s.flags[83] = true
  assert.equal(play(7),false)
  assert.deepEqual(s.inf.uk,[0,0])
  assert.deepEqual(s.inf.france,[0,0])
})

test('Fidel, Romanian Abdication and Japan Pact add just sufficient control and preserve excess', () => {
  const {s,play} = table()
  s.inf.cuba = [8,4]
  s.inf.romania = [0,3]
  s.inf.japan = [2,1]
  play(8)
  play(12)
  play(27)
  assert.deepEqual(s.inf.cuba,[8,0])
  assert.deepEqual(s.inf.romania,[countries.romania.stability,0])
  assert.deepEqual(s.inf.japan,[2,2+countries.japan.stability])
  assert.equal(s.flags[27],true)
})

test('Blockade offers only eligible modified Ops and preserves West Germany on discard', () => {
  const {s,h,play} = table()
  s.inf.westgermany[1] = 4
  s.hands[1] = [4,6,7]
  h.ops = (_,id) => id === 4 ? 2 : 4
  const q = play(10)
  assert.equal(q.p,1)
  assert.deepEqual(q.values,[7,'lose'])
  play(10,[7])
  assert.equal(s.inf.westgermany[1],4)
  assert.deepEqual(s.discard,[7])
  play(10)
  assert.equal(s.inf.westgermany[1],0)
})

test('Korea, Israel and India wars apply control penalties, award military operations even on failure', () => {
  const {s,play,rolls} = table()
  s.inf.japan = [0,5]
  s.inf.southkorea = [1,3]
  rolls.push(4,5,4,6)
  play(11)
  assert.deepEqual(s.inf.southkorea,[1,3])
  assert.deepEqual(s.mil,[2,0])
  play(11)
  assert.deepEqual(s.inf.southkorea,[4,0])
  assert.equal(s.vp,-2)
  s.inf.israel = [0,6]
  play(13)
  assert.deepEqual(s.inf.israel,[0,6])
  s.flags[65] = true
  assert.equal(play(13),false)
  s.inf.india = [1,2]
  play(24,['india'],1)
  assert.deepEqual(s.inf.india,[0,3])
  assert.equal(s.vp,0)
  assert.deepEqual(s.mil,[5,2])
})

test('COMECON and Marshall Plan place in distinct eligible countries; Marshall Plan unlocks NATO', () => {
  const {s,play} = table()
  s.inf.poland[1] = 5
  s.inf.france[0] = 5
  assert.equal(play(21),false)
  const red = play(14)
  assert.ok(!red.values.includes('poland'))
  assert.equal(play(14,red.values.slice(0,4)),undefined)
  const blue = play(23)
  assert.ok(!blue.values.includes('france'))
  assert.equal(play(23,blue.values.slice(0,7)),undefined)
  assert.equal(play(21),undefined)
  assert.equal(s.flags[21],true)
  assert.equal(Object.values(s.inf).reduce((a,m) => a+m[1],0),12)
})

test('Warsaw Pact branch effects and multi-step persistence', () => {
  const {s,play} = table()
  assert.equal(play(16,['add','poland','poland','romania','romania','hungary']),undefined)
  assert.equal(control(s,'poland'),null)
  assert.equal(s.flags[16],true)
  play(21)
  assert.equal(s.flags[21],true)
  s.inf.hungary[1] = 7
  assert.equal(play(16,['remove','hungary']),undefined)
  assert.deepEqual(s.inf.hungary,[1,0])
})

test('Truman only targets uncontrolled Europe, Independent Reds equalizes, Unrest doubles in late war', () => {
  const {s,play} = table()
  s.inf.spain = [1,0]
  s.inf.france = [1,6]
  s.inf.poland = [5,0]
  s.inf.romania = [4,1]
  assert.deepEqual(play(19).values,['spain'])
  play(19,['spain'])
  assert.deepEqual(s.inf.spain,[0,0])
  play(22,['romania'])
  assert.deepEqual(s.inf.romania,[4,4])
  play(29,['poland','romania'])
  assert.deepEqual(s.inf.poland,[4,0])
  s.turn = 8
  play(29,['poland','romania'])
  assert.deepEqual(s.inf.romania,[1,4])
})

test('Olympics rerolls ties; boycott uses sponsor and respects DEFCON loss', () => {
  const {s,play,rolls,queue} = table()
  rolls.push(1,3,2,6)
  play(20,['enter'])
  assert.equal(s.vp,2)
  play(20,['boycott'],1)
  assert.equal(s.defcon,4)
  assert.deepEqual(queue,[['free',1,4]])
  s.defcon = 2
  play(20,['boycott'])
  assert.equal(queue.length,1)
})

test('Decolonization and optional De-Stalinization respect target limits without adjacency', () => {
  const {s,play} = table()
  const next = play(30,['vietnam','morocco'])
  assert.ok(!next.values.includes('vietnam'))
  assert.ok(!next.values.includes('india'))
  assert.ok(next.values.includes('thailand'))
  s.inf.poland[0] = 5
  s.inf.uk[1] = 5
  assert.equal(play(33,['stop']),undefined)
  const q = play(33,['poland','poland','poland','stop','brazil','brazil'])
  assert.ok(!q.values.includes('brazil'))
  assert.ok(!q.values.includes('uk'))
  assert.deepEqual(s.inf.poland,[2,0])
  assert.deepEqual(s.inf.brazil,[2,0])
})

test('UN Intervention needs opponent event and grants its Ops with U2 active', () => {
  const {s,h,play,queue} = table()
  s.hands[1] = [4,20]
  assert.equal(play(32,[],1),false)
  s.hands[1].push(8)
  s.flags[60] = true
  assert.equal(play(32,[],1,true),false)
  assert.deepEqual(play(32,[],1).values,[8])
  h.ops = () => 3
  play(32,[8],1)
  assert.deepEqual(s.discard,[8])
  assert.deepEqual(queue,[['free',1,3]])
  assert.equal(s.vp,-1)
})

test('Cambridge Five exposes scoring regions only, including Southeast Asia', () => {
  const {s,play,log} = table()
  s.hands[1] = [38,2,4]
  const q = play(104)
  assert.ok(q.values.includes('france') && q.values.includes('vietnam'))
  assert.ok(!q.values.includes('japan'))
  assert.ok(!log[0].includes(cards[4].name))
  play(104,['vietnam'])
  assert.deepEqual(s.inf.vietnam,[1,0])
  s.turn = 8
  assert.equal(play(104),false)
})

test('Special Relationship changes region, points and VP with NATO', () => {
  const {s,play} = table()
  assert.equal(play(105),false)
  s.inf.uk[1] = 5
  play(105,['france'])
  assert.deepEqual(s.inf.france,[0,1])
  s.flags[21] = true
  play(105,['italy'])
  assert.deepEqual(s.inf.italy,[0,2])
  assert.equal(s.vp,2)
})

test('Nasser, de Gaulle, Vietnam, Space, CIA, temporary and persistent flags', () => {
  const {s,play,queue} = table()
  s.inf.egypt[1] = 5
  s.inf.france[1] = 1
  for (const id of [9,15,17,25,26,35,106]) play(id)
  play(18,[],1)
  assert.deepEqual(s.inf.egypt,[2,2])
  assert.deepEqual(s.inf.france,[1,0])
  assert.deepEqual(s.inf.vietnam,[2,0])
  assert.deepEqual(s.space,[0,1])
  assert.deepEqual(s.revealed,[s.hands[0],false])
  assert.deepEqual(queue,[['free',1,1]])
  for (const id of [9,17,25,35,106]) assert.equal(s.flags[id],true)
  play(31,[],1)
  play(31,[],1)
  assert.equal(s.flags[31],0)
  assert.equal(s.flags.purgeCount,2)
  play(31,[],0)
  assert.deepEqual(s.flags.purgeBySeat,[2,1])
})

test('Defectors grants VP only during USSR action round when played by USSR', () => {
  const {s,play} = table()
  play(103,[],0,true)
  play(103,[],1)
  play(103)
  s.active = 1
  play(103)
  assert.equal(s.vp,1)
})
