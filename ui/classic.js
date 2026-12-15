import * as gomoku from '../games/gomoku.mjs'
import * as reversi from '../games/reversi.mjs'

const escape = text => String(text).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c])
const names = ['黑方', '白方']
const letter = n => String.fromCharCode(65+n)
const piece = side => `<span class="cg-stone cg-s${side}"></span>`

function board(v, n, active) {
  const legal = new Set(v.legal)
  const focus = n === 15 && legal.has(112) ? 112 : v.legal[0] ?? 0
  let html = '<span></span>'
  for (let col = 0; col < n; col++) html += '<span>' + letter(col) + '</span>'
  for (let row = 0; row < n; row++) {
    html += '<span>' + (row+1) + '</span>'
    for (let col = 0; col < n; col++) {
      const i = row*n + col
      const color = v.board[i]
      const last = v.last === i
      const cls = ['cg-point']
      if (n === 15) {
        if (col === 0) cls.push('cg-left')
        if (col === 14) cls.push('cg-right')
        if (row === 0) cls.push('cg-top')
        if (row === 14) cls.push('cg-bottom')
        if ((row === 7 && col === 7) || ([3,11].includes(row) && [3,11].includes(col))) cls.push('cg-star')
      }
      if (last) cls.push('cg-last')
      if (v.line?.includes(i)) cls.push('cg-win')
      if (v.flipped?.includes(i)) cls.push('cg-flip')
      if (active && legal.has(i)) cls.push('cg-legal')
      const label = letter(col)+(row+1)+' '+(color ? names[color-1] : cls.includes('cg-legal') ? '可落子' : '空')+(last ? '，上一手' : '')
      html += `<button class="${cls.join(' ')}" type="button" data-cell="${i}" aria-label="${label}" aria-disabled="${!active || !legal.has(i)}" tabindex="${i === focus ? 0 : -1}">${color ? piece(color-1) : ''}</button>`
    }
  }
  return html
}

function players(room, v) {
  return room.players.map((name, i) => `
    <div class="cg-player ${v.turn === i && room.status === 'playing' ? 'cg-turn' : ''}">
      ${piece(i)}
      <div><b>${escape(name)}</b><small>${names[i]}${i === room.seat ? ' · 我' : ''}</small></div>
      ${v.counts ? '<strong>'+v.counts[i]+'</strong>' : ''}
    </div>`).join('')
}

function history(logs, ply, selected, open) {
  let move = 0
  const rows = [`<button type="button" data-ply="0" aria-pressed="${selected === 0}">初始棋局</button>`]
  for (const log of logs) {
    if (log.startsWith('第 ')) move++
    rows.push(`<button type="button" data-ply="${move}" aria-pressed="${selected === move}">${escape(log)}</button>`)
  }
  return `<details ${open ? 'open' : ''}>
    <summary>棋谱与回放 <span>${ply} 手</span></summary>
    <div class="cg-timeline">${rows.reverse().join('')}</div>
  </details>`
}

// Replay on the client using the same validation and pass rules as the server.
function replay(game, moves, end) {
  let state = game.create()
  for (let i = 0; i < end; i++) state = game.play(state, state.turn, { ply: i, index: moves[i] })
  return game.view(state)
}

export function renderTable(root, room, send) {
  const isGo = room.game === 'gomoku'
  const game = isGo ? gomoku : reversi
  const n = isGo ? 15 : 8
  const {view:live, result} = room
  const old = root.querySelector('.cg-match')
  const resume = old?.dataset.id === room.id
  const mobile = matchMedia('(max-width: 800px)').matches
  let open = resume ? old.querySelector('details').open : !mobile
  let busy = false

  function draw(ply) {
    const review = ply < live.ply
    const v = review ? replay(game, live.moves, ply) : live
    const active = !review && room.status === 'playing' && v.turn === room.seat
    let heading, detail
    if (review) {
      heading = ply ? '回放第 ' + ply + ' 手' : '回放初始棋局'
      detail = '当前共 ' + live.ply + ' 手'
    } else if (result) {
      heading = result.winner == null ? '双方平局' : result.winner === room.seat ? '你赢了' : '对方获胜'
      detail = result.reason
    } else if (room.status === 'expired') {
      heading = '房间已关闭'
      detail = '未完成的棋局已保留，可查看回放。'
    } else {
      heading = active ? '轮到你落子' : '等待对方落子'
      const pass = room.logs.at(-1)?.includes('跳过')
      detail = pass ? room.logs.at(-1) : !active ? '对方落子后棋盘将自动更新。' :
        isGo ? '点击交叉点落子，先连成五子获胜。' : '点击圆点落子，翻转夹住的棋子。'
    }
    const section = document.createElement('section')
    section.className = 'cg-match ' + (isGo ? 'cg-wood' : 'cg-felt') + ' cg-seat' + room.seat
    section.dataset.id = room.id
    section.innerHTML = `
      <div class="cg-board" role="group" aria-label="${isGo ? '五子棋' : '黑白棋'}棋盘">${board(v,n,active)}</div>
      <div class="cg-side"><div class="cg-players">${players(room,v)}</div>
      <div class="cg-status ${active || result ? 'cg-highlight' : ''}" aria-live="polite">
        <div><strong>${escape(heading)}</strong><span>${isGo ? '五子棋' : '黑白棋'}</span></div>
        <p>${escape(detail)}</p>
        ${review ? `<nav aria-label="棋谱回放"><button type="button" data-ply="${ply-1}" ${!ply ? 'disabled' : ''}>上一手</button>
          <button type="button" data-ply="${ply+1}">下一手</button>
          <button type="button" data-ply="${live.ply}">返回棋局</button></nav>` : ''}
      </div>
      ${history(room.logs,live.ply,ply,open)}</div>`
    root.replaceChildren(section)
    const grid = section.querySelector('.cg-board')
    grid.addEventListener('keydown', e => {
      const i = Number(e.target.dataset.cell)
      const next = { ArrowLeft:i-1, ArrowRight:i+1, ArrowUp:i-n, ArrowDown:i+n }[e.key]
      if (next === undefined) return
      e.preventDefault()
      if ((e.key === 'ArrowLeft' && i%n === 0) || (e.key === 'ArrowRight' && i%n === n-1)) return
      const cell = grid.querySelector('[data-cell="'+next+'"]')
      if (cell) {
        grid.querySelector('[tabindex="0"]').tabIndex = -1
        cell.tabIndex = 0
        cell.focus()
      }
    })
    section.addEventListener('click', async e => {
      const target = e.target.closest('button')
      if (!target || busy) return
      if ('ply' in target.dataset) {
        const position = section.querySelector('.cg-timeline').scrollTop
        open = section.querySelector('details').open
        draw(Number(target.dataset.ply))
        root.querySelector('.cg-timeline').scrollTop = position
        return
      }
      if (!active || !target.classList.contains('cg-legal')) return
      busy = true
      grid.setAttribute('aria-busy','true')
      target.classList.add('cg-pending')
      section.querySelector('.cg-status strong').textContent = '正在落子…'
      try {
        await send({ply, index:Number(target.dataset.cell)})
      } catch (err) {
        section.querySelector('.cg-status strong').textContent = heading
        section.querySelector('.cg-status p').textContent = err.message || '落子失败，请重试。'
      } finally {
        busy = false
        target.classList.remove('cg-pending')
        grid.removeAttribute('aria-busy')
      }
    })
  }

  draw(live.ply)
}
