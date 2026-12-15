export const rules = [
  '开局中央四格摆放两黑两白，黑方先手。双方轮流在 8 × 8 的棋盘空格上放置一枚自己的棋子。',
  '横、竖或斜线上，新棋子与己方原有棋子之间必须夹住一枚或更多连续的对方棋子。所有方向上同时被夹住的棋子都会翻为己方颜色，不会连锁翻转。',
  '圆点标出可以落子的格子。无处落子时自动跳过一手，能落子时不可跳过。双方都无处落子时对局结束，棋子多的一方获胜，数量相同则平局。'
].join('\n')

const rays = Array.from({ length: 64 }, (_, i) => {
  const lines = []
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    if (!dx && !dy) continue
    const cells = []
    for (let x = i % 8 + dx, y = Math.floor(i / 8) + dy;
      x >= 0 && x < 8 && y >= 0 && y < 8; x += dx, y += dy) cells.push(y*8 + x)
    if (cells.length >= 2) lines.push(cells)
  }
  return lines
})

function flips(board, seat, i) {
  const captured = []
  for (const line of rays[i]) {
    let k = 0
    while (k < line.length && board[line[k]] === 2 - seat) k++
    if (k && board[line[k]] === seat + 1) {
      for (let j = 0; j < k; j++) captured.push(line[j])
    }
  }
  return captured
}
function legal(board, seat) {
  const choices = []
  for (let i = 0; i < 64; i++) {
    if (board[i]) continue
    for (const line of rays[i]) {
      if (board[line[0]] !== 2 - seat) continue
      let k = 1
      while (k < line.length && board[line[k]] === 2 - seat) k++
      if (board[line[k]] === seat + 1) {
        choices.push(i)
        break
      }
    }
  }
  return choices
}
function place(board, seat, i, captured) {
  const next = board.slice()
  next[i] = seat + 1
  for (const j of captured) next[j] = seat + 1
  return next
}
function counts(board) {
  return [board.filter(v => v === 1).length, board.filter(v => v === 2).length]
}

export function create() {
  const board = Array(64).fill(0)
  board[28] = board[35] = 1
  board[27] = board[36] = 2
  return { board, turn: 0, ply: 0, last: null, flipped: [], result: null, moves: [], logs: [] }
}
export const result = s => s.result
export const logs = s => s.logs
export function view({ logs, ...s }) {
  return { ...s, legal: s.result ? [] : legal(s.board, s.turn), counts: counts(s.board) }
}

export function play(s, seat, a) {
  if (s.result) throw Error('本局已经结束')
  if (seat !== s.turn) throw Error('请等待对方落子')
  if (a?.ply !== s.ply) throw Error('棋盘已更新，请重新落子')
  const i = a.index
  if (!Number.isInteger(i) || s.board[i] !== 0) throw Error('请选择空格')
  const flipped = flips(s.board, seat, i)
  if (!flipped.length) throw Error('此处无法翻转对方棋子')
  const board = place(s.board, seat, i, flipped)
  const ply = s.ply + 1
  const names = ['黑方', '白方']
  const at = String.fromCharCode(65 + i % 8) + (1 + Math.floor(i / 8))
  const logs = [...s.logs, '第 ' + ply + ' 手　' + names[seat] + '落子 ' + at + '，翻转 ' + flipped.length + ' 枚']
  let turn = 1 - seat, result = null
  if (!legal(board, turn).length) {
    if (legal(board, seat).length) {
      logs.push(names[turn] + '无处落子，自动跳过')
      turn = seat
    } else {
      turn = null
      const [b, w] = counts(board)
      result = { winner: b === w ? null : b > w ? 0 : 1, reason: '终局子数　黑 ' + b + ' · 白 ' + w }
    }
  }
  return { board, turn, ply, moves: [...s.moves,i], last: i, flipped, result, logs }
}

// Keep options open and avoid conceding a corner. Solve the final five empty
// squares exactly, counting only actual moves toward the search horizon.
const weights = [
  100,-23, 9, 5, 5, 9,-23,100,
  -23,-40,-5,-3,-3,-5,-40,-23,
    9, -5, 5, 1, 1, 5, -5,  9,
    5, -3, 1, 0, 0, 1, -3,  5,
    5, -3, 1, 0, 0, 1, -3,  5,
    9, -5, 5, 1, 1, 5, -5,  9,
  -23,-40,-5,-3,-3,-5,-40,-23,
  100,-23, 9, 5, 5, 9,-23,100
]
function search(board, seat, depth, alpha, beta) {
  const moves = legal(board, seat)
  if (!moves.length) {
    if (legal(board, 1 - seat).length) return -search(board, 1 - seat, depth, -beta, -alpha)
    const total = counts(board)
    return (total[seat] - total[1-seat]) * 1000
  }
  if (!depth) {
    let score = 5 * (moves.length - legal(board, 1 - seat).length)
    for (let i = 0; i < 64; i++) {
      if (board[i]) score += board[i] === seat + 1 ? weights[i] : -weights[i]
    }
    return score
  }
  let best = -Infinity
  for (const i of moves) {
    const next = place(board, seat, i, flips(board, seat, i))
    best = Math.max(best, -search(next, 1 - seat, depth - 1, -beta, -alpha))
    alpha = Math.max(alpha, best)
    if (alpha >= beta) break
  }
  return best
}
export function bot(s, seat) {
  if (s.result || seat !== s.turn) return null
  let best = -Infinity, index = -1
  for (const i of legal(s.board, seat)) {
    const next = place(s.board, seat, i, flips(s.board, seat, i))
    const score = -search(next, 1 - seat, s.ply >= 55 ? 4 : 1, -Infinity, -best)
    if (score > best) { best = score; index = i }
  }
  return index < 0 ? null : { ply: s.ply, index }
}
