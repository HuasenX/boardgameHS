import { regions, rules } from '../games/poles.mjs'

const escape = text => String(text).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c])
const names = ['蓝方', '红方']
const points = [[22, 30], [31, 73], [52, 25], [54, 61], [77, 33], [84, 76]]
const icons = {
  check: 'M5 12l4 4L19 6',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  add: 'M5 12h14M12 5v14',
  sub: 'M5 12h14',
  file: 'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h4',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0',
  target: 'M20 12a8 8 0 1 1-8-8M12 8a4 4 0 1 0 4 4M12 12l8-8M20 4h-4M20 4v4',
  crown: 'M3 6l5 5 4-7 4 7 5-5-2 11H5zM6 20h12'
}
const icon = k => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`

export const rulesHTML = rules.split('\n').map(line => {
  const [label, body] = line.split('｜')
  return `<p><strong>${escape(label)}</strong>　${escape(body)}</p>`
}).join('')

function insignia(i) {
  return `<svg class="pt-emblem" aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4">
    <circle cx="24" cy="24" r="22" fill="currentColor" fill-opacity=".12"/>
    <circle cx="24" cy="24" r="19" stroke-opacity=".55" stroke-dasharray="1 2"/>
    ${i ? '<path d="M24 8l4.3 10.7 11.4.6-8.9 7.3 3 11L24 31.4l-9.8 6.2 3-11-8.9-7.3 11.4-.6z" fill="currentColor"/>' :
      '<circle cx="24" cy="24" r="12"/><ellipse cx="24" cy="24" rx="6" ry="12"/><path d="M12 24h24M14 17q10 5 20 0M14 31q10-5 20 0"/>'}
  </svg>`
}

function player(room, i) {
  const {view:v} = room
  const mine = i === room.seat
  const state = room.status !== 'playing' ? '' :
    v.ready[i] ? '已提交' : room.ai && !mine ? '等待部署' : '部署中'
  return `<section class="pt-side pt-s${i}">
    ${insignia(i)}
    <div class="pt-id">
      <div><b>${escape(room.players[i])}</b>${mine ? '<small>我</small>' : ''}</div>
      <span>${names[i]}${state ? ' · '+state : ''}</span>
    </div>
    <strong aria-label="${names[i]} ${v.scores[i]} 分">${v.scores[i]}</strong>
  </section>`
}

function scoreboard(room) {
  const {view:v} = room
  return `<div class="pt-score">
    ${player(room, 0)}
    <div class="pt-round">
      <b>${room.status === 'finished' ? '最终比分' : room.status === 'expired' ? '房间已过期' : `第 ${v.round} / ${v.schedule.length} 回合`}</b>
      <div>${v.schedule.map((_, i) => `<i class="${i < v.history.length ? 'done' : i === v.round - 1 ? 'now' : ''}"></i>`).join('')}</div>
    </div>
    ${player(room, 1)}
  </div>`
}

// Original line illustrations printed on the six event cards.
const engravings = [
  'M36 78l14-49 14 49m-23-14 17-11H42l17 11m-24 14 25-14H40l25 14M44 48h12M50 29v-6m-9 15a13 13 0 1 1 18 0M34 43a21 21 0 1 1 32 0M28 48a29 29 0 1 1 44 0',
  'M10 34l40-23 40 23v4H10zM20 30h60M15 42h70M20 46v25m6 0V46m11 0v25m6 0V46m14 0v25m6 0V46m11 0v25m6 0V46M14 74h72m-78 4h84m-45-56a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  'M16 78V13l32 7-7 10 7 10-32-7M84 78V13l-32 7 7 10-7 10 32-7M8 78h84M22 59h56v6H22zM28 65v13m44-13v13M39 59v-9l-5-3m27 12v-9l5-3',
  'M10 78h80M20 73h60M26 72V38h48v34M20 37h60L50 23 20 37M50 23V8l15 5-15 5M34 44v21m8 0V44m8 0v21m8 0V44m8 0v21M10 70V48h10M80 48h10v22',
  'M5 61h90l-12 13H16zM20 60v-9h55v9M25 51V35h20v16M18 35h35l-4-7H22zM34 28V9l18 5-18 6M60 51V25l19 24H60m-5-17h13M7 80q7-5 14 0t14 0 14 0 14 0 14 0 14 0',
  'M19 22a35 35 0 0 0 51 43zM16 20l56 47M37 37l30-11-7 31m4-32a4 4 0 1 1 8 0a4 4 0 1 1-8 0M68 14a11 11 0 0 1 11 11M68 7a18 18 0 0 1 18 18M37 59l-7 19m18-14 7 14m-35 0h45'
]
function eventCard(event) {
  return `<section class="pt-event">
    <svg viewBox="0 0 100 90" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="${engravings[event.focus]}"/></svg>
    <small>${icon('target')}本轮事件</small>
    <h3>${escape(event.title)}</h3>
    <p>${escape(event.description)}</p>
  </section>`
}

function route({focus, partner}) {
  const [[x,y],[u,v]] = [focus,partner].map(i => [points[i][0]*12, points[i][1]*6.4])
  const cx = (x+u)/2, cy = (y+v)/2
  const arc = Math.abs(x-u) > 185 ? `${cx} ${cy - 142}` : `${cx + (x > 600 ? 117 : -117)} ${cy}`
  return `<svg class="pt-route" viewBox="0 0 1200 640" preserveAspectRatio="none" aria-hidden="true" fill="none">
    <path stroke="#251d11" stroke-width="5" opacity=".7" d="M${x} ${y}Q${arc} ${u} ${v}"/>
    <path stroke="#ffce75" stroke-width="3.5" stroke-dasharray="8 7" d="M${x} ${y}Q${arc} ${u} ${v}"/>
    <circle cx="${x}" cy="${y}" r="113" stroke="#ffce75" stroke-dasharray="3 6" stroke-width="2" opacity=".7"/>
    <circle cx="${x}" cy="${y}" r="100" stroke="#ffce75" opacity=".6" fill="#ffce75" fill-opacity=".16"/>
  </svg>`
}

function regionCard(v, i, readOnly, over) {
  const focus = i === v.event.focus
  const partner = i === v.event.partner
  const name = regions[i]
  const badge = focus ? '焦点 3 分' : partner ? '协作' : ''
  const pos = `--x:${points[i][0]}%;--y:${points[i][1]}%`
  return `<div class="pt-zone ${focus ? 'pt-focus' : partner ? 'pt-partner' : ''}" style="${pos}">
    ${badge ? `<span class="pt-tag">${badge}</span>` : ''}
    <div class="pt-carry">
      <span class="pt-s0" aria-label="蓝方影响力 ${v.carry[0][i]}">${v.carry[0][i]}</span>
      <b>${name}</b>
      <span class="pt-s1" aria-label="红方影响力 ${v.carry[1][i]}">${v.carry[1][i]}</span>
    </div>
    ${over ? '' : readOnly ? `<div class="pt-committed">已投 ${v.plan[i]} 点</div>` :
      `<div class="pt-step">
        <button type="button" data-step="-1" data-i="${i}" aria-label="${name}减少投入">${icon('sub')}</button>
        <output aria-label="${name}本轮投入"></output>
        <button type="button" data-step="1" data-i="${i}" aria-label="${name}增加投入">${icon('add')}</button>
      </div>`}
  </div>`
}

function map(v, readOnly, over) {
  return `<div class="pt-map">
    ${route(v.event)}
    <div class="pt-key"><i class="pt-s0"></i>蓝方<i class="pt-s1"></i>红方${over ? '最终' : '初始'}影响力</div>
    ${regions.map((_, i) => regionCard(v, i, readOnly, over)).join('')}
    <div aria-hidden="true" class="pt-compass"><svg viewBox="0 0 60 60">
      <circle cx="30" cy="30" r="19" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="1 3.97"/>
      <circle cx="30" cy="30" r="15" fill="none" stroke="currentColor"/>
      <path fill="currentColor" d="M30 2L35 25 58 30 35 35 30 58 25 35 2 30 25 25Z"/>
      <circle cx="30" cy="30" r="4" fill="#152337"/>
    </svg></div>
  </div>`
}

function controls(room, readOnly, over) {
  const v = room.view
  if (over) {
    const r = room.result || v.result
    const headline = !r && room.status === 'expired' ? '房间已过期' :
      r?.winner == null ? '和局' : r.winner === room.seat ? '你赢了' : '对手获胜'
    return `<div class="pt-end">${icon(room.status === 'expired' ? 'clock' : 'crown')}
      <div><b>${headline}</b><p>${escape(r?.reason || '已满 48 小时，房间已自动关闭。')}</p></div>
    </div>`
  }
  if (readOnly) return `<div class="pt-end">${icon('lock')}<div><b>已提交，等待对手</b><p>部署已保密保存，双方都提交后自动结算。</p></div></div>`
  return `<div class="pt-control">
    <div class="pt-meter">
      <div>剩余影响力 <strong aria-live="polite"></strong> / ${v.budget}</div>
      <div class="pt-ticks">${'<i></i>'.repeat(v.budget)}</div>
    </div>
    <span class="pt-guide"></span>
    <button type="button" class="pt-reset">${icon('reset')}重置</button>
    <button type="button" class="pt-submit">${icon('lock')}提交部署</button>
  </div><p role="alert" class="pt-error" hidden></p>`
}

function summary(h) {
  return `<div class="pt-history">
    <div><span>区域</span><span>蓝投</span><span>红投</span><span>结算</span></div>
    ${regions.map((region, i) => {
      const [blue, red] = h.influence.map(row => row[i])
      const owner = blue ? 0 : red ? 1 : null
      return `<div><span>${region}</span><span class="pt-s0">${h.plans[0][i]}</span><span class="pt-s1">${h.plans[1][i]}</span>
        <span class="pt-s${owner}">${h.crises.includes(i) ? '危机' : owner == null ? '持平' : names[owner] + ' ' + (blue || red)}</span></div>`
    }).join('')}
  </div>`
}

function journal(room, state) {
  const v = room.view
  const rows = v.schedule.map((event, i) => {
    const h = v.history[i]
    const label = h ? `<span class="pt-s0">+${h.gain[0]}</span><span class="pt-s1">+${h.gain[1]}</span>` :
      i + 1 === v.round ? '<span class="pt-accent">本轮</span>' : regions[event.focus]
    return `<details ${i === state.open ? 'open' : ''} data-round="${i}">
      <summary><span>${i+1}</span><b>${escape(event.title)}</b>${label}</summary>
      <p>${escape(event.description)}</p>${h ? summary(h) : ''}
    </details>`
  })
  const previous = v.history.at(-1)
  const gain = previous ? `<span>第 ${previous.round} 轮　<span class="pt-s0">蓝 +${previous.gain[0]}</span>　<span class="pt-s1">红 +${previous.gain[1]}</span></span>` : ''
  const log = [...room.logs].reverse().map(line => `<li>${escape(line)}</li>`).join('')
  return `<div class="pt-journal ${state.show ? 'pt-show' : ''}">
    <button type="button" class="pt-toggle" aria-expanded="${!!state.show}">${previous ? '回合与记录' : '回合详情与行动记录'}${gain}</button>
    <div class="pt-tabs">
      <button type="button" aria-pressed="${!state.log}">${icon('file')}回合详情</button>
      <button type="button" aria-pressed="${state.log}">${icon('clock')}行动记录</button>
    </div>
    <div class="pt-list" ${state.log ? 'hidden' : ''}>${rows.join('')}</div>
    <ol class="pt-list" ${state.log ? '' : 'hidden'}>${log || '<li>对局开始，等待双方部署。</li>'}</ol>
  </div>`
}

// A re-render from the other player's submission must not erase a private draft.
let draft
export function disposeTable() { draft = null }

export function renderTable(root, room, send) {
  const v = room.view
  const over = room.status !== 'playing'
  const readOnly = over || !!v.plan
  const key = JSON.stringify([room.id, room.seat, v.round, room.status])
  if (draft?.key !== key) {
    draft = {key, plan: regions.map(() => 0), log: false, open: v.history.length - 1, busy: false}
  }
  const state = draft
  root.innerHTML = `<div class="pt-shell">
    ${scoreboard(room)}
    <div class="pt-grid">
      <section class="pt-theater">
        ${map(v, readOnly, over)}
        ${controls(room, readOnly, over)}
      </section>
      ${eventCard(v.event)}
      ${journal(room, state)}
    </div>
  </div>`
  const el = root.querySelector('.pt-shell')
  const toggle = el.querySelector('.pt-toggle')
  toggle.onclick = () => {
    state.show = !state.show
    el.querySelector('.pt-journal').classList.toggle('pt-show', state.show)
    toggle.setAttribute('aria-expanded', String(state.show))
  }
  const tabs = el.querySelectorAll('.pt-tabs button')
  const lists = el.querySelectorAll('.pt-list')
  tabs.forEach((tab, i) => tab.onclick = () => {
    state.log = !!i
    tabs.forEach((btn, j) => {
      btn.setAttribute('aria-pressed', String(i === j))
      lists[j].hidden = i !== j
    })
  })
  const rounds = el.querySelectorAll('.pt-journal details')
  rounds.forEach((details, i) => {
    details.ontoggle = () => {
      if (details.open) {
        state.open = i
        rounds.forEach(other => { if (other !== details) other.open = false })
      } else if (state.open === i) state.open = -1
    }
  })
  if (state.open > 0) {
    const container = lists[0]
    container.scrollTop = rounds[state.open].getBoundingClientRect().top - container.getBoundingClientRect().top
  }
  if (readOnly) return

  const { plan } = state
  const reset = el.querySelector('.pt-reset')
  const submit = el.querySelector('.pt-submit')
  const error = el.querySelector('.pt-error')
  const steps = el.querySelectorAll('.pt-step')
  const remaining = () => v.budget - plan.reduce((sum,n) => sum+n, 0)

  function update() {
    const left = remaining()
    steps.forEach((step,i) => {
      step.querySelector('output').textContent = plan[i]
      step.closest('.pt-zone').classList.toggle('pt-has', plan[i] > 0)
      step.firstElementChild.disabled = state.busy || !plan[i]
      step.lastElementChild.disabled = state.busy || !left || plan[i] >= v.cap
    })
    el.querySelector('.pt-meter strong').textContent = left
    el.querySelectorAll('.pt-ticks i').forEach((tick,i) => tick.classList.toggle('left', i < left))
    el.querySelector('.pt-guide').textContent = left ? `用完 ${v.budget} 点，每洲最多投 ${v.cap} 点` : '秘密提交后不可修改'
    reset.disabled = state.busy || left === v.budget
    submit.disabled = state.busy || !!left
  }
  state.update = update
  state.error = error
  el.querySelectorAll('[data-step]').forEach(button => button.onclick = () => {
    if (button.disabled || state.busy) return
    plan[+button.dataset.i] += +button.dataset.step
    error.hidden = true
    update()
  })
  reset.onclick = () => {
    plan.fill(0)
    error.hidden = true
    update()
  }
  submit.onclick = async () => {
    if (state.busy || remaining()) return
    state.busy = true
    error.hidden = true
    update()
    try {
      await send({round:v.round, plan:[...plan]})
    } catch (e) {
      if (state !== draft) return
      state.busy = false
      state.error.textContent = e?.message || '提交失败，请重试。'
      state.error.hidden = false
      state.update()
    }
  }
  update()
}
