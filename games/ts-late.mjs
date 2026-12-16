// Late War, Deluxe edition. In particular #98 is the Remix, not the first printing.
import { countries, ids, control } from './ts-map.mjs'
import { cards } from './ts-cards.mjs'

const USSR = 0
const US = 1
const regions = { eu:'欧洲', as:'亚洲', me:'中东', af:'非洲', ca:'中美洲', sa:'南美洲' }
const countryOption = id => ({value:id, label:countries[id].name, country:id})
const cardOption = id => ({value:id, label:cards[id].name, card:id})
const pass = {value:'stop', label:'结束选择'}
const clear = (s,h,p,id) => { if (s.inf[id][p]) h.add(p,id,-s.inf[id][p]) }

// Each place/remove choice is committed independently. The event frame contains
// all intermediate data needed after a disconnect, never a callback or a closure.
function selectCountries(e,h,choice,{count,eligible,apply,prompt,stopAt=[]}) {
  if (choice === 'stop') return
  const picked = e.latePicks ??= []
  if (choice !== undefined) {
    apply(choice)
    picked.push(choice)
  }
  if (picked.length >= count) return
  const options = ids.filter(id=>eligible(id, picked)).map(countryOption)
  if (!options.length) return
  if (e.id===87 || e.id===88 || e.id===99)
    e.allocation = {seat:e.id===87?USSR:US,delta:e.id===87?1:-1,left:count-picked.length,cap:e.id===99?1:2}
  if (stopAt.includes(picked.length)) options.push(pass)
  return h.ask(e.p, prompt + '（已选 ' + picked.length + '/' + count + '）', options)
}

function iranIraqWar(s,e,h,target) {
  const foe = 1 - e.p
  if (target === undefined) {
    return h.ask(e.p,'两伊战争：选择进攻目标',['iran','iraq'].map(countryOption))
  }
  // Per the FAQ a bordering superpower counts as a controlled neighbour.
  const penalty = countries[target].links.filter(id =>
    id === 'ussr' ? foe === USSR : id === 'us' ? foe === US : control(s,id) === foe
  ).length
  const roll = h.roll()
  const won = roll - penalty >= 4
  h.log('两伊战争 · 目标' + countries[target].name + '，掷出 ' + roll + '，邻国修正 −' + penalty + (won ? '，胜利' : '，失败'))
  h.mil(e.p,2)
  if (won) {
    const amount = s.inf[target][foe]
    if (amount) {
      h.add(foe,target,-amount)
      h.add(e.p,target,amount)
    }
    h.vp(e.p,2)
  }
}

export function event(s,e,h,choice) {
  const {id,p} = e
  const f = s.flags
  switch(id) {
    case 82: // Iranian Hostage Crisis
      clear(s,h,US,'iran')
      h.add(USSR,'iran',2)
      f[82] = true
      break
    case 83: // The Iron Lady
      h.add(USSR,'argentina',1)
      clear(s,h,USSR,'uk')
      f[83] = true
      h.vp(US,1)
      break
    case 84: {
      const points = Math.floor(s.inf.libya[USSR]/2)
      if (points) h.vp(US,points)
      break
    }
    case 85: { // Star Wars
      if (s.space[US] <= s.space[USSR]) return false
      if (choice === undefined) {
        const options = s.discard.filter(n=>n!==6 && n!==85 && !cards[n].scoring && !(e.headline && n===32)).map(cardOption)
        if (options.length) return h.ask(US,'星球大战：从弃牌堆选择一张非计分牌，立即执行事件',options)
        h.log('弃牌堆中没有可执行的非计分牌')
        return
      }
      const index = s.discard.indexOf(choice)
      if (index < 0) throw Error('所选卡牌已离开弃牌堆')
      s.discard.splice(index,1)
      h.trigger(choice,US)
      break
    }
    case 86: // North Sea Oil. Only the additional action expires.
      f.oil = true
      f[86] = true
      break
    case 87: {
      f[87] = true
      const ahead = s.vp < 0
      return selectCountries(e,h,choice,{
        count:ahead?6:4, stopAt:ahead?[4]:[],
        eligible:(id,picks)=>countries[id].region==='eu' && picks.filter(x=>x===id).length<2,
        apply:id=>h.add(USSR,id,1),
        prompt:'改革者：在欧洲增加苏联影响力，每国最多 2 点'+(ahead?'，可选 4 或 6 点':'')
      })
    }
    case 88:
      if (choice === undefined) clear(s,h,US,'lebanon')
      return selectCountries(e,h,choice,{
        count:2,
        eligible:id=>countries[id].region==='me' && s.inf[id][US]>0,
        apply:id=>h.add(US,id,-1),
        prompt:'从中东移除美国影响力，可重复选同一国家'
      })
    case 89: // KAL-007. Deluxe allows placement as well as realignment.
      h.defcon(s.defcon-1)
      if (s.defcon <= 1) return
      h.vp(US,2)
      if (control(s,'southkorea') === US) h.free(US,h.ops(US,id),{modes:['influence','realign']})
      break
    case 90:
      h.defcon(Math.min(5,s.defcon+1))
      h.vp(USSR,2)
      if (f[87]) {
        h.log('触发《改革者》 · 苏联获得额外行动点')
        h.free(USSR,h.ops(USSR,id),{modes:['influence','realign']})
      }
      break
    case 91: {
      if (choice === undefined) {
        clear(s,h,US,'nicaragua')
        const options = countries.nicaragua.links.filter(id =>
          countries[id] && h.canCoup(USSR,id,{ignoreDefcon:true})
        ).map(countryOption)
        if (options.length) return h.ask(USSR,'奥尔特加当选：可在尼加拉瓜邻国免费政变一次',[...options,{value:'stop',label:'放弃政变'}])
      } else if (choice !== 'stop') {
        h.coup(USSR,choice,h.ops(USSR,id),{noMil:true,ignoreDefcon:true})
      }
      break
    }
    case 92: { // Terrorism. Do not trigger events or replace the discarded cards.
      const victim = 1-p
      const count = f[82] && victim===US ? 2 : 1
      if (count===2) h.log('触发《伊朗人质危机》 · 美国最多随机弃 2 张牌')
      for (let i=0; i<count; i++) {
        const available = s.hands[victim].filter(n=>n!==6)
        if (!available.length) break
        h.discard(victim,available[h.rand(available.length)])
      }
      break
    }
    case 93: case 109:
      f[id] = true
      break
    case 94:
      if (choice === undefined) return h.ask(US,'切尔诺贝利：指定本回合苏联不能用行动点放置影响力的地区',
        Object.entries(regions).map(([value,label])=>({value,label})))
      f[94] = choice
      h.log('切尔诺贝利 · 本回合限制地区为'+regions[choice])
      break
    case 95: {
      if (!e.debt) {
        if (choice === undefined) {
          const options = s.hands[US].filter(n=>n!==6 && !cards[n].scoring && h.ops(US,n)>=3).map(cardOption)
          if (options.length) return h.ask(US,'拉美债务危机：可弃一张至少 3 行动点的牌来阻止苏联影响力翻倍',
            [...options,{value:'decline',label:'不弃牌'}])
        } else if (choice !== 'decline') {
          h.discard(US,choice)
          return
        }
        e.debt = true
        choice = undefined
      }
      return selectCountries(e,h,choice,{
        count:2,
        eligible:(id,picks)=>countries[id].region==='sa' && s.inf[id][USSR]>0 && !picks.includes(id),
        apply:id=>h.add(USSR,id,s.inf[id][USSR]),
        prompt:'拉美债务危机：选择南美洲国家，将苏联影响力翻倍'
      })
    }
    case 96: {
      delete f[55]
      f[96] = true
      h.add(US,'eastgermany',3)
      h.free(US,h.ops(US,id),{modes:['coup','realign'],targets:ids.filter(k=>countries[k].region==='eu'),ignoreDefcon:true,noMil:true})
      break
    }
    case 97:
      delete f[59]
      f[97] = true
      h.vp(US,1)
      break
    case 98: {
      f[98] = true
      s.revealed[US] = true
      if (choice === undefined) {
        const options = s.hands[US].filter(n=>n!==6).map(cardOption)
        if (options.length) return h.ask(USSR,'奥尔德里奇·艾姆斯：选择一张美国手牌弃掉',options)
      } else h.discard(US,choice)
      break
    }
    case 99:
      if (choice === undefined) h.vp(USSR,1)
      return selectCountries(e,h,choice,{
        count:3, stopAt:[0,1,2],
        eligible:(id,picks)=>countries[id].west && s.inf[id][US]>0 && !picks.includes(id),
        apply:id=>h.add(US,id,-1),
        prompt:'从最多三个西欧国家各移除 1 点美国影响力'
      })
    case 100: {
      if (s.defcon !== 2) return false
      if (choice === undefined) return h.ask(p,'战争游戏：可送给对方 6 分并立即结束，不进行最终计分',[
        {value:'end',label:'送出 6 分，立即结算'}, {value:'continue',label:'继续对局'}
      ])
      if (choice === 'end') {
        s.vp += p === US ? -6 : 6
        h.log('战争游戏 · '+(p===US?'苏联':'美国')+'获得 6 分')
        h.win(s.vp === 0 ? null : s.vp > 0 ? US : USSR,'战争游戏提前终局，跳过最终计分')
      }
      break
    }
    case 101:
      if (!f[68]) return false
      h.add(US,'poland',3)
      break
    case 102:
      return iranIraqWar(s,e,h,choice)
    case 110:
      f[110] = true
      h.add(US,'saudiarabia',2)
      break
    default: throw Error('未知的冷战后期事件：'+id)
  }
}
