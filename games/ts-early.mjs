// Early War events from the supplied Deluxe card list and game-engine FAQ.
// The engine resolves scoring, the China card and headline cancellation.
// e is serialized with the room between each choice. Never retain callbacks.
import { countries, ids, control } from './ts-map.mjs'
import { cards } from './ts-cards.mjs'
import { unclaimedChina, blockedByChina } from './ts-china.mjs'

const USSR = 0, US = 1
const sides = ['苏联', '美国']
const east = ids.filter(id => countries[id].east)
const west = ids.filter(id => countries[id].west)
const europe = ids.filter(id => countries[id].region === 'eu')
const developing = ids.filter(id => countries[id].region === 'af' || countries[id].sea)
const independent = ['yugoslavia', 'romania', 'bulgaria', 'hungary', 'czechoslovakia']
const suez = ['france', 'uk', 'israel']
const place = id => ({value:id, country:id, label:countries[id].name})
const card = id => ({value:id, card:id, label:cards[id].name})
const option = (value,label) => ({value,label})

function choose(h,p,prompt,targets) {
  if (targets.length) return h.ask(p,prompt,targets.map(place))
  h.log('没有符合条件的国家')
}

// Apply an event point-by-point. The event's eligibility overrides ordinary
// influence adjacency and cost rules. A multi-point removal (e.g. #29) uses
// one selection per country, unlike #7 and #28, which select individual points.
function distribute(s,e,h,choice,targets,count,cap,side,delta) {
  e.picks ??= []
  if (choice !== undefined) {
    const change = delta === 'all' ? -s.inf[choice][side] : delta
    h.add(side,choice,change)
    e.picks.push(choice)
  }
  if (e.picks.length >= count) return
  const available = targets.filter(id =>
    (delta > 0 || s.inf[id][side] > 0) &&
    e.picks.filter(pick => pick === id).length < cap)
  if (!available.length) {
    h.log('没有更多符合条件的国家')
    return
  }
  if (delta !== 'all') e.allocation = {seat:side,delta,left:count-e.picks.length,cap}
  const action = delta === 'all' ? '移除全部' : delta > 0 ? '增加' + delta + ' 点' : '移除' + (-delta) + ' 点'
  const limit = cap === 1 ? '每国一次' : '每国最多 ' + cap + ' 点'
  return h.ask(e.p, action + sides[side] + '影响力（' + (e.picks.length+1) + '/' + count + '，' + limit + '）', available.map(place))
}

function grantControl(s,h,p,id) {
  const needed = countries[id].stability + s.inf[id][1-p] - s.inf[id][p]
  if (needed > 0) h.add(p,id,needed)
}

function war(s,e,h,id) {
  const rival = 1-e.p
  const adjacent = countries[id].links.filter(country =>
    country === 'us' ? rival === US :
    country === 'ussr' ? rival === USSR :
    control(s,country) === rival)
  // Only the Arab-Israeli War also counts the target's own control.
  const korea = e.id === 11 && e.p === USSR && unclaimedChina(s)
  const penalty = adjacent.length + Number(e.id === 13 && control(s,id) === rival) + Number(korea)
  if (korea) h.log('中国内战尚未结束 · 朝鲜战争掷骰减 1')
  const die = h.roll()
  const victory = die - penalty >= 4
  h.log(countries[id].name + ' · 掷骰 ' + die + ' − ' + penalty + '，' +
    sides[e.p] + (victory ? '获胜' : '未能获胜'))
  h.mil(e.p,2)
  if (victory) {
    const amount = s.inf[id][rival]
    if (amount) {
      h.add(rival,id,-amount)
      h.add(e.p,id,amount)
    }
    h.vp(e.p,2)
  }
}

function fiveYearPlan(s,h) {
  const hand = s.hands[USSR].filter(id => id !== 6)
  if (!hand.length) {
    h.log('苏联无牌可弃')
    return
  }
  const id = hand[h.rand(hand.length)]
  h.log('五年计划 · 苏联随机弃掉《' + cards[id].name + '》')
  if (cards[id].side === US) {
    // The nested event owns disposal, including removal if starred.
    s.hands[USSR].splice(s.hands[USSR].indexOf(id),1)
    h.trigger(id,USSR)
  } else h.discard(USSR,id)
}

function blockade(s,h,choice) {
  if (choice === undefined) {
    const options = s.hands[US].filter(id => id !== 6 && h.ops(US,id) >= 3).map(card)
    if (options.length) return h.ask(US,'弃掉一张行动值至少为 3 的牌，或移除西德全部美国影响力',[
      ...options, option('lose','移除西德全部美国影响力')
    ])
  } else if (choice !== 'lose') {
    h.discard(US,choice)
    return
  }
  h.add(US,'westgermany',-s.inf.westgermany[US])
}

function olympics(s,e,h,choice) {
  if (choice === undefined) return h.ask(1-e.p,'是否参加' + sides[e.p] + '主办的奥运会？',[
    option('enter','参加，双方掷骰，主办方加 2'),
    option('boycott','抵制，DEFCON 降 1，主办方获 4 行动点')
  ])
  if (choice === 'boycott') {
    h.defcon(s.defcon - 1)
    if (s.defcon > 1) h.free(e.p,h.ops(e.p,20,4))
    return
  }
  let sponsor,guest
  do {
    sponsor = h.roll() + 2
    guest = h.roll()
    h.log('奥运会 · ' + sides[e.p] + ' ' + (sponsor-2) + ' + 2，' +
      sides[1-e.p] + ' ' + guest + (sponsor === guest ? '，平局重掷' : ''))
  } while (sponsor === guest)
  h.vp(sponsor > guest ? e.p : 1-e.p,2)
}

function intervention(s,e,h,choice) {
  if (e.headline) return false
  if (choice === undefined) {
    const opposing = s.hands[e.p].filter(id => cards[id].side === 1-e.p)
    if (!opposing.length) return false
    return h.ask(e.p,'选择一张对手事件牌，取消事件并使用其行动点',opposing.map(card))
  }
  const ops = h.ops(e.p,choice)
  h.discard(e.p,choice)
  if (s.flags[60]) h.vp(USSR,1,60)
  h.free(e.p,ops)
}

function relocate(s,e,h,choice) {
  e.taken ??= 0
  if (!e.placing) {
    if (choice !== undefined && choice !== 'stop') {
      h.add(USSR,choice,-1)
      e.taken++
    }
    const available = ids.filter(id => s.inf[id][USSR] > 0)
    if (choice !== 'stop' && e.taken < 4 && available.length)
      return h.ask(USSR,'移出苏联影响力（已移出 ' + e.taken + '/4 点）',[
        ...available.map(place),
        option('stop',e.taken ? '开始重新部署' : '不移动影响力')
      ])
    if (!e.taken) return
    e.placing = true
    choice = undefined
  }
  const targets = ids.filter(id => control(s,id) !== US)
  return distribute(s,e,h,choice,targets,e.taken,2,USSR,1)
}

function cambridge(s,h,choice) {
  if (s.turn >= 8) return false
  if (choice === undefined) {
    const scores = s.hands[US].filter(id => cards[id].scoring)
    h.log('剑桥五杰 · 美国计分牌：' + (scores.map(id => cards[id].name).join('、') || '无'))
    if (!scores.length) return
    const regions = scores.map(id => id === 38 ? 'sea' : cards[id].scoring)
    const targets = ids.filter(id => regions.includes(countries[id].region) ||
      (regions.includes('sea') && countries[id].sea))
    return h.ask(USSR,'在已展示的一处计分区域增加 1 点苏联影响力',[
      ...targets.map(place),option('pass','不放置')
    ])
  }
  if (choice !== 'pass') h.add(USSR,choice,1)
}

export function event(s,e,h,choice) {
  if (blockedByChina(s,e.p,e.id)) return false
  const f = s.flags
  switch (e.id) {
    case 4:
      h.defcon(s.defcon - 1)
      if (s.defcon > 1) h.vp(US,5-s.defcon)
      return
    case 5:
      return fiveYearPlan(s,h)
    case 7:
      if (f[83]) return false
      return distribute(s,e,h,choice,west,3,2,US,-1)
    case 8:
    case 12: {
      const id = e.id === 8 ? 'cuba' : 'romania'
      h.add(US,id,-s.inf[id][US])
      grantControl(s,h,USSR,id)
      return
    }
    case 9:
      h.add(USSR,'vietnam',2)
      f[9] = true
      return
    case 10:
      return blockade(s,h,choice)
    case 11:
      return war(s,e,h,'southkorea')
    case 13:
      if (f[65]) return false
      return war(s,e,h,'israel')
    case 14:
      return distribute(s,e,h,choice,east.filter(id => control(s,id) !== US),4,1,USSR,1)
    case 15:
      h.add(USSR,'egypt',2)
      h.add(US,'egypt',-Math.ceil(s.inf.egypt[US]/2))
      return
    case 16:
      f[16] = true
      if (!e.path) {
        if (choice === undefined) return h.ask(USSR,'选择华沙条约的效果',[
          option('remove','移除东欧四国的全部美国影响力'),
          option('add','在东欧增加 5 点苏联影响力，每国最多 2 点')
        ])
        e.path = choice
        choice = undefined
      }
      return e.path === 'remove'
        ? distribute(s,e,h,choice,east,4,1,US,'all')
        : distribute(s,e,h,choice,east,5,2,USSR,1)
    case 17:
      h.add(US,'france',-2)
      h.add(USSR,'france',1)
      f[17] = true
      return
    case 18:
      h.space(e.p)
      return
    case 19:
      if (choice === undefined) return choose(h,US,'移除欧洲一个双方均未控制的国家的全部苏联影响力',
        europe.filter(id => control(s,id) == null && s.inf[id][USSR] > 0))
      h.add(USSR,choice,-s.inf[choice][USSR])
      return
    case 20:
      return olympics(s,e,h,choice)
    case 21:
      if (!f[16] && !f[23]) return false
      f[21] = true
      return
    case 22:
      if (choice === undefined) return choose(h,US,'选择一国，将美国影响力补至与苏联相同',
        independent.filter(id => s.inf[id][USSR] > s.inf[id][US]))
      h.add(US,choice,s.inf[choice][USSR]-s.inf[choice][US])
      return
    case 23:
      f[23] = true
      return distribute(s,e,h,choice,west.filter(id => control(s,id) !== USSR),7,1,US,1)
    case 24:
      if (choice === undefined) return choose(h,e.p,'印巴战争 · 选择被进攻的国家',['india','pakistan'])
      return war(s,e,h,choice)
    case 25:
    case 35:
    case 106:
      f[e.id] = true
      return
    case 26:
      s.revealed[USSR] = [...s.hands[USSR]]
      h.free(US,h.ops(US,26))
      return
    case 27:
      grantControl(s,h,US,'japan')
      f[27] = true
      return
    case 28:
      return distribute(s,e,h,choice,suez,4,2,US,-1)
    case 29:
      return distribute(s,e,h,choice,east,3,1,USSR,s.turn >= 8 ? -2 : -1)
    case 30:
      return distribute(s,e,h,choice,developing,4,1,USSR,1)
    case 31:
      // The pile can be reshuffled in the same turn, so both sides may
      // suffer one or more independent reductions at once.
      f.purgeBySeat ??= [0,0]
      f.purgeCount = ++f.purgeBySeat[1-e.p]
      f[31] = 1-e.p
      return
    case 32:
      return intervention(s,e,h,choice)
    case 33:
      return relocate(s,e,h,choice)
    case 34:
      h.vp(e.p,s.defcon-2)
      h.defcon(Math.min(5,s.defcon+2))
      return
    case 103:
      if (!e.headline && e.actor === USSR && s.active === USSR) h.vp(US,1)
      return
    case 104:
      return cambridge(s,h,choice)
    case 105:
      if (control(s,'uk') !== US) return false
      if (choice === undefined) return f[21]
        ? choose(h,US,'在西欧一国增加 2 点美国影响力，并获得 2 VP',west)
        : choose(h,US,'在英国邻国增加 1 点美国影响力',countries.uk.links.filter(id => countries[id]))
      h.add(US,choice,f[21] ? 2 : 1)
      if (f[21]) h.vp(US,2)
      return
    default:
      return false
  }
}
