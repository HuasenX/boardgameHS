// One-ply opponent. This module deliberately operates on the same filtered view
// and legal options that a human sees. No game state, deck order or RNG access.
import {cards} from './ts-cards.mjs'
import {blockedByChina, canPlaceChina} from './ts-china.mjs'
import {countries, ids, control, score} from './ts-map.mjs'

const crisis = [4,50,89] // direct DEFCON decreases
const dangerous = [26,62,67,91,96] // opponent may get a coup
const valuable = [8,9,10,19,23,27,30,33,36,42,44,47,56,57,63,65,66,67,73,74,76,77,85,86,87,89,90,96,98,107]
const gateways = ['france','italy','iran','pakistan','thailand','malaysia','laos','brazil','angola','algeria','venezuela']
const opec = ['egypt','iran','libya','saudiarabia','iraq','gulfstates','venezuela']

export function choose(v,p) {
  const {options,hand,inf,flags:f,defcon:d,turn,ar,mode,prompt=''} = v
  if (!options?.length) return -1
  if (options.length === 1) return 0
  const enemy = 1-p, sign = p ? 1 : -1, lead = sign*v.vp
  const urgent = new Set(hand.map(i=>cards[i].scoring).filter(Boolean))
  const rounds = (turn < 4 ? 6 : 7) - ar + 1
  const nuclear = d === 2 && v.active === p
  const coupFatal = c => f[40] === p || (nuclear && c.bg && !(p === 1 && f[41]))
  const canNukeByCoup = (actor,id) => {
    if(f[40]===actor || actor===1 && f[41]) return false
    if(id===91) return inf.cuba[1]>0
    return ids.some(k=>countries[k].bg && inf[k][1-actor] &&
      (id===96 ? countries[k].region==='eu' : ['sa','ca','af'].includes(countries[k].region)))
  }
  const badDraw = id=>cards[id].side===enemy &&
    (crisis.includes(id) || id===67 || dangerous.includes(id) && canNukeByCoup(enemy,id))
  const exposed = hand.some(badDraw)
  const bgCount = seat => ids.filter(id=>countries[id].bg && control(v,id)===seat).length
  const points = (region,position=v) => {
    const {vp,winner} = score(position,region)
    return winner === null ? sign*vp : winner===p ? 40 : -40
  }
  function scoreValue(id) {
    const delta = points(cards[id].scoring)
    if (lead + delta >= 20) return 500
    if (lead + delta <= -20) return -200
    if (v.phase === 'action' && urgent.size >= rounds) return 180 + delta
    if (delta > 0) return 41 + 3*delta
    return delta === 0 ? 20 : 7 + 2*delta + ar
  }
  // A common scale compares the immediate event with spending the card for
  // operations. Repeatedly drawing an enemy DEFCON card is particularly costly.
  function eventValue(id) {
    const c=cards[id]
    if (blockedByChina(v,c.side??p,id)) return -40
    if (c.scoring) return scoreValue(id)
    if (crisis.includes(id) && d===2) return -500
    if (c.side===enemy) return -35
    switch(id){
      case 5: return d===2 && !p && exposed ? -90 : 14
      case 20: case 45: return d===2 ? -90 : 9
      case 4: return (6-d)*9
      case 7: return f[83] ? -1 : 20
      case 10: return inf.westgermany[1]>=3 ? 26 : 4
      case 13: return f[65] ? -1 : 14
      case 18: return v.space[p]<8 ? 23 : 0
      case 19: return ids.some(k=>countries[k].region==='eu' && !Number.isInteger(control(v,k)) && inf[k][0]>=2) ? 30 : 0
      case 21: return f[16] || f[23] ? 14 : 0
      case 25: case 31: case 51: return 6*Math.max(0,rounds-1)
      case 27: return control(v,'japan')===1 ? 4 : 23
      case 32: return (p && f[50] || d===2 && exposed) ? 96 : hand.some(k=>cards[k].side===enemy && cards[k].ops>=2) ? 24 : 0
      case 34: return (d-2)*9
      case 39: return v.mil[p]>v.mil[enemy] ? (v.mil[p]>=d ? 26 : 10) : 0
      case 40: return d>3 ? 20 : 5
      case 41: return d===2 && rounds>2 ? 28 : 3
      case 43: return v.discard?.some(k=>cards[k].side===p && cards[k].ops>=3) ? 21 : 7
      case 46: return v.mil[p]<2 && rounds<=2 ? 26 : 7
      case 48: return bgCount(p)>bgCount(enemy) ? 26 : 0
      case 49: return d===2 ? 2 : 19
      case 50: return 34
      case 56: return f[110] ? 0 : 26
      case 58: return v.china===enemy ? 24 : 9
      case 61: return f.oil ? 0 : 9*opec.filter(k=>control(v,k)===0).length
      case 71: return 20
      case 78: return 9*ids.filter(k=>countries[k].bg && ['sa','ca'].includes(countries[k].region) && control(v,k)===1).length
      case 80: return v.space[p]<v.space[enemy] ? 25 : 0
      case 84: return 9*Math.floor(inf.libya[0]/2)
      case 85: return v.space[1]>v.space[0] ? 32 : 0
      case 89: case 90: return 32
      case 100: return d===2 && lead>6 ? 600 : -1
      case 101: return f[68] ? 23 : 0
      case 103: return v.phase==='headline' ? 33 : 0
      case 104: return turn>=8 ? 0 : 8
      case 105: return control(v,'uk')===1 ? (f[21] ? 30 : 9) : 0
      default: return valuable.includes(id) ? 24 : 7+c.ops*2
    }
  }

  function playValue(kind,id) {
    const c=cards[id], opposing=c.side===enemy
    const danger=d===2 && (badDraw(id) || id===5 && !p && exposed)
    const risky=opposing && (crisis.includes(id) || dangerous.includes(id))
    // Dispose of cards that may become unplayable when the first coup
    // lowers DEFCON, especially the 1 Ops CIA / Lone Gunman.
    if (kind==='before' && d===3 && risky) return crisis.includes(id) ? 20 : 34
    if (kind==='before' && d===2 && risky && !danger) return 40
    if(kind==='space' || kind==='trap'){
      if (danger || risky && d===3) return 89
      if (opposing) return (valuable.includes(id) ? 32 : 17) - c.ops
      return 3-c.ops
    }
    if(kind==='score') return scoreValue(id)
    if(kind==='event' || kind==='headline') return eventValue(id)
    if(opposing && danger) return crisis.includes(id) ? -500 : -120
    if(opposing && d===3 && kind==='after' && risky) return -90
    if (id===6) return turn===10 ? 2 : 12
    const penalty=opposing ? (valuable.includes(id) ? 14 : 8) : 0
    // If forced to enable an enemy event, act last to repair its damage,
    // except when the action itself must precede a hostile modifier.
    const defer = [31,42,44,93,94,109].includes(id)
    return 5*c.ops+3-penalty+(kind===(defer?'after':'before') ? 1 : 0)
  }

  function countryValue(id) {
    const c=countries[id], own=inf[id][p], other=inf[id][enemy]
    const gap=c.stability+other-own, rival=control(v,id)===enemy
    const priority=(c.bg ? 13 : 2)+(gateways.includes(id)?3:0)+(urgent.has(c.region)?7:0)+(c.sea&&urgent.has('sea')?9:0)
    if (v.phase==='setup'){
      const plan=p ? {westgermany:4, italy:3} : {poland:4,eastgermany:4,yugoslavia:1}
      if (own < plan[id]) return 100+(plan[id]-own)
    }
    if(prompt.includes('穿梭外交') && id==='japan') return 100
    if(mode==='coup' || /政变/.test(prompt) && !mode){
      if (coupFatal(c)) return -800
      if (v.active===enemy && d===2 && c.bg && !(p===1 && f[41])) return 900
      return priority+Math.min(3,other)*2+Number(rival)*4-6*c.stability
    }
    const neighbor = side=>c.links.filter(k=>control(v,k)===side).length
    if(mode==='realign'){
      const edge=neighbor(p)-neighbor(enemy)+Math.sign(own-other)
      return priority+edge*8+other*2-own*3
    }
    if(/进攻目标|局部战争/.test(prompt)){
      return priority+other*3-neighbor(enemy)*7
    }
    if(/移出苏联影响力/.test(prompt)){
      if (gap===0 || gap>0 && c.bg) return -5
      return 14-priority+Math.min(own,3)
    }
    if(/移除|清除|排除/.test(prompt)) {
      return other ? priority+(rival && other-own===c.stability ? 8 : 0)+Math.min(other,4) : -5
    }
    if(gap<=0) return gap*5+priority*.2
    // Evaluate the exact change from breaking control or gaining control.
    // No copies of the hidden state, only a public influence delta.
    let gain=0
    if (gap===1 || other-own===c.stability){
      const pair=inf[id].slice()
      pair[p]++
      const move={flags:f,inf:{...inf,[id]:pair}}
      gain=points(c.region,move)-points(c.region)
      if(c.sea && urgent.has('sea')) gain+=points('sea',move)-points('sea')
    }
    const access = own===0 && c.links.some(k=>countries[k]?.bg && !inf[k][p]) ? 2 : 0
    return priority+access+Math.min(42,gain*4)+(gap===1?7:0)-gap*1.8-(rival?6:0)
  }

  function rate({value:x,card,country,label}) {
    const match=typeof x==='string' && x.match(/^(ops|event|space|score|trap|after|before|headline):(\d+)$/)
    if(x==='back' || /将导致落败/.test(label)) return -1000
    if(String(x).startsWith('cancel:')){
      const id=x.slice(7)
      const margin=inf[id][p]-inf[id][enemy]-countries[id].stability
      return margin>=2 && d>2 && v.mil[p]<d ? 50 : -1000
    }
    if(v.selectingHeadline && cards[card??x]){
      const id=card??x
      // Only the Space Race advantage can expose the enemy headline early.
      const known=v.headlines?.[enemy]
      if(known && d===3 && crisis.includes(id) && [...crisis,40].includes(known)){
        const first=cards[id].ops>cards[known].ops || (cards[id].ops===cards[known].ops && p===1)
        if(!first) return -900
        if(known!==40) return 900
      }
      if(known && p===1 && id===103 && cards[known].side!==1) return 80
      return eventValue(id)
    }
    if(match) return playValue(match[1],Number(match[2]))
    // This operations-only track has no influence pair or map coordinates.
    if(x==='china' || country==='china') return canPlaceChina(v,p) ? 18+v.chinaPoints*7 : -1000
    if(country || countries[x]) return countryValue(country||x)
    if(card){
      const c=cards[card], bad=c.side===enemy
      if(v.phase==='end') return bad ? 15 : -1
      if(/操作值最高/.test(prompt)) return bad ? -2 : c.side===p ? 5 : 0
      if(/换掉|公开弃掉/.test(prompt)) return bad ? 15 : c.scoring && points(c.scoring)<0 ? 10 : -5
      if(/选择一张对手事件牌/.test(prompt)) return c.ops+30*Number(badDraw(card))+10*Number(crisis.includes(card))
      if(/弃掉一张|债务危机|交换|保留牌/.test(prompt)) return (bad ? 9 : 4)-c.ops
      if(/艾姆斯/.test(prompt)) return bad ? c.ops*4 : -1
      if(/抽中的牌/.test(prompt)) return bad ? -1 : Math.max(eventValue(card),c.ops*4)
      if(/取回/.test(prompt)) return Math.max(eventValue(card),bad ? 0 : c.ops*4)
      if(/星球大战/.test(prompt)) return eventValue(card)
      if(v.phase==='headline' && !v.current) return eventValue(card)
      return (bad ? -10 : 0)+c.ops
    }
    if(typeof x==='number' && /DEFCON|峰会/.test(prompt)){
      if(x===1) return v.active===p ? -1000 : 1000
      return -Math.abs(x-2)
    }
    switch(x){
      case 'end': return lead>6 ? 1000 : -1000
      case 'continue': return 1
      case 'influence': return 24
      case 'coup':
        if(f[40]===p || nuclear && !(p===1 && f[41])) return -100
        if (v.active===enemy && d===2 && canNukeByCoup(p,v.current)) return 900
        return v.mil[p]<d ? 32 : 10
      case 'realign': return 12
      case 'stop': return mode ? -50 : 0
      case 'done': case 'pass': return 0
      case 'lose': return inf.westgermany[1] ? -1 : 10
      case 'decline': return ids.some(k=>countries[k].region==='sa' && inf[k][0]>=2) ? 0 : 11
      case 'boycott': return v.active!==p && d===2 ? 1000 : -2
      case 'enter': return 1
      case 'split': return 2
      case 'add': return 4
      case 'remove': return 2
      default:
        if (urgent.has(x)) return 10
        if(x==='eu' || x==='as') return 5
        if(/放弃|跳过|返回|取消选择/.test(label||'')) return -5
        return 0
    }
  }

  let index=0, best=-Infinity
  for(let i=0;i<options.length;i++){
    const rating=rate(options[i])
    if(rating>best){ index=i; best=rating }
  }
  return index
}
