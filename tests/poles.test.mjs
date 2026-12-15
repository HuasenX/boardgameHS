import test from 'node:test'
import assert from 'node:assert/strict'
import { create, play, view, bot, logs, result, events } from '../games/poles.mjs'

const zeros = [0, 0, 0, 0, 0, 0]
const balanced = [2, 1, 1, 1, 1, 1]
const west = [3, 0, 2, 2, 0, 0]
const east = [0, 3, 0, 0, 2, 2]
const submit = (state, seat, plan) => play(state, seat, { round: state.round, plan })
const resolve = (state, blue, red) => submit(submit(state, 0, blue), 1, red)

test('each continent features once in each role', () => {
  const { schedule, carry, ready } = view(create(), 1)
  for (const key of ['focus', 'partner']) {
    assert.deepEqual(schedule.map(e => e[key]).sort(), [0, 1, 2, 3, 4, 5])
  }
  assert.ok(schedule.every(e => e.focus !== e.partner))
  assert.deepEqual(carry, [zeros, zeros])
  assert.deepEqual(ready, [false, false])
})

test('invalid actions fail without mutating state, including stale and duplicate plays', () => {
  const state = create()
  const snapshot = structuredClone(state)
  for (const plan of [
    [], '211111', null, undefined, [7], [4, 3, 0, 0, 0, 0],
    [-1, 3, 3, 1, 0, 1], [1.5, 1.5, 1, 1, 1, 1], [2, 1, 1, 1, 1, '1'],
    [2, 1, 1, 1, 1, null], [2, 1, 1, 1, 1, NaN], [2, 1, 1, 1, 2, ,],
    [1, 1, 1, 1, 1, 1], [2, 2, 1, 1, 1, 1],
  ]) assert.throws(() => submit(state, 0, plan))
  for (const seat of [-1, 2, null, '0']) {
    assert.throws(() => submit(state, seat, balanced))
    assert.throws(() => view(state, seat))
  }
  assert.throws(() => play(state, 0, null))
  assert.throws(() => play(state, 0, { round: '1', plan: balanced }))
  const waiting = submit(state, 1, balanced)
  assert.throws(() => submit(waiting, 1, east))
  const next = submit(waiting, 0, west)
  assert.throws(() => play(next, 0, { round: 1, plan: east }))
  assert.deepEqual(state, snapshot)
})

test('pending plans are hidden, immutable and survive serialization', () => {
  const initial = create()
  const actionPlan = [...east]
  const waiting = submit(initial, 1, actionPlan)
  const other = submit(initial, 1, west)
  actionPlan[1] = 0
  assert.deepEqual(view(waiting, 0), view(other, 0))
  assert.deepEqual(logs(waiting), logs(other))
  assert.deepEqual(view(waiting, 1).plan, east)
  assert.deepEqual(view(waiting, 0).ready, [false, true])
  assert.equal(view(waiting, 0).plan, null)
  assert.equal(bot(waiting, 1), null)
  view(waiting, 1).plan.fill(0)
  logs(waiting).push('篡改')
  const resumed = JSON.parse(JSON.stringify(waiting))
  const resolved = submit(resumed, 0, west)
  const reversed = resolve(initial, west, east)
  assert.equal(logs(resolved).length, 3)
  assert.deepEqual(view(resolved, 0), view(reversed, 0))
  assert.deepEqual(view(resolved, 1).history[0].plans, [west, east])
  assert.deepEqual(view(resolved, 0).ready, [false, false])
})

test('focus and partner bonuses, decay, cancellation and crisis wiping an old lead', () => {
  const state = create()
  state.schedule = [...events]
  const first = resolve(state, west, east)
  assert.deepEqual(first.scores, [6, 3])
  assert.deepEqual(first.influence, [west, east])
  const carry = [[2, 0, 1, 1, 0, 0], [0, 2, 0, 0, 1, 1]]
  assert.deepEqual(view(first, 0).carry, carry)
  const second = resolve(first, [3, 0, 3, 0, 1, 0], [3, 0, 0, 3, 0, 1])
  assert.deepEqual(second.history[1].crises, [0])
  assert.deepEqual(second.history[1].carry, carry)
  assert.deepEqual(second.influence, [[0, 0, 4, 0, 0, 0], [0, 2, 0, 2, 0, 2]])
  assert.deepEqual(second.history[1].gain, [1, 5])
  assert.deepEqual(second.scores, [7, 8])
  assert.equal(result(second), null)
})

test('six rounds, ties and end-state safeguards', () => {
  let state = create()
  state.schedule = [...events.slice(1), events[0]]
  for (let i = 0; i < 5; i++) state = resolve(state, balanced, balanced)
  const draw = resolve(state, balanced, balanced)
  assert.equal(result(draw).winner, null)
  assert.equal(view(draw, 1).history.length, 6)
  assert.equal(view(draw, 1).round, 6)
  assert.equal(bot(draw, 0), null)
  assert.throws(() => submit(draw, 1, balanced))
  const tiebreak = resolve(state, [3, 0, 0, 0, 2, 2], [0, 1, 1, 1, 2, 2])
  assert.deepEqual(tiebreak.scores, [3, 3])
  assert.equal(result(tiebreak).winner, 1)
  assert.deepEqual(view(tiebreak, 0).carry, tiebreak.influence)
  assert.equal(result(resolve(state, west, east)).winner, 0)
})

test('AI plays out complete games with consistent public records', () => {
  for (let iteration = 0; iteration < 20; iteration++) {
    let state = create()
    for (let round = 1; round <= 6; round++) {
      for (const seat of [1, 0]) {
        const action = bot(state, seat)
        assert.equal(action.round, round)
        state = JSON.parse(JSON.stringify(play(state, seat, action)))
      }
      const { scores, history, influence } = view(state, 0)
      assert.deepEqual(history, view(state, 1).history)
      assert.equal(history.length, round)
      assert.ok(influence[0].every((value, i) => value * influence[1][i] === 0))
      for (const seat of [0, 1]) {
        assert.equal(scores[seat], history.reduce((sum, h) => sum + h.gain[seat], 0))
      }
    }
    assert.ok(result(state))
    assert.equal(logs(state).length, 19)
  }
})
