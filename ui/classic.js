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
      const label = letter(col)+(row+1)+' '+(color ? names[color-1] : cls.includes('cg-legal') ? '可落子' : '空')+(last ? '，上一手' : '')+(cls.includes('cg-flip') ? '，本手翻转' : '')+(cls.includes('cg-win') ? '，连线获胜' : '')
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

const coord = (i,n) => letter(i%n)+(Math.floor(i/n)+1)

// Describe the longest contiguous row made by this stone. Only the game
// engine decides whether a row wins (and which winning line to highlight).
function rowText(v) {
  const i = v.last, color = v.board[i]
  let best = 1, label = '落子'
  for (const [dx,dy,dir] of [[1,0,'横向'], [0,1,'纵向'], [1,1,'斜向'], [1,-1,'斜向']]) {
    let length = 1
    for (const sign of [-1,1]) {
      for (let k = sign; ; k += sign) {
        const x = i%15+k*dx, y = Math.floor(i/15)+k*dy
        if (x<0 || x>=15 || v.board[y*15+x] !== color) break
        length++
      }
    }
    if (length > best) {
      best = length
      label = dir+'连成 '+length+' 子'
    }
  }
  return label
}

function describe(before, after) {
  const side = before.turn
  const at = names[side]+' '+coord(after.last, after.counts ? 8 : 15)
  const effect = after.counts ? '翻转 '+after.flipped.length+' 枚' : rowText(after)
  const change = after.counts ? after.counts.map((n,i) =>
    names[i][0]+' '+before.counts[i]+' → '+n).join('　') : ''
  const pass = after.turn === side ? names[1-side]+'无处落子，自动跳过' : ''
  const next = after.result ? '终局' : names[after.turn]+(pass ? '继续' : '落子')
  return {at, effect, change, pass, next}
}

// Reconstruct once per room update. An automatic pass is part of the move
// that caused it. No parity guesses, writes or extra requests during review.
function records(game, moves) {
  let state = game.create()
  const rows = [{view:game.view(state)}]
  for (const index of moves) {
    state = game.play(state,state.turn,{ply:state.ply,index})
    const view = game.view(state)
    rows.push({view,...describe(rows.at(-1).view,view)})
  }
  return rows
}

function history(rows, selected, open) {
  const buttons = rows.map(({at,effect,change,pass,next},i)=>{
    const label = i ? `第 ${i} 手　${at} · ${effect}<small>${[change,pass,next].filter(Boolean).join(' · ')}</small>` : '初始棋局'
    return `<button type="button" data-ply="${i}" aria-pressed="${i===selected}">${label}</button>`
  })
  return `<details ${open ? 'open' : ''}>
    <summary>棋谱与回放 <span>${rows.length-1} 手</span></summary>
    <div class="cg-timeline">${buttons.reverse().join('')}</div>
  </details>`
}

function report(row) {
  return [`第 ${row.view.ply} 手 · ${row.at} · ${row.effect}`,row.change,row.pass].filter(Boolean).join('<br>')
}

// The room shell may replace #table at game end. Preserve an in-progress
// review when that happens, without persisting any private preview.
const reviews = new WeakMap()
export function renderTable(root, room, send) {
  const isGo = room.game === 'gomoku'
  const game = isGo ? gomoku : reversi
  const n = isGo ? 15 : 8
  const {view:live, result} = room
  const rows = records(game,live.moves)
  const old = root.querySelector('.cg-match')
  const host = root.parentElement || root
  const identity = [room.game,room.id,room.createdAt,room.seat].join(':')
  const saved = reviews.get(host)
  const resume = old?.dataset.identity === identity
  // One response may include our move and several AI replies after forced passes.
  const earlier = resume && !room.tutorial ? rows.slice(Number(old.dataset.ply)+1,live.ply) : []
  const reviewState = saved?.identity===identity && (resume || room.status!=='playing') ? saved : null
  let open = resume ? old.querySelector('details').open : !globalThis.matchMedia?.('(max-width: 800px), (max-height: 550px)').matches
  let busy = false, guard = false
  const guardKey = 'preview:'+room.game
  if (!room.tutorial) try { guard = localStorage.getItem(guardKey)==='on' } catch {}

  function draw(ply, review=false, position=0) {
    if (review) reviews.set(host,{identity,ply})
    else reviews.delete(host)
    const v = review ? rows[ply].view : live
    const active = !review && room.status === 'playing' && v.turn === room.seat
    const current = result ? (result.winner == null ? '双方平局' : result.winner === room.seat ? '你赢了' : '对方获胜')
      : room.status !== 'playing' ? '房间已关闭' : live.turn===room.seat ? '轮到你落子' : '等待对方落子'
    const heading = review ? (ply ? '回放第 '+ply+' 手' : '回放初始棋局') : current
    const summary = ply ? report(rows[ply]) : '黑方先手 · '+(isGo ? '点击交叉点，先连五子获胜' : '点击圆点，翻转夹住的棋子')
    const section = document.createElement('section')
    section.className = 'cg-match ' + (isGo ? 'cg-wood' : 'cg-felt') + ' cg-seat' + room.seat + (review?' cg-review':'')
    section.dataset.id = room.id
    section.dataset.identity = identity
    section.dataset.ply = live.ply
    section.innerHTML = `
      <div class="cg-board" role="group" aria-label="${isGo ? '五子棋' : '黑白棋'}棋盘">${board(v,n,active)}</div>
      <div class="cg-side"><div class="cg-players">${players(room,v)}</div>
      <div class="cg-status ${active || result ? 'cg-highlight' : ''}" aria-live="polite">
        <div><strong>${heading}</strong>${review ? '<span>共 '+live.ply+' 手</span>' :
          room.status==='playing' ? '<button type="button" data-guard aria-pressed="'+guard+'">防误触 · '+(guard?'开':'关')+'</button>' : ''}</div>
        ${!review&&earlier.length?'<small class="cg-earlier">'+earlier.map(r=>r.at+' · '+r.effect+(r.pass?' · '+r.pass:'')).join('<br>')+'</small>':''}
        <p class="cg-report">${summary}</p>
        ${review ? `<small>此时 · ${ply ? rows[ply].next : '黑方落子'}　实战 · ${current}</small>
          <nav aria-label="棋谱回放"><button type="button" data-ply="${ply-1}" ${!ply ? 'disabled' : ''}>上一手</button>
          <button type="button" data-ply="${ply+1}" ${ply===live.ply?'disabled':''}>下一手</button>
          <button type="button" data-live>返回棋局</button></nav>` :
          result ? '<small>'+escape(result.reason)+'</small>' :
          active ? `<p class="cg-preview"></p>
          <nav aria-label="预览落子" hidden><button type="button" data-clear>取消</button>
            <button type="button" data-commit>确认落子</button></nav>` : ''}
      </div>
      ${history(rows,ply,open)}</div>`
    root.replaceChildren(section)
    const q = selector => section.querySelector(selector)
    q('.cg-timeline').scrollTop = position
    const grid = q('.cg-board')
    const preview = q('.cg-preview')
    const commit = q('[data-commit]')
    let picked = null
    function showPreview(cell=null) {
      if (!active || busy) return
      for (const point of grid.querySelectorAll('.cg-capture,.cg-choice')) point.classList.remove('cg-capture','cg-choice')
      commit.parentElement.hidden = !picked
      section.classList.toggle('cg-picking',Boolean(picked))
      if (!cell) {
        preview.textContent = guard ? '先点选棋位预览，确认后落子' : ''
        return
      }
      const index = Number(cell.dataset.cell)
      const after = game.view(game.play({...live,logs:[]},live.turn,{ply,index}))
      const {effect,change,pass,next} = describe(live,after)
      cell.classList.add('cg-choice')
      for (const i of after.flipped || after.line) q('[data-cell="'+i+'"]').classList.add('cg-capture')
      preview.textContent = ['预览 '+coord(index,n),effect,change,pass?next:'',after.result?.reason].filter(Boolean).join(' · ')
      if (picked) commit.textContent = '落子 '+coord(index,n)
    }
    showPreview()
    function hover(e) {
      if (picked || e.pointerType==='touch' || (e.type==='focusin'&&!e.target.matches(':focus-visible'))) return
      showPreview(e.target.closest('.cg-legal'))
    }
    if (active) {
      grid.addEventListener('pointerover',hover)
      grid.addEventListener('focusin',hover)
      for (const type of ['pointerleave','focusout']) grid.addEventListener(type,()=>{ if (!picked) showPreview() })
      section.addEventListener('keydown',e=>{
        if (e.key==='Escape' && !busy) { picked=null;showPreview() }
      })
    }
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
      const d = target.dataset
      if ('ply' in d || 'live' in d) {
        open = q('details').open
        const offset = q('.cg-timeline').scrollTop
        const returning = 'live' in d
        draw(returning ? live.ply : Number(d.ply),!returning,returning ? 0 : offset)
        if (!e.detail) root.querySelector(returning ? '.cg-board [tabindex="0"]' : '[data-live]')?.focus({preventScroll:true})
        return
      }
      if ('guard' in d) {
        guard = !guard
        target.setAttribute('aria-pressed',String(guard))
        target.textContent = '防误触 · '+(guard?'开':'关')
        if (!room.tutorial) try { localStorage.setItem(guardKey,guard?'on':'off') } catch {}
        picked = null
        showPreview()
        return
      }
      if (!active) return
      if ('clear' in d) { picked=null;showPreview();return }
      const cell = 'commit' in d ? picked : target
      if (!cell?.classList.contains('cg-legal')) return
      if (guard && !('commit' in d)) {
        picked = cell
        showPreview(cell)
        return
      }
      busy = true
      grid.setAttribute('aria-busy','true')
      cell.classList.add('cg-pending')
      q('.cg-status strong').textContent = '正在落子…'
      try {
        await send({ply,index:Number(cell.dataset.cell)})
      } catch (err) {
        q('.cg-status strong').textContent = heading
        preview.textContent = err.message || '落子失败，请重试。'
      } finally {
        busy = false
        cell.classList.remove('cg-pending')
        grid.removeAttribute('aria-busy')
      }
    })
  }

  draw(reviewState?.ply ?? live.ply,Boolean(reviewState),resume && reviewState ? old.querySelector('.cg-timeline').scrollTop : 0)
}
