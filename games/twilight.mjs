// Deluxe rules engine. The persisted queue contains only JSON. No code or
// client-supplied narrative is ever executed on a player's behalf.
import {cards} from './ts-cards.mjs'
import {ids,countries as C,initial,control,score} from './ts-map.mjs'
import {event as early} from './ts-early.mjs'
import {event as mid} from './ts-mid.mjs'
import {event as late} from './ts-late.mjs'
import {blockedByChina,canPlaceChina,placeChina} from './ts-china.mjs'
import {beginReceipt,endReceipt,influenceOffer,offer,rememberPlacement,restorePlacement} from './ts-decisions.mjs'
import {choose} from './ts-ai.mjs'

export const rules=[
'版本｜豪华版标准开局，可选择是否加入 7 张可选牌，房主选择阵营。苏联用红色，美国用蓝色。选择合法的国家、手牌或操作按钮来推进游戏。',
'开局｜双方各得 8 张牌，标准开局由苏联持有中国牌。中国内战变体中，苏联须在中国内战格投入 3 点影响力才能取得中国牌。固定影响力已放好。苏联先在东欧分配 6 点，美国随后在西欧分配 7 点。奥地利与芬兰同时属于东欧和西欧。',
'回合｜全局最多 10 回合。第 4 回合加入中期牌，第 8 回合加入后期牌。每回合提高一级 DEFCON（最高 5），轮流补牌至 8 张，中期起补至 9 张。中国牌不占手牌上限。',
'头条｜双方秘密选牌，只执行事件。印刷行动值较高者先结算，同值美国先。中国牌和联合国干预不能作头条。双方都完成选择后自动公开。',
'出牌｜从苏联开始交替行动。前 3 回合每方各 6 个行动轮，之后各 7 轮。己方及中立牌可选事件或行动。对方牌用于行动时，对方事件也会触发，可指定先后。带星事件生效后移出游戏。太空竞赛不触发事件。',
'影响力｜双方点数差达到稳定度即控制该国。每次行动只选一种行动方式。可在行动轮开始时已有己方影响力或与其相邻的国家，以及邻接本国的国家放置。对方控制的国家每点须花 2 点行动值，其余花 1 点。',
'调整阵营｜每次花 1 点，目标须有对方影响力。双方掷骰，控制每个邻国及相邻超级大国各加 1，在目标国影响力更多的一方再加 1。低者移除差额。',
'政变｜掷骰加行动值，减去稳定度的两倍。正差值先移除对手影响力，剩余再加己方。战场国政变通常令 DEFCON 降一级。DEFCON 为 4 时欧洲禁止政变与调整，3 时再禁亚洲，2 时再禁中东。',
'太空与中国牌｜太空竞赛按下一格要求掷骰。先到第 2、4、6、8 格可分别获得额外尝试、后选头条、弃一张非计分留牌、每回合最多行动 8 轮，直至对手追上。中国牌全部用于亚洲多 1 点，使用后背面朝上交给对手，回合结束翻开。',
'计分｜回合结束时军事行动不足 DEFCON 的一方按差额扣分。计分牌不可留到回合结束。VP 向美国为正，向苏联为负。达到 20 VP、计分时控制欧洲或对手令 DEFCON 降至 1 可提前取胜。第 10 回合结束后六区总计分，中国牌持有者再得 1 分。'
].join('\n')
const names=['苏联','美国']
const regions=['eu','as','me','af','ca','sa']
const players=[0,1]
const spaceCost=[0,2,2,2,2,3,3,3,4]
const spaceDie=[0,3,4,3,4,3,4,3,2]
const spacePoints=[[0,0],[2,1],[0,0],[2,0],[0,0],[3,1],[0,0],[4,2],[2,0]]
const ability=(s,p,n)=>s.space[p]>=n&&s.space[1-p]<n
const normal=s=>s.turn<=3?6:7
const roundLimit=(s,p)=>ability(s,p,8)||(p===1&&s.flags[86])?8:normal(s)
const sign=p=>p===1?1:-1
const clamp=(x,l,r)=>Math.max(l,Math.min(r,x))
const title=id=>'《'+cards[id].name+'》'
const opt=(value,label)=>({value,label})
const country=(id,suffix='')=>({value:id,country:id,label:(id==='china'?'中国内战':C[id].name)+suffix})
const pick=(mode,id,label)=>({value:mode+':'+id,label,card:id})
function random(n){
  if(!Number.isInteger(n)||n<=0)throw Error('随机范围无效')
  const max=4294967296-4294967296%n
  let value
  do value=crypto.getRandomValues(new Uint32Array(1))[0]; while(value>=max)
  return value%n
}
function shuffle(list){
  for(let i=list.length-1;i>0;i--){
    const j=random(i+1)
    ;[list[i],list[j]]=[list[j],list[i]]
  }
  return list
}
function remove(list,id){
  const i=list.indexOf(id)
  if(i<0)throw Error('牌不在手中')
  list.splice(i,1)
}
function ops(s,p,id,base=cards[id].ops){
  if(!base)return 0
  const f=s.flags
  const purge=f.purgeBySeat?.[p]??(f[31]===p?f.purgeCount||1:0)
  return clamp(base+Number(!!f[p?25:51])-purge,1,4)
}
// Free coups granted by events (#47, #96) still lower DEFCON under #41.
const nuclear=(s,p,id,opts)=>C[id].bg&&(opts.noMil||p!==1||!s.flags[41])
function coupModifier(s,p,id){
  const f=s.flags
  return (['sa','ca'].includes(C[id].region)&&f[69]!=null?(f[69]===p?1:-1):0)-Number(!!f[43])
}
function allowed(s,p,id,mode,opts={}){
  const c=C[id],f=s.flags
  if(!c||!s.inf[id][1-p]||opts.targets&&!opts.targets.includes(id))return false
  if(!opts.ignoreDefcon&&s.defcon<({eu:5,as:4,me:3}[c.region]||2))return false
  if(p===0){
    if(id==='japan'&&f[27])return false
    if(c.region==='eu'){
      if(mode==='coup'&&f[87])return false
      if(f[21]&&control(s,id)===1&&!(id==='france'&&f[17])&&!(id==='westgermany'&&f[55]))return false
    }
  }
  return true
}
function reach(s,p){
  return ids.filter(id=>s.inf[id][p]||C[id].links.some(k=>s.inf[k]?.[p]||k===(p?'us':'ussr')))
}
function eventJob(id,actor,headline=false){
  return {type:'event',id,p:cards[id].side??actor,actor,headline}
}
const opJob=(p,power,opts={},id=null)=>({type:'ops',p,power,opts,id,used:0,asia:true,sea:true})
function helpers(s,job,roll){
  const f=s.flags
  const h={
    rand(n){delete s.draft;return random(n)},
    shuffle,roll(){
      delete s.draft
      if(!roll)return random(6)+1
      const die=roll()
      if(!Number.isInteger(die)||die<1||die>6)throw Error('无效的预设骰点')
      return die
    },
    log(text){s.log.push(text)},
    ask(seat,prompt,options){
      if(!options.length)throw Error('没有可选行动')
      s.wait={seat,prompt,options}
    },
    win(winner,reason){
      if(s.result)return
      s.result={winner,reason}
      h.log(reason+' · '+(winner===null?'平局':names[winner]+'获胜'))
    },
    vp(p,n,source){
      if(!n||s.result)return
      s.vp+=sign(p)*n
      h.log((source?'触发'+title(source)+' · ':'')+names[p]+(n>0?' +':' ')+n+' VP，当前 '+s.vp)
      if(Math.abs(s.vp)>=20)h.win(Number(s.vp>0),'率先达到 20 VP')
    },
    defcon(v){
      const old=s.defcon
      s.defcon=clamp(v,1,5)
      if(old!==s.defcon)h.log('DEFCON '+old+' → '+s.defcon)
      if(s.defcon===1)h.win(1-s.active,names[s.active]+'行动期间发生核战')
      if(s.phase==='action'&&old!==2&&s.defcon===2&&f[106])s.norad=true
    },
    mil(p,n){s.mil[p]=clamp(s.mil[p]+n,0,5);h.log(names[p]+'军事行动达到 '+s.mil[p])},
    space(p,n=1){
      if(s.space[p]===8)return
      const pos=s.space[p]=Math.min(8,s.space[p]+n)
      h.log(names[p]+'太空竞赛前进至第 '+pos+' 格')
      h.vp(p,spacePoints[pos][Number(s.space[1-p]>=pos)])
    },
    refill(){
      if(!s.deck.length&&s.discard.length){
        s.deck=shuffle(s.discard.splice(0))
        h.log('弃牌洗回牌库')
      }
    },
    draw(p,n){
      if(n>0)delete s.draft
      for(let i=0;i<n;i++){
        h.refill()
        if(!s.deck.length)break
        s.hands[p].push(s.deck.pop())
      }
    },
    ops:(p,id,base)=>ops(s,p,id,base),
    discard(p,id){
      remove(s.hands[p],id)
      if(id===49)delete f[49]
      s.discard.push(id)
      h.log(names[p]+'弃置'+title(id))
    },
    add(p,id,n){
      const prev=s.inf[id][p]
      const next=s.inf[id][p]=Math.max(0,prev+n)
      if(prev!==next)h.log(C[id].name+' · '+names[p]+'影响力 '+prev+' → '+next)
    },
    trigger(id,p){s.queue.unshift(eventJob(id,p,s.phase==='headline'))},
    play(id,p){s.queue.unshift({type:'borrow',p,id})},
    free(p,n,opts={}){s.queue.unshift(opJob(p,n,opts,job.id))},
    canCoup:(p,id,opts)=>allowed(s,p,id,'coup',opts),
    coup(p,id,power,opts={}){
      if(!h.canCoup(p,id,opts))throw Error('此处不能政变')
      if(f[40]===p){h.win(1-p,'古巴导弹危机期间尝试政变');return 0}
      const before=[...s.inf[id]]
      const die=h.roll()
      const mod=coupModifier(s,p,id)
      const change=Math.max(0,die+power+mod-2*C[id].stability)
      const removed=Math.min(change,s.inf[id][1-p])
      h.log(names[p]+'在'+C[id].name+'政变 · 掷骰 '+die+'，行动 '+power+'，修正 '+mod+'，效果 '+change)
      h.add(1-p,id,-removed)
      h.add(p,id,change-removed)
      h.log(C[id].name+'政变结果 · 苏联 '+before[0]+' → '+s.inf[id][0]+'，美国 '+before[1]+' → '+s.inf[id][1])
      if(!opts.noMil)h.mil(p,power)
      if(nuclear(s,p,id,opts))h.defcon(s.defcon-1)
      if(p===1&&f[109])h.vp(0,1,109)
      return removed
    },
    score(region,exclude,final=false){
      const r=score(s,region,{exclude,final})
      if(!final&&f[73]&&['as','me'].includes(region)){
        delete f[73];s.discard.push(73)
      }
      h.log(r.description)
      if(r.winner!==null)h.win(r.winner,'计分时控制欧洲')
      else if(final)s.vp+=r.vp
      else h.vp(Number(r.vp>0),Math.abs(r.vp))
    }
  }
  return h
}
function modifier(s,p,id){
  return C[id].links.filter(k=>control(s,k)===p).length+Number(s.inf[id][p]>s.inf[id][1-p])-Number(p===1&&!!s.flags[93])
}
function bonus(s,e,id){
  if(id==='china')return 0
  return Number(e.id===6&&e.asia&&C[id].region==='as')+Number(e.p===0&&!!s.flags[9]&&e.sea&&C[id].sea)
}
const cost=(s,p,id)=>control(s,id)===1-p?2:1
function targets(s,e,mode){
  const {p,opts,used,power}=e
  const available=ids.filter(id=>{
    const left=power+bonus(s,e,id)-used
    if(left<=0)return false
    if(mode==='influence')return e.access.includes(id)&&(!opts.targets||opts.targets.includes(id))&&
      !(p===0&&s.flags[94]===C[id].region)&&left>=cost(s,p,id)
    return allowed(s,p,id,mode,opts)
  })
  if(mode==='influence'&&power>used&&canPlaceChina(s,p)&&!opts.targets)available.push('china')
  return available
}
const operationLabels={influence:'放置影响力',coup:'政变',realign:'调整阵营'}
function legalOperations(s,e){
  e.access??=s.access?.[e.p]??reach(s,e.p)
  return (e.opts.modes||Object.keys(operationLabels)).filter(m=>targets(s,e,m).length)
}
function directOperations(s,p,o){
  if(!o.card||!/^(ops|after):/.test(o.value)||!['action','borrow'].includes(s.queue[0]?.type))return
  return legalOperations(s,opJob(p,ops(s,p,o.card),{},o.card))
}
function coupPreview(s,e,id){
  const {p,opts}=e
  const crisis=s.flags[40]===p
  const defconDrop=!crisis&&nuclear(s,p,id,opts)
  return {power:e.power+bonus(s,e,id),modifier:coupModifier(s,p,id),
    defconDrop,fatal:crisis||(defconDrop&&s.defcon===2&&p===s.active)}
}
function operations(s,e,h,choice){
  const {p,opts,power}=e
  e.access??=s.access?.[p]??reach(s,p)
  if(choice==='stop'){h.log(names[p]+'结束行动点操作');return}
  if(choice==='back'){delete e.mode;choice=undefined}
  if(!e.mode&&choice===undefined){
    const modes=legalOperations(s,e)
    if(!modes.length)return
    return h.ask(p,'选择一种方式使用 '+power+' 行动点',[
      ...modes.map(m=>opt(m,operationLabels[m])),opt('stop','放弃行动点')])
  }
  if(!e.mode)e.mode=choice
  else if(choice!==undefined){
    const id=choice
    if(!targets(s,e,e.mode).includes(id))throw Error('局势已改变，请重选')
    if(e.mode==='coup'){
      h.coup(p,id,power+bonus(s,e,id),opts)
      return
    }
    if(e.mode==='realign'){
      const dice=[h.roll(),h.roll()],mods=players.map(q=>modifier(s,q,id))
      const diff=dice[0]+mods[0]-dice[1]-mods[1]
      h.log(C[id].name+'调整阵营 · 苏联 '+dice[0]+' + '+mods[0]+'，美国 '+dice[1]+' + '+mods[1])
      if(diff)h.add(Number(diff>0),id,-Math.abs(diff))
      else h.log('调整阵营平手，影响力不变')
      e.used++
    } else {
      if(id==='china'){
        e.used++
        placeChina(s,h)
      }else{
        e.used+=cost(s,p,id)
        h.add(p,id,1)
      }
    }
    e.asia&&=id==='china'||C[id].region==='as'
    e.sea&&=id!=='china'&&C[id].sea
  }
  const available=targets(s,e,e.mode)
  if(!available.length)return
  const choices=available.map(id=>{
    if(e.mode==='influence'){
      const allocation=influenceOffer(s,e,id,power+bonus(s,e,id)-e.used)
      return {...country(id,' · '+allocation.costs[0]+' 点'),allocation}
    }
    if(e.mode==='coup'){
      const {power:strength,fatal,defconDrop}=coupPreview(s,e,id)
      return country(id,' · '+strength+' 点'+(fatal?' · 将导致落败':defconDrop?' · DEFCON −1':''))
    }
    return country(id,' · 我方修正 '+modifier(s,p,id)+'，对方 '+modifier(s,1-p,id))
  })
  if(!e.used)choices.push(opt('back','重选行动方式'))
  choices.push(opt('stop','结束行动'))
  const bonusMax=Math.max(...available.map(id=>bonus(s,e,id)))
  const desc={influence:'放置影响力',coup:'选择政变目标',realign:'选择调整阵营目标'}
  h.ask(p,desc[e.mode]+' · 剩余 '+Math.max(0,power-e.used)+' 点'+(bonusMax?'，地区奖励最多 '+(power+bonusMax-Math.max(e.used,power))+' 点':''),choices)
}


function playable(s,p,id){
  if(blockedByChina(s,p,id))return false
  const f=s.flags
  switch(id){
    case 7:return !f[83]
    case 13:return !f[65]
    case 21:return f[16]||f[23]
    case 32:return s.phase!=='headline'&&s.hands[p].some(k=>cards[k].side===1-p)
    case 48:return ids.reduce((n,k)=>n+(C[k].bg&&control(s,k)!==null?sign(control(s,k)):0),0)>0
    case 55:return !f[96]
    case 56:return !f[110]
    case 59:return !f[97]
    case 61:return !f.oil
    case 80:return s.space[p]<s.space[1-p]
    case 85:return s.space[1]>s.space[0]
    case 100:return s.defcon===2
    case 101:return f[68]
    case 103:return s.phase==='headline'
    case 104:return s.turn<8
    case 105:return control(s,'uk')===1
    case 108:return ids.some(k=>C[k].region==='me'&&control(s,k)===1)
    default:return true
  }
}
function cardModes(s,p,id){
  const c=cards[id],n=ops(s,p,id),next=s.space[p]+1
  if(c.scoring)return [pick('score',id,'立即计分')]
  const out=[]
  if(c.side===1-p){
    out.push(pick('before',id,'先执行对方事件，再使用行动点'),pick('after',id,'先使用 '+n+' 点行动，再执行对方事件'))
  } else {
    if(id!==6&&playable(s,p,id))out.push(pick('event',id,'执行事件'))
    out.push(pick('ops',id,'使用 '+n+' 点行动'))
  }
  if(next<=8&&s.spaceAttempts[p]<(ability(s,p,2)?2:1)&&n>=spaceCost[next])
    out.push(pick('space',id,'太空竞赛 · 掷出 1–'+spaceDie[next]+' 成功'))
  return out
}
function moves(s,p){
  const hand=s.hands[p],f=s.flags
  const scores=hand.filter(id=>cards[id].scoring).map(id=>pick('score',id,'立即计分'))
  const left=Math.max(1,roundLimit(s,p)-s.ar+1)
  const forced=f[49]===p&&hand.includes(49)
  const trapped=f[p?42:44]
  if(scores.length>=left){
    if(!trapped&&hand.includes(77)&&p===1&&!forced)scores.push(pick('event',77,'换牌 · 留下计分牌会输掉游戏'))
    return scores
  }
  if(trapped){
    let eligible=hand.filter(id=>ops(s,p,id)>=2)
    if(forced&&eligible.includes(49))eligible=[49]
    return eligible.length?eligible.map(id=>pick('trap',id,'弃牌并掷骰脱困')):scores
  }
  if(forced)return [pick('ops',49,'按导弹妒忌要求使用行动点')]
  const options=hand.flatMap(id=>cardModes(s,p,id))
  if(s.china===p&&s.chinaUp)options.push(...cardModes(s,p,6))
  if(!hand.length&&options.length)options.push(opt('pass','保留中国牌并跳过'))
  return options
}
function useCard(s,p,choice,h,borrowed=false){
  const [mode,key]=choice.split(':'),id=Number(key)
  if(!borrowed&&p===1&&s.flags[50]){
    delete s.flags[50]
    if(!(id===32&&mode==='event'))h.vp(0,3,50)
    if(s.result)return
  }
  if(mode==='pass')return
  if(!borrowed){
    beginReceipt(s,'card',id,p)
    s.resolving.mode=mode
  }
  if(id===49)delete s.flags[49]
  if(mode==='trap'){
    const trap=p?42:44,die=h.roll()
    h.discard(p,id)
    if(die<=4)delete s.flags[trap]
    h.log(names[p]+'掷出 '+die+(die<=4?'，成功摆脱':'，未能摆脱')+title(trap))
    return
  }
  if(id===6){
    s.china=1-p;s.chinaUp=false
    if(p===1)delete s.flags[35]
  } else if(!borrowed)remove(s.hands[p],id)
  const power=ops(s,p,id)
  h.log(names[p]+'打出'+title(id)+' · '+({score:'计分',event:'事件',before:'对方事件先行',after:'行动先行',ops:'行动',space:'太空竞赛'})[mode])
  if(mode==='space'){
    const die=h.roll(),limit=spaceDie[s.space[p]+1]
    s.spaceAttempts[p]++
    if(id!==6)s.discard.push(id)
    h.log('太空竞赛掷出 '+die+(die<=limit?'，成功':'，失败'))
    if(die<=limit)h.space(p)
    return
  }
  flower(s,p,id,h)
  const jobs=[],ev=eventJob(id,p,s.phase==='headline')
  if(mode==='before'||mode==='event'||mode==='score')jobs.push(ev)
  if(['ops','before','after'].includes(mode)){
    const next=opJob(p,power,{},id)
    // The deferred card operations are reached only after the entire event,
    // including any borrowed cards and free operations it may have granted.
    if(mode==='before'&&!borrowed)next.eventStage={card:id,actor:ev.p,from:s.log.length,
      serial:s.serial,vp:s.vp,defcon:s.defcon,choices:[]}
    jobs.push(next)
  }
  if(mode==='after')jobs.push(ev)
  if(mode==='ops'&&id!==6)jobs.push({type:'discard',id})
  s.queue.unshift(...jobs)
}
function flower(s,p,id,h){
  if(s.flags[59]&&p===1&&[11,13,24,36,102].includes(id)&&playable(s,p,id))h.vp(0,2,59)
}
function completedEvent(s,e){
  const r=s.resolving
  if(e?.type!=='ops'||!r||r.mode!=='before'||r.eventResult||e.id!==r.card||
    e.p!==r.actor||e.mode||e.used)return
  // A pre-upgrade save may already be waiting for the player to spend Ops.
  // Use its public log slice, without guessing any private choices.
  if(!e.eventStage&&s.queue.some(job=>job.eventStage))return
  const stage=e.eventStage??{card:r.card,actor:cards[r.card].side,from:r.from+1,
    serial:-r.from-1,vp:r.vp,defcon:r.defcon,choices:[]}
  return {...stage,until:s.log.length,afterVP:s.vp,afterDefcon:s.defcon}
}
function resolveEvent(s,e,h,choice){
  const {id,actor}=e,c=cards[id]
  if(!e.started){
    e.started=true
    // These events look at a hand, test hidden prerequisites or peek at
    // the draw pile. Commit even when that check returns no eligible card.
    if([5,10,26,49,62,67,92,95,98,104,108].includes(id))delete s.draft
    if(e.headlineCard){
      beginReceipt(s,'headline',id,actor)
      s.active=actor
      if(actor===0&&s.defectors){
        s.discard.push(id)
        h.log('叛逃者取消苏联头条'+title(id))
        return
      }
      flower(s,actor,id,h)
    }
    h.log('结算'+title(id))
  }
  // Don't recycle the parent card while a nested event is resolving.
  // E.g. Grain Sales -> Star Wars must not retrieve Grain Sales itself.
  const pending=s.queue.length
  let ok
  if(c.scoring){
    if(s.flags[73]&&['as','me'].includes(c.scoring)&&choice===undefined){
      const targets=ids.filter(k=>C[k].region===c.scoring&&C[k].bg&&control(s,k)===0)
      if(targets.length>1)return h.ask(1,'穿梭外交 · 选择不计入本次计分的战场国',targets.map(k=>country(k)))
    }
    h.score(c.scoring,choice)
  } else if(id===103&&e.headline){
    s.defectors=true
  } else {
    const handler=[null,early,mid,late][c.era]
    ok=handler(s,e,h,choice)
  }
  if(s.wait)return
  if(ok===false){
    const blocker=({7:83,13:65,55:96,56:110,59:97,61:86})[id]
    const blocked=blocker===86?s.flags.oil:s.flags[blocker]
    h.log(blocked?'触发'+title(blocker)+' · '+title(id)+'事件未生效':'事件未生效')
  }
  if(!e.keep){
    // A starred ongoing event permanently cancelled by a prior card is
    // still removed (workbook Rules, row 88). Missing prerequisites differ.
    const blocked=(id===55&&s.flags[96])||(id===59&&s.flags[97])
    const pile=c.star&&(ok!==false||blocked)?'removed':'discard'
    const children=s.queue.length-pending
    if(pile==='discard'&&children>0)s.queue.splice(children,0,{type:'discard',id})
    else s[pile].push(id)
  }
}
function newTurn(s,h){
  const era=s.turn===1?1:s.turn===4?2:s.turn===8?3:0
  s.phase='headline';s.headlines=[null,null];s.defectors=false;s.ar=0
  s.active=null;s.access=null
  h.log('第 '+s.turn+' 回合开始')
  if(s.turn>1)h.defcon(s.defcon+1)
  if(era){
    const entering=Object.values(cards).filter(c=>c.era===era&&c.id!==6&&(s.optional||c.id<=103))
    s.deck.push(...entering.map(c=>c.id))
    shuffle(s.deck)
    h.log(['','冷战早期','冷战中期','冷战后期'][era]+'牌加入牌库')
  }
  const max=s.turn<=3?8:9
  for(let i=0;i<max;i++)for(const p of players)if(s.hands[p].length<max)h.draw(p,1)
  if(s.turn===1){
    s.phase='setup'
    s.queue.push({type:'setup',p:0,left:6},{type:'setup',p:1,left:7})
  }
  s.queue.push({type:'headline'})
}
function canRecallHeadline(s,p){
  return s.queue[0]?.type==='headline'&&s.wait?.seat===-1&&s.headlines[p]!=null&&s.headlines[1-p]==null
}
function headline(s,e,h,choice,p){
  s.phase='headline'
  if(choice!==undefined){
    s.headlineIndex=s.hands[p].indexOf(choice)
    remove(s.hands[p],choice)
    s.headlines[p]=choice
    h.log(names[p]+'已选择头条')
  }
  if(s.headlines.includes(null)){
    const priority=players.find(i=>ability(s,i,4))
    const seat=priority==null?-1:s.headlines[1-priority]==null?1-priority:priority
    s.wait={seat,prompt:'秘密选择一张头条牌',options:[]}
    return
  }
  delete s.headlineIndex
  const [red,blue]=s.headlines
  h.log('头条揭晓 · 苏联'+title(red)+'，美国'+title(blue))
  const order=cards[red].ops>cards[blue].ops?[0,1]:[1,0]
  s.defectors=blue===103
  for(const actor of order)s.queue.push({...eventJob(s.headlines[actor],actor,true),headlineCard:true})
  s.queue.push({type:'round',p:0,ar:1})
}
function settle(s,h){
  const diff=s.mil.map(n=>Math.max(0,s.defcon-n))
  h.log('军事行动结算 · 苏联缺 '+diff[0]+'，美国缺 '+diff[1])
  const net=diff[0]-diff[1]
  h.vp(Number(net>0),Math.abs(net))
  if(s.result)return
  for(const p of players){
    if(s.hands[p].some(id=>cards[id].scoring)){
      h.win(1-p,names[p]+'在回合结束时仍持有计分牌')
      return
    }
  }
  s.chinaUp=s.china!=null
  if(s.turn===10){
    s.phase='final'
    for(const region of regions){
      h.score(region,undefined,true)
      if(s.result)return
    }
    if(s.china!=null){
      s.vp+=sign(s.china)
      h.log('中国牌 · '+names[s.china]+' +1 VP')
    }else h.log('中国牌无人持有，不加分')
    h.win(s.vp===0?null:Number(s.vp>0),'最终计分 · '+(s.vp===0?'双方平分':names[Number(s.vp>0)]+'领先 '+Math.abs(s.vp)+' VP'))
    return
  }
  endReceipt(s)
  s.mil=[0,0];s.spaceAttempts=[0,0]
  for(const k of [9,25,31,'purgeBySeat','purgeCount',40,41,43,51,60,69,86,93,94,98,109])delete s.flags[k]
  s.turn++
  newTurn(s,h)
}
function runJob(s,e,h,x,p){
  switch(e.type){
    case 'start':return newTurn(s,h)
    case 'setup':{
      s.active=e.p
      if(x!==undefined){h.add(e.p,x,1);e.left--}
      if(e.left)h.ask(e.p,'开局部署 · 在'+(e.p?'西欧':'东欧')+'放置影响力，还剩 '+e.left+' 点',ids.filter(k=>C[k][e.p?'west':'east']).map(k=>country(k)))
      return
    }
    case 'headline':return headline(s,e,h,x,p)
    case 'event':return resolveEvent(s,e,h,x)
    case 'ops':{
      const eventResult=completedEvent(s,e)
      if(eventResult){
        s.resolving.eventResult=eventResult
        delete e.eventStage
      }
      return operations(s,e,h,x)
    }
    case 'discard':s.discard.push(e.id);return
    case 'borrow':
      if(x===undefined)return h.ask(e.p,'选择如何使用抽中的牌',cardModes(s,e.p,e.id))
      return useCard(s,e.p,x,h,true)
    case 'round':{
      endReceipt(s)
      s.revealed=[false,false];s.peek=[[],[]]
      if(e.ar<=roundLimit(s,e.p)){
        s.phase='action';s.active=e.p;s.ar=e.ar;s.norad=false
        s.access=players.map(q=>reach(s,q))
        h.log('第 '+s.turn+' 回合 · 行动轮 '+e.ar+' · '+names[e.p])
        s.queue.push({type:'action',p:e.p},{type:'norad'})
      }
      if(e.p===0)s.queue.push({type:'round',p:1,ar:e.ar})
      else s.queue.push(players.some(q=>e.ar<roundLimit(s,q))?{type:'round',p:0,ar:e.ar+1}:{type:'end'})
      return
    }
    case 'action':{
      if(x!==undefined)return useCard(s,e.p,x,h)
      const options=moves(s,e.p)
      if(s.ar>normal(s)&&!options.some(o=>o.value==='pass')&&!s.hands[e.p].some(id=>cards[id].scoring))options.push(opt('pass','放弃额外行动轮'))
      if(!options.length){
        h.log('无可打出的牌，跳过')
        if(e.p===1&&s.flags[50]){delete s.flags[50];h.vp(0,3,50)}
        return
      }
      const trap=s.flags[e.p?42:44]
      const prompt=trap?'尝试脱困或打出计分牌':s.flags[50]&&e.p===1?'若不执行联合国干预，苏联先得 3 VP':'选择手牌与出牌方式'
      return h.ask(e.p,prompt,options)
    }
    case 'norad':{
      if(!s.norad||!s.flags[106]||control(s,'canada')!==1)return
      if(x===undefined)return h.ask(1,'北美防空司令部 · 可在已有美国影响力的国家加 1 点',[...ids.filter(k=>s.inf[k][1]).map(k=>country(k)),opt('stop','放弃')])
      h.log('触发'+title(106)+' · '+(x==='stop'?'美国放弃加点':'美国选择'+C[x].name))
      if(x!=='stop')h.add(1,x,1)
      return
    }
    case 'end':{
      if(s.resolving?.kind!=='turn')beginReceipt(s,'turn',null,null)
      s.phase='end';s.active=null
      const q=players.find(i=>ability(s,i,6))
      if(q!==undefined){
        const options=s.hands[q].filter(k=>!cards[k].scoring).map(k=>({value:k,card:k,label:'弃掉'+title(k)}))
        if(x===undefined&&options.length)return h.ask(q,'太空优势 · 可弃一张非计分留牌',[...options,opt('stop','保留全部')])
        if(typeof x==='number')h.discard(q,x)
      }
      settle(s,h)
      return
    }
    default:throw Error('无法恢复行动')
  }
}
// A job stops at its first explicit decision. Players can close the tab at any
// decision, including a nested event or a multi-step removal.
function advance(s,value,p,roll){
  s.wait=null
  for(let i=0;i<250;i++){
    const e=s.queue.shift()
    if(!e)throw Error('缺少后续步骤')
    runJob(s,e,helpers(s,e,roll),value,p)
    if(s.result){endReceipt(s);s.wait=null;s.queue=[];s.phase='finished';return}
    if(s.wait){s.queue.unshift(e);return}
    value=undefined
  }
  throw Error('事件链过长')
}
export function create({optional=true,civilWar=false}={}){
  const s={turn:1,ar:0,phase:'setup',serial:0,active:0,optional,inf:initial(),vp:0,defcon:5,
    space:[0,0],spaceAttempts:[0,0],mil:[0,0],civilWar:!!civilWar,chinaPoints:0,china:civilWar?null:0,chinaUp:!civilWar,flags:{},hands:[[],[]],
    deck:[],discard:[],removed:[],headlines:[null,null],revealed:[false,false],peek:[[],[]],log:[],
    queue:[{type:'start'}],result:null}
  advance(s)
  return s
}
// Drafts persist on the server, but only the actor sees tentative changes.
// Keep one pre-card snapshot, without copying the potentially long log.
export function committed(s) {
  if(!s.draft)return s
  return {...s.draft.base,serial:s.serial,log:s.log.slice(0,s.draft.length)}
}
export const logs=(s,p)=>s.draft&&p!==s.draft.p?s.log.slice(0,s.draft.length):s.log.slice()
export const result=s=>s.result
function optionsFor(s,p){
  if(!s.wait||s.result)return []
  const e=s.queue[0],w=s.wait
  const own=w.seat===p||w.seat===-1
  if(e.type==='headline'){
    if(!own||s.headlines[p]!=null)return []
    return s.hands[p].filter(k=>k!==32&&!blockedByChina(s,cards[k].side??p,k)&&!(k===49&&s.flags[49]===p)).map(k=>({value:k,card:k,label:'作为头条公开'}))
  }
  const choices=own?[...w.options]:[]
  if(s.flags[40]===p){
    for(const k of p?['westgermany','turkey']:['cuba']){
      if(s.inf[k][p]>=2)choices.push(opt('cancel:'+k,'移除'+C[k].name+'的 2 点影响力，解除古巴导弹危机'))
    }
  }
  return choices
}
// Recompute notices from the same decision and legal targets as the view.
// Never inspect the other player's draft, hidden hand or unrevealed headline.
function effectHints(s,p,e,options){
  const hints={},f=s.flags
  if(!s.wait||!e||s.result)return hints
  // These jobs only pause once the complete trigger has succeeded.
  if(e.type==='norad')hints[106]=p===1?'可加 1 点':'美国选择中'
  if(e.type==='event'&&f[73]&&['as','me'].includes(cards[e.id]?.scoring))
    hints[73]=p===1?'请选择战场国':'美国选择中'
  if(f[40]===p&&options.some(o=>String(o.value).startsWith('cancel:')))hints[40]='可解除'
  if(s.wait.seat!==p)return hints
  if(e.type==='action'){
    const trap=p?42:44
    if(f[trap]){
      if(options.some(o=>String(o.value).startsWith('trap:')))hints[trap]='可弃牌脱困'
      else if(options.some(o=>String(o.value).startsWith('score:')))hints[trap]='须计分'
    }
    if(f[49]===p&&options.some(o=>o.value==='ops:49'))hints[49]='须用行动点'
    if(p===1&&f[50])hints[50]='本轮判定'
    if(p===1&&f[86]&&s.ar===8)hints[86]='额外行动轮'
  }
  if(e.type==='event'&&e.id===32&&f[60])hints[60]='苏联将得 1 VP'
  if(e.type!=='ops')return hints
  const r=s.resolving
  if(r?.actor===p&&r.card===e.id&&['ops','before','after'].includes(r.mode)){
    const delta=e.power-cards[e.id].ops
    if(delta>0&&f[p?25:51])hints[p?25:51]='行动点 +1'
    if(delta<0&&f[31]!=null)hints[31]='行动点 −'+Math.abs(delta)
  }
  if(e.id===90&&f[87])hints[87]='额外行动点'
  const countries=options.filter(o=>o.country&&C[o.country])
  if(f[9]&&p===0&&e.sea&&countries.some(o=>C[o.country].sea))
    hints[9]='东南亚可 +1'
  if(e.mode==='realign'&&f[93])hints[93]='美国掷骰 −1'
  if(e.mode==='influence'&&p===0&&f[94])hints[94]='区域受限'
  if(e.mode==='coup'){
    if(f[40]===p){hints[40]='政变即负';return hints}
    if(f[43])hints[43]='掷骰 −1'
    if(f[69]!=null&&countries.some(o=>['ca','sa'].includes(C[o.country].region)))
      hints[69]=f[69]===p?'拉美 +1':'拉美 −1'
    if(p===1&&f[41]&&!e.opts?.noMil&&countries.some(o=>C[o.country].bg))hints[41]='不降核危机等级'
    if(p===1&&f[109])hints[109]='苏联将得 1 VP'
  }
  return hints
}
export function view(s,p){
  if(!players.includes(p))throw Error('座位无效')
  if(s.draft&&s.draft.p!==p)return view({...committed(s),serial:s.draft.base.serial},p)
  const e=s.queue[0],choosing=e?.type==='headline',w=s.wait
  const eventResult=completedEvent(s,e)
  const options=optionsFor(s,p).map(o=>{
    const operations=directOperations(s,p,o)
    if(operations)return {...o,operations}
    if(o.country&&e.type==='ops'&&e.mode==='coup')return {...o,coupPreview:coupPreview(s,e,o.country)}
    const allocation=offer(s,e,o)
    return allocation?{...o,allocation}:o
  })
  const prompted=w&&(w.seat===p||w.seat===-1)&&(!choosing||s.headlines[p]==null)
  const headlines=s.headlines.map((id,i)=>!choosing||p===i||ability(s,p,4)?id:null)
  const handSizes=s.hands.map(hand=>hand.length)
  // #98 is continuous. #26 and #62 show just the cards held at resolution.
  // Older saved rooms recorded only a boolean for a one-time reveal.
  const shown=s.revealed[1-p]
  const live=p===0&&s.flags[98]
  const enemyHand=(live||shown===true)?s.hands[1-p]:shown||null
  const ours=[...s.hands[p]]
  if(s.china===p)ours.push(6)
  const handOps=Object.fromEntries(ours.map(id=>[id,ops(s,p,id)]))
  return structuredClone({
    retract:canRecallHeadline(s,p)?s.headlines[p]:s.draft?.p===p?s.draft.card:null,
    civilWar:!!s.civilWar,chinaPoints:s.chinaPoints??0,
    receipts:s.receipts??[],resolving:eventResult?{...s.resolving,eventResult}:s.resolving??null,
    opsPower:e?.type==='ops'?e.power:null,opsUsed:e?.type==='ops'?e.used:null,
    undo:s.undo?.p===p?s.undo.label:null,
    roundLimits:players.map(seat=>roundLimit(s,seat)),
    optional:s.optional,serial:s.serial,turn:s.turn,ar:s.ar,phase:s.phase,active:s.active,inf:s.inf,vp:s.vp,
    defcon:s.defcon,space:s.space,spaceAttempts:s.spaceAttempts,mil:s.mil,china:s.china,chinaUp:s.chinaUp,
    effectHints:effectHints(s,p,e,options),
    flags:s.flags,discard:s.discard,removed:s.removed,deckCount:s.deck.length,
    hand:s.hands[p],handOps,handSizes,enemyHand,enemySnapshot:!!shown&&!live,peek:s.peek[p],
    headlines,selectingHeadline:choosing,current:e?.id??null,mode:e?.mode??null,options,
    prompt:s.result?s.result.reason:prompted?w.prompt:'等待'+names[1-p]+'选择'
  })
}
// Only the offline lesson runner supplies a roll function. It is never
// taken from a submitted action or persisted in a room.
export function play(state,p,action,roll){
  if(!players.includes(p)||state.result)throw Error('无法行动')
  const simultaneous=state.queue[0]?.type==='headline'&&state.wait.seat===-1&&
    state.headlines[1-p]!=null&&action?.serial===state.serial-1
  const interrupt=state.draft&&state.draft.p!==p&&action?.serial===state.draft.base.serial
  if(!action||action.serial!==state.serial&&!simultaneous&&!interrupt)throw Error('局面已更新，请重新选择')
  const x=action.value
  if(action.operation!==undefined&&(typeof x!=='string'||!/^(ops|after):/.test(x)))throw Error('无效的行动方式')
  if(x==='retract'&&canRecallHeadline(state,p)&&action.serial===state.serial){
    const restored=structuredClone(state)
    restored.hands[p].splice(restored.headlineIndex??restored.hands[p].length,0,state.headlines[p])
    restored.headlines[p]=null
    restored.log.pop()
    delete restored.headlineIndex
    restored.serial++
    return restored
  }
  if(state.draft&&state.draft.p!==p){
    // The only possible interrupt is lifting the Cuban Missile Crisis.
    // Invalidate a private plan if the opponent changes the public board.
    state=committed(state)
  }
  if(x==='retract'&&state.draft?.p===p){
    const restored=structuredClone(committed(state))
    restored.serial++
    return restored
  }
  const selected=optionsFor(state,p).find(option=>option.value===x)
  const count=action.count===undefined?1:action.count
  if(!Number.isInteger(count)||count<1||count>7)throw Error('无效的分配数量')
  if(x==='undo'&&count===1&&state.undo?.p===p){
    const restored=structuredClone(state)
    if(restored.undo.eventChoice)restored.queue.find(job=>job.eventStage).eventStage.choices.pop()
    restorePlacement(restored,p)
    restored.serial++
    return restored
  }
  if(!selected)throw Error('无效的选择或尚未轮到你')
  if(action.operation!==undefined&&!directOperations(state,p,selected)?.includes(action.operation))throw Error('无效的行动方式')
  const job=state.queue[0]
  if(count>1&&!(offer(state,job,selected)?.max>=count))throw Error('分配数量超出规则允许范围')
  const s=structuredClone(state)
  if(job.type==='action'&&selected.card&&state.wait.seat===p){
    const {log,...base}=state
    s.draft={base,p,card:selected.card,length:log.length}
  }
  s.serial++
  delete s.undo
  if(typeof x==='string'&&x.startsWith('cancel:')){
    delete s.draft
    const h=helpers(s,s.queue[0])
    h.add(p,x.slice(7),-2)
    delete s.flags[40]
    h.log(names[p]+'解除古巴导弹危机')
    if(s.queue[0].type==='ops'){
      const e=s.queue[0],mode=e.mode
      delete e.mode
      advance(s,mode,e.p,roll)
    }
  }else{
    const stage=s.queue[0]
    const placing=stage.placing
    // Only record public targets and explicit public event branches. Labels
    // on other decisions may identify cards that are still face down.
    const stageResult=s.queue.find(job=>job.eventStage)?.eventStage
    const pending=selected.country&&stageResult
    if(pending)pending.choices.push({seat:p,country:x,name:x==='china'?'中国内战':C[x].name,count})
    else if(stageResult&&stage.type==='event'&&[16,53,94].includes(stage.id)&&!selected.card)
      stageResult.choices.push({seat:p,branch:true,name:selected.label})
    for(let i=0;i<count;i++){
      if(i&&(s.queue[0]!==stage||stage.placing!==placing||s.wait?.seat!==p||
        !optionsFor(s,p).some(o=>o.country===x)))throw Error('本次分配已结束')
      advance(s,x,p,roll)
    }
    if(action.operation!==undefined&&!s.result){
      const op=s.queue[0]
      if(op.type!=='ops'||op.p!==p||op.id!==selected.card||op.mode||s.wait?.seat!==p||
        !s.wait.options.some(o=>o.value===action.operation))throw Error('当前无法使用该行动方式')
      advance(s,action.operation,p,roll)
    }
    rememberPlacement(state,s,p,selected,count)
    if(s.undo&&pending)s.undo.eventChoice=true
  }
  if(s.draft&&(s.result||s.wait?.seat!==p||s.active!==p||s.phase!=='action'||
    s.turn!==s.draft.base.turn||s.ar!==s.draft.base.ar||!s.resolving))delete s.draft
  return s
}
export function bot(s,p){
  if(s.result)return null
  const v=view(s,p)
  if(!v.options.length)return null
  if(s.wait.seat!==p&&s.wait.seat!==-1)return null
  const option=v.options[choose(v,p)]??v.options[0]
  return {serial:s.serial,value:option.value}
}
