// 0 = empty, 1 = black, 2 = white. Players are numbered 0 and 1.
export const rules = [
  '黑方先手，双方轮流在 15 × 15 的棋盘交叉点上放置一枚棋子。已落下的棋子不可移动或覆盖。',
  '横、竖或任一斜线上，先将自己的五枚或更多棋子连成一线的一方获胜。本局采用自由规则，没有禁手。',
  '如果棋盘填满仍无人连成五子，双方平局。棋盘上的红点标记最后一手。'
].join('\n')

const N = 15
const axes = [[1, 0], [0, 1], [1, 1], [1, -1]]
const cell = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x

export function create() {
  return { board: Array(N * N).fill(0), turn: 0, ply: 0, last: null, line: [], result: null, moves: [], logs: [] }
}
export const result = s => s.result
export const logs = s => s.logs
export function view({ logs, ...s }) {
  return { ...s, legal: s.result ? [] : s.board.flatMap((v,i) => v ? [] : [i]) }
}

function winningLine(board, index) {
  for (const [dx, dy] of axes) {
    const chain = [index]
    for (const dir of [-1, 1]) {
      for (let step = dir; ; step += dir) {
        const i = cell(index % N + step * dx, Math.floor(index / N) + step * dy)
        if (i < 0 || board[i] !== board[index]) break
        chain.push(i)
      }
    }
    if (chain.length >= 5) return chain
  }
  return []
}

export function play(s, seat, a) {
  if (s.result) throw Error('本局已经结束')
  if (seat !== s.turn) throw Error('请等待对方落子')
  if (a?.ply !== s.ply) throw Error('棋盘已更新，请重新落子')
  const i = a.index
  if (!Number.isInteger(i) || s.board[i] !== 0) throw Error('请选择空的交叉点')
  const board = s.board.slice()
  board[i] = seat + 1
  const line = winningLine(board, i)
  const ply = s.ply + 1
  const name = seat === 0 ? '黑方' : '白方'
  const result = line.length ? { winner: seat, reason: name + '连成' + line.length + '子' }
    : ply === N * N ? { winner: null, reason: '棋盘已满，双方均未连成五子' } : null
  const log = '第 ' + ply + ' 手　' + name + '落子 ' + String.fromCharCode(65 + i % N) + (1 + Math.floor(i / N))
  return { board, turn: result ? null : 1 - seat, ply, moves: [...s.moves,i], last: i, line, result, logs: [...s.logs, log] }
}

// Precompute every five-cell segment through each point, including broken lines.
const windows = Array.from({ length: N * N }, () => [])
for (let i = 0; i < N * N; i++) {
  for (const [dx, dy] of axes) {
    const span = Array.from({length:5}, (_, k) => cell(i % N + dx*k, Math.floor(i/N) + dy*k))
    if (!span.includes(-1)) for (const j of span) windows[j].push(span)
  }
}

export function bot(s, seat) {
  if (s.result || seat !== s.turn) return null
  const attack = [0, 6, 65, 600, 1000000]
  const defend = [0, 4, 45, 420, 100000]
  let index = -1, best = -Infinity
  for (let i = 0; i < s.board.length; i++) {
    if (s.board[i]) continue
    let weight = -((i % N - 7) ** 2 + (Math.floor(i / N) - 7) ** 2) / 100
    for (const span of windows[i]) {
      let us = 0, them = 0
      for (const j of span) {
        if (s.board[j] === seat + 1) us++
        else if (s.board[j]) them++
      }
      if (!them) weight += attack[us]
      else if (!us) weight += defend[them]
    }
    if (weight > best) { best = weight; index = i }
  }
  return index < 0 ? null : { ply: s.ply, index }
}
