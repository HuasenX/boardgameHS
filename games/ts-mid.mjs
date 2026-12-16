// Twilight Struggle, Deluxe. Mid War events. Each pending choice lives on e,
// never in module scope, so a room can resume in the middle of a card.
import { ids, countries, control, status } from './ts-map.mjs'
import { cards } from './ts-cards.mjs'
import { unclaimedChina, blockedByChina } from './ts-china.mjs'

const USSR = 0, US = 1
const side = ['苏联','美国']
const regions = ['eu','as','af','ca','sa','me']
const latin = id => ['ca','sa'].includes(countries[id].region)
const opec = ['egypt','iran','libya','saudiarabia','iraq','gulfstates','venezuela']
const revolution = ['sudan','iran','iraq','egypt','libya','saudiarabia','syria','jordan']
const country = id => ({value:id, country:id, label:countries[id].name})
const card = id => ({value:id, card:id, label:cards[id].name})
const done = label => ({value:'done',label})
const levels = [1,2,3,4,5].map(value=>({value,label:'DEFCON '+value+(value===1?'（核战）':'')}))
function remove(list,id) {
  const pos=list.indexOf(id)
  if(pos<0) throw Error('牌已不在原处')
  list.splice(pos,1)
}
function transfer(s,h,p,up){
  s.china = p
  s.chinaUp = up
  h.log(side[p]+'获得中国牌'+(up?'（正面朝上）':'（背面朝上）'))
}

// Recompute eligibility after each placement. Removals stop when no target
// remains, even when the printed total has not been met.
function distribute(s,e,h,choice,{seat,targets,count,cap,amount=1,optional=false,title}){
  if(choice==='done') return
  e.used ??= {}
  e.left ??= count
  if(choice!==undefined){
    if(!targets.includes(choice) || (e.used[choice]??0)>=cap || (amount<0&&!s.inf[choice][seat]))
      throw Error('不能选择这个国家')
    h.add(seat,choice,amount)
    e.used[choice]=(e.used[choice]??0)+1
    e.left--
  }
  if(e.left===0) return
  const opts=targets.filter(c=>(e.used[c]??0)<cap && (amount>0||s.inf[c][seat]>0)).map(country)
  if(!opts.length) return
  e.allocation={seat,delta:amount,left:e.left,cap}
  if(optional) opts.push(done('结束放置'))
  return h.ask(e.p,title+'（还可选 '+e.left+' 次）',opts)
}

function brushWar(s,e,h,choice){
  const p=e.p, enemy=1-p
  // NATO protects US-controlled Europe from Brush War. West Germany and
  // France, with separate NATO exceptions, are not eligible by stability.
  const legal=ids.filter(c=>countries[c].stability<=2 &&
    !(countries[c].region==='eu' && s.flags[21] && control(s,c)===US))
  const penalty=c=>countries[c].links.filter(n=>control(s,n)===enemy).length
  if(choice===undefined){
    const opts=legal.map(c=>({...country(c),label:countries[c].name+'（掷出 '+(3+penalty(c))+' 或更高）'}))
    return h.ask(p,'选择稳定度为 1 或 2 的国家进行局部战争',opts)
  }
  if(!legal.includes(choice)) throw Error('不能在此发动局部战争')
  const roll=h.roll(), mod=penalty(choice), win=roll-mod>=3
  h.log('局部战争 · '+countries[choice].name+'，掷骰 '+roll+' − '+mod+(win?'，成功':'，失败'))
  h.mil(p,3)
  if(win){
    const n=s.inf[choice][enemy]
    if(n){h.add(enemy,choice,-n); h.add(p,choice,n)}
    h.vp(p,1)
  }
}

function summit(s,e,h,choice){
  if(choice!==undefined){
    if(choice!==s.defcon) h.defcon(choice)
    return
  }
  const bonus=[0,0], dice=[h.roll(),h.roll()]
  for(const region of regions){
    const ranks=status(s,region)
    for(const p of [USSR,US]) if(ranks[p]>=2) bonus[p]++
  }
  const diff=(dice[1]+bonus[1])-(dice[0]+bonus[0])
  h.log('峰会 · 苏联 '+dice[0]+' + '+bonus[0]+'，美国 '+dice[1]+' + '+bonus[1]+(diff===0?'，平手':''))
  if(diff===0) return
  const winner=diff>0?US:USSR
  h.vp(winner,2)
  if(Math.abs(s.vp)>=20) return
  return h.ask(winner,'峰会胜方可调整一级 DEFCON 或保持不变',levels.filter(l=>Math.abs(l.value-s.defcon)<=1)
    .map(l=>l.value===s.defcon?{value:s.defcon,label:'保持 DEFCON '+s.defcon}:l))
}

function missileEnvy(s,e,h,choice){
  const p=e.p, enemy=1-p, hand=s.hands[enemy]
  if(!hand.some(id=>cards[id].ops>0)) return false
  const highest=Math.max(...hand.map(id=>cards[id].ops))
  const tied=hand.filter(id=>cards[id].ops===highest)
  if(choice===undefined && tied.length>1)
    return h.ask(enemy,'选择一张操作值最高的牌交换',tied.map(card))
  const id=choice??tied[0]
  if(!tied.includes(id)) throw Error('需交换操作值最高的牌')
  // Exchange before resolving the received event. This matters for random
  // draws and hand reveals inside that event (FAQ, Missile Envy).
  remove(hand,id)
  hand.push(49)
  e.keep=true
  s.flags[49]=enemy
  h.log(side[enemy]+'以「'+cards[id].name+'」换得「'+cards[49].name+'」')
  if(cards[id].side===enemy){
    s.discard.push(id)
    h.free(p,h.ops(p,id))
  } else h.trigger(id,p)
}

function grainSales(s,e,h,choice){
  const hand=s.hands[USSR]
  if(!hand.length || choice==='done'){
    h.log(hand.length?'美国归还抽中的牌':'苏联没有手牌')
    h.free(US,h.ops(US,67))
    return
  }
  if(choice===undefined){
    e.drawn=hand[h.rand(hand.length)]
    return h.ask(US,'选择打出抽中的牌，或归还并使用本牌行动点',[
      {...card(e.drawn),label:'打出「'+cards[e.drawn].name+'」'},
      done('归还并使用 '+h.ops(US,67)+' 点行动')
    ])
  }
  if(choice!==e.drawn) throw Error('只能打出抽中的牌')
  remove(hand,choice)
  if(choice===49) delete s.flags[49]
  h.play(choice,US)
}

// #77 and #108 make the player commit the entire discard set before new
// cards enter the hand or the remaining hidden cards get shuffled back.
function chooseDiscards(s,e,h,choice,tehran){
  if(choice===undefined){
    if(tehran && !ids.some(c=>countries[c].region==='me' && control(s,c)===US)) return false
    e.pool=[]
    if(tehran){
      for(let i=0;i<5;i++){
        if(!s.deck.length) h.refill()
        if(!s.deck.length) break
        e.pool.push(s.deck.pop())
      }
    } else e.pool=[...s.hands[US]]
    e.picks=[]
  } else if(choice!=='done'){
    remove(e.pool,choice)
    e.picks.push(choice)
  }
  if(choice!=='done' && e.pool.length){
    const action=tehran?'选择要公开弃掉的牌，其余洗回牌库':'选择要换掉的手牌，确认后一起补抽'
    const opts=e.pool.map(id=>({...card(id),label:'弃掉「'+cards[id].name+'」'}))
    opts.push(done(e.picks.length?'确认弃掉 '+e.picks.length+' 张':'不弃牌'))
    return h.ask(US,action+'（已选 '+e.picks.length+' 张）',opts)
  }
  if(tehran){
    for(const id of e.picks){
      h.log('美国公开弃掉「'+cards[id].name+'」')
      s.discard.push(id)
    }
    s.deck.push(...e.pool)
    h.shuffle(s.deck)
  } else {
    for(const id of e.picks) h.discard(US,id)
    if(e.picks.length) h.draw(US,e.picks.length)
  }
}

function che(s,e,h,choice){
  const legal=()=>ids.filter(c=>c!==e.first && !countries[c].bg &&
    (latin(c)||countries[c].region==='af') && s.inf[c][US]>0 && h.canCoup(USSR,c,{}))
  if(choice==='done') return
  if(choice!==undefined){
    if(!legal().includes(choice)) throw Error('不能在此进行政变')
    // The card does not say "free coup". Both attempts count for military
    // operations, even though the second is conditional on a successful first.
    const removed=h.coup(USSR,choice,h.ops(USSR,107),{})
    if(e.first || !removed || s.flags[40]===USSR) return
    e.first=choice
  }
  const opts=legal().map(country)
  if(!opts.length) return
  opts.push(done('不再政变'))
  return h.ask(USSR,e.first?'可在另一个符合条件的国家政变':'可在非洲、中美洲或南美洲的非战场国政变',opts)
}

export function event(s,e,h,choice){
  if(blockedByChina(s,e.p,e.id)) return false
  const p=e.p, f=s.flags
  const put=(seat,n,...targets)=>targets.forEach(c=>h.add(seat,c,n))
  const give=spec=>distribute(s,e,h,choice,{seat:p,...spec})
  switch(e.id){
    case 36: return brushWar(s,e,h,choice)
    case 39:
      if(s.mil[p]>s.mil[1-p]) h.vp(p,s.mil[p]>=s.defcon?3:1)
      break
    case 40:
      f[40]=1-p
      h.defcon(2)
      break
    case 41: case 44: case 51:
      f[e.id]=true
      break
    case 42:
      f[42]=true
      delete f[106]
      break
    case 43:
      if(choice===undefined){
        h.defcon(Math.min(5,s.defcon+2))
        f[43]=true
        const opts=s.discard.filter(id=>!cards[id].scoring).map(card)
        if(opts.length) return h.ask(p,'可公开取回一张非计分牌',[...opts,done('不取牌')])
      } else if(choice!=='done'){
        if(cards[choice].scoring) throw Error('不能取回计分牌')
        remove(s.discard,choice)
        s.hands[p].push(choice)
        h.log(side[p]+'取回「'+cards[choice].name+'」')
      }
      break
    case 45: return summit(s,e,h,choice)
    case 46:
      if(choice===undefined) return h.ask(p,'选择 DEFCON 等级，并获得 5 点军事行动',levels)
      h.mil(p,5)
      h.defcon(choice)
      break
    case 47:
      if(choice===undefined) return h.ask(p,'在一个中美洲或南美洲国家增加 2 点影响力',ids.filter(latin).map(country))
      h.add(p,choice,2)
      h.free(p,h.ops(p,47),{modes:['coup','realign'],targets:ids.filter(latin),ignoreDefcon:true,noMil:true})
      break
    case 48: {
      const count=seat=>ids.filter(c=>countries[c].bg && control(s,c)===seat).length
      if(count(US)<=count(USSR)) return false
      h.vp(US,2)
      break
    }
    case 49: return missileEnvy(s,e,h,choice)
    case 50:
      f[50]=true
      h.defcon(s.defcon-1)
      break
    case 52: put(USSR,2,'seafricanstates','angola');break
    case 53:
      if(choice===undefined) return h.ask(USSR,'选择南非动乱的影响力分配方式',[
        {value:'all',label:'南非增加 2 点'},
        {value:'split',label:'南非增加 1 点，邻国共增加 2 点'}
      ])
      if(choice==='all'){h.add(USSR,'southafrica',2);break}
      if(choice==='split'){h.add(USSR,'southafrica',1);choice=undefined}
      return give({targets:countries.southafrica.links.filter(c=>countries[c]),count:2,cap:2,title:'在南非邻国增加 1 点苏联影响力'})
    case 54: h.add(USSR,'chile',2);break
    case 55:
      if(f[96]) return false
      f[55]=true
      h.add(USSR,'westgermany',1)
      h.vp(USSR,1)
      break
    case 56:
      if(f[110]) return false
      if(choice!==undefined) {
        h.add(US,choice,-s.inf[choice][US])
        if(e.first) break
        e.first=choice
      }
      return h.ask(USSR,'移除'+(e.first?'第二个':'第一个')+'国家的全部美国影响力',revolution.filter(c=>c!==e.first).map(country))
    case 57:
      h.defcon(Math.min(5,s.defcon+1))
      h.free(p,h.ops(p,57))
      break
    case 58:
      if(s.china===US) transfer(s,h,USSR,true)
      else h.vp(USSR,1)
      break
    case 59:
      if(f[97]) return false
      f[59]=true
      break
    case 60:
      f[60]=true
      h.vp(USSR,1)
      break
    case 61:
      if(f.oil || f[86]) return false
      h.vp(USSR,opec.filter(c=>control(s,c)===USSR).length)
      break
    case 62:
      s.revealed[US]=[...s.hands[US]]
      h.free(USSR,h.ops(USSR,62))
      break
    case 63: return give({targets:ids.filter(c=>countries[c].region==='af'||countries[c].sea),count:4,cap:1,title:'在非洲或东南亚不同国家各增加 1 点美国影响力'})
    case 64: put(US,1,'panama','costarica','venezuela');break
    case 65:
      f[65]=true
      put(US,1,'israel','jordan','egypt')
      h.vp(US,1)
      break
    case 66:
      return give({targets:ids.filter(c=>!s.inf[c][US]&&!s.inf[c][USSR]),count:3,cap:1,optional:true,title:'在双方均无影响力的国家增加 1 点美国影响力'})
    case 67: return grainSales(s,e,h,choice)
    case 68:
      f[68]=true
      h.add(USSR,'poland',-2)
      h.add(US,'poland',1)
      break
    case 69: f[69]=p;break
    case 70: return give({targets:ids.filter(latin),count:2,cap:2,title:'在中美洲或南美洲增加 1 点美国影响力'})
    case 71:
      if(s.china===US || unclaimedChina(s)) h.vp(US,2)
      else transfer(s,h,US,false)
      break
    case 72:
      h.add(USSR,'egypt',-s.inf.egypt[USSR])
      h.add(US,'egypt',1)
      break
    case 73:
      f[73]=true
      e.keep=true
      break
    case 74:
      return give({seat:USSR,targets:ids.filter(c=>countries[c].region!=='eu'),count:4,cap:2,amount:-1,title:'在欧洲以外移除 1 点苏联影响力，每国最多 2 点'})
    case 75: return give({targets:ids.filter(c=>countries[c].region==='ca'),count:3,cap:2,title:'在中美洲增加 1 点苏联影响力，每国最多 2 点'})
    case 76:
      if(s.china===USSR){transfer(s,h,US,true);break}
      // With no holder during the Civil War, the US still gets the influence branch.
      return give({targets:ids.filter(c=>countries[c].region==='as'),count:4,cap:2,title:'在亚洲增加 1 点美国影响力，每国最多 2 点'})
    case 77: return chooseDiscards(s,e,h,choice,false)
    case 78: h.vp(US,ids.filter(c=>latin(c) && countries[c].bg && control(s,c)===US).length);break
    case 80:
      if(s.space[p]>=s.space[1-p]) return false
      h.space(p,2)
      break
    case 107: return che(s,e,h,choice)
    case 108: return chooseDiscards(s,e,h,choice,true)
    default: throw Error('未识别的中期事件 '+e.id)
  }
}
