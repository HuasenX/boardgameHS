// 两极之间 — two seats, six simultaneous rounds. No timers or transport state here.
export const regions = Object.freeze(['北美洲', '南美洲', '欧洲', '非洲', '亚洲', '大洋洲'])
const sides = ['蓝方', '红方']
const budget = 7
const cap = 3

// Each region is the focus once and the partner once. The order is public.
export const events = Object.freeze([
  ['跨洋电视首播', 2],
  ['美洲发展基金', 0],
  ['欧亚缓和会谈', 4],
  ['南南合作峰会', 1],
  ['环太平洋航线', 5],
  ['印度洋通信网', 3],
].map(([title, partner], focus) => Object.freeze({
  title, focus, partner,
  description: `${regions[focus]}值 3 分，同时控制${regions[partner]}再得 1 分。`,
})))

export const rules = [
  '目标｜你们分别代表蓝、红两方，在冷战时期争取六大洲的支持。全局六回合，每洲轮流成为一次焦点，开局公布随机顺序。',
  '部署｜每回合双方同时秘密部署，必须用完 7 点影响力，每洲最多新投 3 点。提交后不能修改，双方都提交才公开。',
  '控制｜每回合开始时，各洲原有影响力减少 1 点，最低为 0。加上新投入后，双方影响力一比一抵消。有剩余的一方控制该洲，持平则无人控制。',
  '危机｜如果双方在同一洲各新投 3 点，该洲爆发危机。无论原有影响力多高，双方在该洲的影响力都清零，本轮无人得分。',
  '计分｜每回合结算时，每控制一洲得 1 分，焦点洲改为 3 分。同时控制焦点洲和协作洲再加 1 分。六回合后总分高者胜，同分时末轮控制洲数多者胜，再平则和局。',
].join('\n')

const empty = () => regions.map(() => 0)
function checkSeat(seat) {
  if (seat !== 0 && seat !== 1) throw new Error('座位无效')
}

export function create() {
  const schedule = [...events]
  for (let i = schedule.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = schedule[i]
    schedule[i] = schedule[j]
    schedule[j] = tmp
  }
  return {
    schedule, round: 1, pending: [null, null], scores: [0, 0],
    influence: [empty(), empty()], history: [], log: [], outcome: null,
  }
}

export function result(state) {
  return state.outcome && { ...state.outcome }
}

export function logs(state) {
  return [...state.log]
}

function decay(state) {
  return state.influence.map(row => row.map(x => Math.max(0, x - 1)))
}

// This allowlist is the only projection sent to a player. The history contains
// completed rounds only. A pending plan is visible solely to its owner.
export function view(state, seat) {
  checkSeat(seat)
  return structuredClone({
    round: state.round, seat, budget, cap, scores: state.scores,
    influence: state.influence, carry: state.outcome ? state.influence : decay(state),
    ready: state.pending.map(Boolean), plan: state.pending[seat],
    event: state.schedule[state.round - 1], schedule: state.schedule,
    history: state.history, result: state.outcome,
  })
}

function finish({ scores, influence }) {
  const points = scores.join(' 比 ')
  if (scores[0] !== scores[1]) {
    const winner = scores[0] > scores[1] ? 0 : 1
    return { winner, reason: `蓝红总分 ${points}，${sides[winner]}获胜。` }
  }
  const areas = influence.map(row => row.filter(n => n > 0).length)
  if (areas[0] !== areas[1]) {
    const winner = areas[0] > areas[1] ? 0 : 1
    return { winner, reason: `蓝红总分 ${points}，末轮控制洲数 ${areas.join(' 比 ')}，${sides[winner]}获胜。` }
  }
  return { winner: null, reason: `蓝红总分 ${points}，末轮各控制 ${areas[0]} 洲，双方和局。` }
}

function balance(advantage, mine, theirs) {
  return mine === cap && theirs === cap ? 0 : advantage + mine - theirs
}

function resolve(state) {
  const { round, pending: plans } = state
  const event = state.schedule[round - 1]
  const carry = decay(state)
  const crises = []
  const influence = [empty(), empty()]
  const gain = [0, 0]
  for (let i = 0; i < regions.length; i++) {
    if (plans[0][i] === cap && plans[1][i] === cap) crises.push(i)
    const net = balance(carry[0][i] - carry[1][i], plans[0][i], plans[1][i])
    if (net === 0) continue
    const owner = net > 0 ? 0 : 1
    influence[owner][i] = Math.abs(net)
    gain[owner] += i === event.focus ? 3 : 1
  }
  for (const seat of [0, 1]) {
    if (influence[seat][event.focus] && influence[seat][event.partner]) gain[seat]++
    state.scores[seat] += gain[seat]
  }
  const crisisText = crises.length ? ' · ' + crises.map(i => regions[i]).join('、') + '发生危机' : ''
  state.log.push(`${event.title} · 蓝方 +${gain[0]} 分，红方 +${gain[1]} 分${crisisText}`)
  state.history.push({ round, event, plans, carry, influence, gain, crises })
  state.influence = influence

  if (round === state.schedule.length) {
    state.outcome = finish(state)
    state.log.push(state.outcome.reason)
  } else {
    state.round++
    state.pending = [null, null]
  }
}

export function play(state, seat, action) {
  checkSeat(seat)
  if (state.outcome) throw new Error('对局已结束')
  if (action?.round !== state.round) throw new Error('回合已更新，请刷新棋盘')
  if (state.pending[seat]) throw new Error('本回合已提交部署')
  const plan = action.plan
  if (!Array.isArray(plan) || plan.length !== regions.length) throw new Error('请为六大洲分配影响力')
  let total = 0
  for (const x of plan) {
    if (!Number.isInteger(x) || x < 0 || x > cap) throw new Error('每洲只能投入 0 至 3 点整数影响力')
    total += x
  }
  if (total !== budget) throw new Error('每回合必须正好投入 7 点影响力')
  const next = structuredClone(state)
  next.pending[seat] = [...plan]
  next.log.push(`第 ${state.round} 回合 · ${sides[seat]}已提交部署`)
  if (next.pending.every(Boolean)) resolve(next)
  return next
}

// Enumerate the small action space once, without any game-specific information.
function allocations(left, count) {
  if (!count) return left === 0 ? [[]] : []
  const out = []
  for (let x = Math.max(0, left - cap * (count - 1)); x <= Math.min(cap, left); x++) {
    for (const rest of allocations(left - x, count - 1)) out.push([x, ...rest])
  }
  return out
}
const options = allocations(budget, regions.length)

export function bot(state, seat) {
  const me = view(state, seat)
  if (me.result || me.plan) return null
  const { round, event, carry, schedule } = me
  const next = schedule[round]
  // Estimate the opponent's bids separately by region. A focus is often heavily
  // contested. Future leads matter only if they can survive next round's decay.
  const estimates = regions.map((_, i) => {
    const lead = carry[seat][i] - carry[1 - seat][i]
    const focal = i === event.focus
    const weights = focal ? [0.11, 0.17, 0.30, 0.42] :
      i === event.partner ? [0.2, 0.35, 0.3, 0.15] : [0.32, 0.41, 0.2, 0.07]
    return weights.map((_, mine) => {
      let value = 0, win = 0, loss = 0
      weights.forEach((p, theirs) => {
        const net = balance(lead, mine, theirs)
        const retained = Math.max(Math.abs(net) - 1, 0)
        if (net > 0) win += p
        if (net < 0) loss += p
        const future = next ? Math.min(3, retained) * (next.focus === i ? 0.65 : 0.31) : 0
        value += p * Math.sign(net) * ((focal ? 3 : 1) + future)
      })
      return { value, win, loss }
    })
  })
  // Softmax sampling keeps the opponent unpredictable without reading its plan.
  let best = -Infinity, choice
  for (const plan of options) {
    let utility = 0
    for (let i = 0; i < plan.length; i++) utility += estimates[i][plan[i]].value
    const focus = estimates[event.focus][plan[event.focus]]
    const partner = estimates[event.partner][plan[event.partner]]
    utility += focus.win * partner.win - focus.loss * partner.loss
    utility -= 0.24 * Math.log(-Math.log(Math.max(Number.EPSILON, Math.random())))
    if (utility > best) {
      best = utility
      choice = plan
    }
  }
  return { round, plan: [...choice] }
}
