import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as gomoku from '../games/gomoku.mjs'
import * as reversi from '../games/reversi.mjs'

const step = (g, s, index) => g.play(s, s.turn, {ply:s.ply, index})

for (const game of [gomoku,reversi]) {
  const name = game === gomoku ? '五子棋' : '黑白棋'
  test(name + '：校验轮次、坐标、重放、覆盖和终局，支持序列化续局', () => {
    let s = game.create()
    const first = game.bot(s, 0)
    const old = structuredClone(s)
    assert.equal(game.bot(s,1),null)
    assert.throws(() => game.play(s,1,first))
    assert.throws(() => game.play(s,0,null))
    for (const v of [null,-1,'1',500,2.5,{}]) assert.throws(() => step(game,s,v))
    s = step(game,s,first.index)
    assert.deepEqual(old,game.create())
    assert.throws(() => step(game,s,first.index))
    assert.throws(() => game.play(s,1,{...first,index:game.view(s).legal[0]}))
    while (!game.result(s)) {
      assert.ok(s.ply < s.board.length)
      const move = game.bot(s,s.turn)
      assert.ok(game.view(s).legal.includes(move.index))
      const before = JSON.stringify(s)
      const next = game.play(s,s.turn,move)
      assert.equal(JSON.stringify(s),before)
      assert.equal(next.ply, s.ply+1)
      s = JSON.parse(JSON.stringify(next))
    }
    const replay = s.moves.reduce((state, i) => step(game,state,i), game.create())
    assert.deepEqual(replay,s)
    assert.ok(game.logs(s).length >= s.ply)
    assert.deepEqual(game.view(s).legal, [])
    assert.equal(game.bot(s,0),null)
    assert.equal(game.bot(s,1),null)
    assert.throws(() => step(game,s,0))
  })
}
test('五子棋：边界连线、长连、斜线及换行不可跨越', () => {
  for (const delta of [1,15,14,16]) {
    const start = delta === 14 ? 14 : 0
    const s = gomoku.create()
    for (let i = 0; i < 6; i++) if (i !== 2) s.board[start + i * delta] = 1
    const end = step(gomoku,s,start + 2 * delta)
    assert.equal(end.result.winner,0)
    assert.equal(end.line.length,6)
  }
  const s = gomoku.create()
  s.board.fill(1,12,16)
  assert.equal(step(gomoku,s,16).result,null)
})
test('五子棋：AI 优先取胜，并阻断对方单一胜点', () => {
  const s = gomoku.create()
  s.turn = 1
  s.board.fill(1,0,4)
  assert.equal(gomoku.bot(s,1).index,4)
  s.board.fill(2,15,19)
  assert.equal(gomoku.bot(s,1).index,19)
})
test('黑白棋：首着四选一，必须翻子，多向夹击', () => {
  const s = reversi.create()
  assert.deepEqual(reversi.view(s).legal,[19,26,37,44])
  assert.throws(() => step(reversi,s,0))
  const next = step(reversi,s,19)
  assert.deepEqual(reversi.view(next).counts,[4,1])
  assert.deepEqual(reversi.view(next).legal,[18,20,34])
  s.board.fill(0)
  for (const dx of [-9,-8,-7,-1,1,7,8,9]) {
    s.board[27+dx] = 2
    s.board[27+dx*2] = 1
  }
  const end = step(reversi,s,27)
  assert.equal(end.flipped.length,8)
  assert.equal(end.result.winner,0)
})
test('黑白棋：无处落子自动跳过，双方无法落子直接结算', () => {
  const s = reversi.create()
  s.board.fill(0)
  s.board[0] = s.board[7] = 1
  s.board[1] = s.board[6] = 2
  const next = step(reversi,s,2)
  assert.equal(next.turn,0)
  assert.deepEqual(reversi.view(next).legal,[5])
  assert.match(next.logs.at(-1),/跳过/)
  const end = step(reversi,next,5)
  assert.equal(end.result.winner,0)
  assert.deepEqual(reversi.view(end).counts,[6,0])
})
