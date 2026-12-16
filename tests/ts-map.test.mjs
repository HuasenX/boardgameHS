import test from 'node:test'
import assert from 'node:assert/strict'
import { countries, ids, initial, control, status, score, breakdown } from '../games/ts-map.mjs'

function position(ussr = [], us = []) {
  const inf = Object.fromEntries(ids.map(id => [id, [0, 0]]))
  for (const id of ussr) inf[id][0] = countries[id].stability
  for (const id of us) inf[id][1] = countries[id].stability
  return { inf, flags: {} }
}

const regional = (r, bg = false) => ids.filter(id =>
  countries[id].region === r && (!bg || countries[id].bg))

test('standard map matches country counts, battleground totals and overlapping subregions', () => {
  assert.equal(ids.length, 84)
  const totals = { eu:[21,5], me:[10,6], as:[15,6], ca:[10,3], sa:[10,4], af:[18,5] }
  for (const [r, expected] of Object.entries(totals)) {
    assert.deepEqual([regional(r).length, regional(r, true).length], expected)
  }
  assert.deepEqual(ids.filter(id => countries[id].east && countries[id].west), ['austria', 'finland'])
  assert.equal(ids.filter(id => countries[id].east).length, 9)
  assert.equal(ids.filter(id => countries[id].west).length, 14)
  assert.equal(ids.filter(id => countries[id].sea).length, 7)
  for (const c of Object.values(countries)) {
    assert.ok(c.stability >= 1 && c.stability <= 5)
    assert.ok(c.x > 0 && c.x < 100 && c.y > 0 && c.y < 100)
    assert.equal(c.links.length, new Set(c.links).size)
  }
})

test('121 unique edges, bidirectional neighbors and correct adjacency to powers', () => {
  const edges = new Set()
  for (const id of ids) {
    for (const n of countries[id].links) {
      edges.add([id, n].sort().join('/'))
      assert.notEqual(n, id)
      if (n !== 'us' && n !== 'ussr') assert.ok(countries[n].links.includes(id))
    }
  }
  assert.equal(edges.size, 121)
  const neighbors = power => ids.filter(id => countries[id].links.includes(power)).sort()
  assert.deepEqual(neighbors('us'), ['canada','cuba','japan','mexico'])
  assert.deepEqual(neighbors('ussr'), ['afghanistan','finland','northkorea','poland','romania'])
  // These game links cannot be derived from geographic borders alone.
  assert.deepEqual(neighbors('australia'), ['malaysia'])
  assert.deepEqual(neighbors('brazil'), ['uruguay','venezuela'])
  assert.deepEqual(neighbors('france'), ['algeria','italy','spain','uk','westgermany'])
  assert.deepEqual(neighbors('southkorea'), ['japan','northkorea','taiwan'])
})

test('fixed setup precedes discretionary 6/7 placement, stable countries need margin', () => {
  const s = { inf:initial() }
  assert.deepEqual([0,1].map(p => ids.reduce((n,id) => n+s.inf[id][p],0)), [9,18])
  assert.deepEqual(ids.filter(id => control(s,id) === 0), ['eastgermany','northkorea'])
  assert.deepEqual(ids.filter(id => control(s,id) === 1), ['uk','australia'])
  assert.equal(score(s,'eu').vp,-1)
  assert.equal(score(s,'as').vp,-1)
  assert.equal(control(s,'us'),1)
  assert.equal(control(s,'ussr'),0)
  s.inf.france=[2,4]
  assert.equal(control(s,'france'),null)
  s.inf.france=[2,5]
  assert.equal(control(s,'france'),1)
  s.inf.france=[8,5]
  assert.equal(control(s,'france'),0)
  assert.deepEqual(initial().france,[0,0])
})

test('domination needs more countries, more battlegrounds and a non-battleground', () => {
  assert.deepEqual(status(position(['iran','iraq'],['egypt']),'me'), [1,1])
  assert.deepEqual(status(position(['iran','iraq','syria'],['egypt','israel']),'me'), [1,1])
  assert.deepEqual(status(position(['iran','iraq','syria'],['egypt','jordan','lebanon']),'me'), [1,1])
  const s = position(['iran','iraq','syria'],['egypt','jordan'])
  assert.deepEqual(status(s,'me'), [2,1])
  assert.equal(score(s,'me').vp,-3)
  assert.deepEqual(status(position(regional('sa',true),['bolivia','ecuador','peru','paraguay']),'sa'), [1,1])
})

test('control requires all battlegrounds and a country majority, Europe ends the game', () => {
  for (const [r, points] of Object.entries({ me:13, as:17, af:11, ca:8, sa:10 })) {
    const s = position([],regional(r))
    assert.deepEqual(status(s,r),[0,3])
    assert.equal(score(s,r).vp, points)
    assert.equal(score(s,r).winner, null)
  }
  // Canada adds one for USSR. Finland, Poland and Romania add one each for US.
  assert.equal(score(position(['canada'],['finland','poland','romania']),'eu').vp,7)
  assert.equal(score(position(regional('ca')),'ca').vp,-10)
  for (const p of [0,1]) {
    const all = regional('eu',true)
    const s = p === 0 ? position(all) : position([],all)
    assert.equal(score(s,'eu').winner,p)
    assert.equal(score(s,'eu',{final:true}).winner,p)
  }
})

test('Southeast Asia only scores its seven countries and Thailand counts twice', () => {
  const s = position(regional('as'))
  s.flags[73] = true
  assert.equal(score(s,'sea').vp,-8)
  assert.equal(score(position(['thailand'],['japan','australia','burma']),'sea').vp,-1)
})

test('Formosan Resolution affects Asia and final scoring but never Summit', () => {
  const s = position([],['taiwan','japan'])
  s.flags[35] = true
  assert.deepEqual(status(s,'as'),[0,2])
  assert.equal(score(s,'as').vp,5) // both treated as battlefields, no non-BG
  assert.equal(score(s,'as',{final:true}).vp,5)
  const ussr = position(['taiwan'])
  ussr.flags[35] = true
  assert.equal(score(ussr,'as').vp,-3)
  assert.equal(countries.taiwan.bg,false)
})

test('Shuttle removes Soviet presence and adjacency, preserves board and ignores final scoring', () => {
  const s = position(['japan'])
  s.flags[73] = true
  const before = structuredClone(s)
  assert.equal(score(s,'as').vp,0)
  assert.equal(score(s,'as',{final:true}).vp,-5)
  assert.deepEqual(s,before)
  const choices = position(['japan','northkorea'])
  choices.flags[73] = true
  assert.equal(score(choices,'as').vp,-4)
  assert.equal(score(choices,'as',{exclude:'northkorea'}).vp,-5)
  assert.throws(() => score(choices,'as',{exclude:'taiwan'}))
  const me = position(regional('me'))
  me.flags[73] = true
  assert.deepEqual(status(me,'me'),[3,0])
  assert.equal(score(me,'me').vp,-10)
  assert.equal(score(me,'me',{final:true}).vp,-13)
})

test('subregions match the Mapboard region key including Greece, Turkey and Taiwan', () => {
  const members = key => ids.filter(id => countries[id][key]).sort()
  assert.deepEqual(members('east'), [
    'austria', 'bulgaria', 'czechoslovakia', 'eastgermany', 'finland', 'hungary', 'poland', 'romania', 'yugoslavia',
  ])
  assert.deepEqual(members('west'), [
    'austria', 'benelux', 'canada', 'denmark', 'finland', 'france', 'greece', 'italy', 'norway', 'spain',
    'sweden', 'turkey', 'uk', 'westgermany',
  ])
  assert.deepEqual(members('sea'), ['burma', 'indonesia', 'laos', 'malaysia', 'philippines', 'thailand', 'vietnam'])
  assert.equal(countries.taiwan.region, 'as')
  assert.equal(countries.turkey.region, 'eu')
  assert.equal(countries.greece.region, 'eu')
})

test('breakdown gives both sides of a regional score including enemy adjacency', () => {
  const s = position(['canada'], ['poland', 'finland', 'romania'])
  const data = breakdown(s, 'eu')
  assert.deepEqual(data.count, [1, 3])
  assert.deepEqual(data.bg, [0, 1])
  assert.deepEqual(data.adjacent, [1, 3])
  assert.deepEqual(data.levels, [1, 2])
  assert.deepEqual(data.points, [4, 11])
  assert.equal(data.vp, 7)
  assert.equal(data.winner, null)
  const won = breakdown(position(regional('eu', true), ['uk']), 'eu')
  assert.deepEqual(won.levels, [3, 1])
  assert.equal(won.winner, 0)
  assert.deepEqual(won.points, [0, 0])
  assert.equal(won.vp, 0)
})

test('SEA reports only the seven eligible countries and no regional levels', () => {
  const s = position(['thailand', 'burma', 'japan'], ['vietnam', 'taiwan', 'australia'])
  s.flags = { 35: true, 73: true }
  const sea = breakdown(s, 'sea')
  assert.deepEqual(sea.count, [2, 1])
  assert.deepEqual(sea.bg, [1, 0])
  assert.deepEqual(sea.levels, [0, 0])
  assert.deepEqual(sea.adjacent, [0, 0])
  assert.deepEqual(sea.points, [3, 1])
  assert.equal(sea.vp, -2)
  assert.deepEqual(status(s, 'sea'), [0, 0])
})

test('breakdown applies Formosan and Shuttle simultaneously, with final scoring exception', () => {
  const s = position(['japan', 'northkorea'], ['taiwan', 'afghanistan'])
  s.flags = { 35: true, 73: true }
  const pre = structuredClone(s)
  const now = breakdown(s, 'as', { exclude: 'japan' })
  assert.deepEqual(now.count, [1, 2])
  assert.deepEqual(now.bg, [1, 1])
  assert.deepEqual(now.adjacent, [0, 1])
  assert.deepEqual(now.levels, [1, 1])
  assert.deepEqual(now.points, [4, 5])
  const final = breakdown(s, 'as', { final: true })
  assert.deepEqual(final.count, [2, 2])
  assert.deepEqual(final.bg, [2, 1])
  assert.deepEqual(final.adjacent, [1, 1])
  assert.deepEqual(final.points, [6, 5])
  assert.deepEqual(s, pre)
  for (const r of ['eu','me','af','ca','sa','as','sea']) {
    const { vp, winner, description, points } = breakdown(s, r)
    assert.deepEqual(score(s, r), { vp, winner, description })
    assert.equal(vp, points[1] - points[0])
  }
})
