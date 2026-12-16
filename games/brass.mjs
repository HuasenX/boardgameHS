// Brass: Birmingham · standard two-era game. State changes only at a validated
// action boundary, or when a player resolves a sale or a compulsory shortfall.
import {types,names,tiles,edges,cities,deck,merchants,income} from './brass-data.mjs'
import {options,apply} from './brass-actions.mjs'
import {decide} from './brass-bot.mjs'

export const maxPlayers=4
export const rules=[
  '目标｜经历运河、铁路两个时代。每个时代结束时结算线路与已翻面产业，最终总分最高者胜。同分依次比较收入等级和现金，仍相同则平局。',
  '教学局｜只玩运河时代，末轮不收收入。除正常结算外，每剩 £4 得 1 分（最多 15 分），再加收入等级（负值扣分），已翻面的二级及以上产业再计一次分。线路只计一次。',
  '开局｜每人 £17，收入轨第 10 格，起始收入 £0。每人抓 8 张牌，另有 1 张牌面朝下弃置。2、3、4 人局每个时代分别进行 10、9、8 轮。首轮顺位随机，此后按上轮支出从少到多排序，同额保留先后。',
  '行动｜运河时代第一轮每人只行动一次，其他轮每人连续行动两次，可以重复。每次弃 1 张牌，探查共弃 3 张。完成本轮自己的全部行动后补到 8 张，牌堆耗尽后继续打完手牌。',
  '建造｜地点牌可在对应城市建造。产业牌须在自己的网络内使用，网络包括自己有产业的地点及自己线路的端点。没有任何产业和线路时可从任意合法地点起步。万能地点牌不含农场，农场只能用酿酒厂牌或万能产业牌。',
  '地块｜按玩家板从低至高建造。有专用空位时优先使用。运河时代每人每地最多一块。可用同类更高等级覆盖自己的产业。覆盖对手只限煤矿或铁厂，且全图和市场均无该资源。替换不会收回已获得的收入和分数。',
  '资源｜运输可借用所有人的线路。煤从相连且最近的煤矿取，无煤时须连到任意外部市场才能买。铁可从全图铁厂取，取尽才能购买。新建煤矿连到市场或新建铁厂时立即向市场填空位，从最高价起卖。以后接通线路不会补卖。',
  '铺设｜从自己的网络出发，空网络可任选起点。运河 £3。铁路一条 £5，两条共 £15 及一桶酒。每条铁路铺下后立即找一煤。用他人的酒须在第二条铁路铺好后与它连通，不可用商人酒。',
  '研发｜从玩家板移除一至两块当前最低等级产业，每块耗一铁。可连续研发同类。带禁止研发标记的陶瓷厂必须建造才能移除。',
  '出售｜将自己的棉纺厂、制造厂或陶瓷厂连接到需求匹配的商人。按需用酒后翻面，一次行动可连续出售多块。自己的酒无需连通，他人的酒须相连。只有使用本次交易商人的啤酒才可得其奖励。',
  '翻面｜煤矿、铁厂和酿酒厂耗尽时立即翻面。产业翻面时按板块推进收入格数。每轮结束按等级收取收入，最后一轮铁路时代不收。负收入付不起时须半价变卖产业，仍不足的每 £1 扣 1 分，最低 0 分。',
  '贷款、探查和跳过｜贷款收 £30，收入下降三级至对应等级的最高格，最低 −10。探查须手中没有万能牌，弃三张换两种万能牌各一张。跳过也要弃一张。',
  '时代转换｜每条线路按相邻地点的连接图标计分，外部市场各提供 2 个。翻面产业计印刷分数。运河结算后移除所有线路和地图上的一级产业，补商人酒，重洗全部普通牌，每人抓 8 张，不再暗弃。保留下来的翻面产业在铁路时代仍可计分。'
].join('\n')

const wild=id=>id==='wildCity'||id==='wildIndustry'
export const cardName=id=>id==='wildCity'?'万能地点':id==='wildIndustry'?'万能产业':
  cities[id]?.name??id.split('+').map(k=>names[k]).join(' / ')
export const price=(s,type)=>1+Math.floor(((type==='coal'?14:10)-s.market[type])/2)
const seatName=i=>(i+1)+' 号'
const eraName=s=>s.era==='canal'?'运河':'铁路'
const line=order=>order.map(seatName).join(' → ')
function shuffle(items){
  for(let i=items.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[items[i],items[j]]=[items[j],items[i]]
  }
  return items
}
function refill(s,p){
  while(s.deck.length&&p.hand.length<8)p.hand.push(s.deck.pop())
}
function begin(s){
  s.phase='act'
  s.turn=s.order[0]
  s.remaining=s.era==='canal'&&s.round===1?1:2
  s.logs.push(eraName(s)+'时代 · 第 '+s.round+' / '+s.rounds+' 轮 · '+line(s.order))
}
export function create({playerCount:n=2,intro=false}={}){
  if(![2,3,4].includes(n))throw Error('请选择 2 至 4 人')
  const s={serial:0,phase:'act',era:'canal',round:1,rounds:12-n,players:[],
    order:shuffle(Array.from({length:n},(_,i)=>i)),links:{},buildings:{},market:{coal:13,iron:8},
    deck:shuffle(deck(n)),merchants:merchants(n),logs:[],result:null,settlements:[],receipts:Object.freeze([])}
  for(let i=0;i<n;i++){
    const p={money:17,pos:10,vp:0,spent:0,stock:Object.fromEntries(types.map(k=>[k,0])),hand:[],discard:[],top:null}
    refill(s,p)
    p.discard.push(s.deck.pop())
    s.players.push(p)
  }
  if(intro){
    s.intro=true
    s.logs.push('教学局 · 只玩运河时代，终局另计现金、收入等级和已翻面的二级及以上产业')
  }
  begin(s)
  return s
}
export const result=s=>s.result
export const logs=s=>s.logs.slice()
export function view(s,seat){
  const {logs,players,deck,receipts=[],...publicState}=s
  return {...publicState,receipts:immutable(receipts),deck:deck.length,players:players.map((p,i)=>({...p,
    hand:i===seat?p.hand.slice():p.hand.length,discard:p.discard.length}))}
}
const tile=b=>tiles[b.type][b.index]
const liquidationValue=b=>Math.floor(tile(b).cost/2)
function assets(s,seat){
  return Object.keys(s.buildings).sort().filter(slot=>{
    const b=s.buildings[slot]
    return b.owner===seat&&liquidationValue(b)>0
  })
}
export function legal(s){
  if(s.result||s.phase==='end')return []
  if(s.phase==='liquidate')return assets(s,s.turn).map(slot=>({kind:'liquidate',slot,cost:0}))
  const p=s.players[s.turn]
  if(!Array.isArray(p.hand))return []
  const plans=options(s,s.turn)
  if(s.phase==='sell')plans.push({kind:'done',cost:0})
  else {
    if(income(p.pos)>=-7)plans.push({kind:'loan',cost:0})
    if(p.hand.length>=3&&!p.hand.some(wild))plans.push({kind:'scout',cost:0})
    plans.push({kind:'pass',cost:0})
  }
  return plans
}

// Score every link before clearing the map. The southern farm shares its
// neighbours' link. Printed merchant icons count even on unused market sites.
export function tally(s){
  const icons=Object.fromEntries(Object.entries(cities).map(([id,c])=>[id,c.merchant?2:0]))
  const rows=s.players.map(p=>({before:p.vp,industry:0,network:0,total:p.vp,details:[]}))
  for(const [slot,b] of Object.entries(s.buildings)){
    if(!b.flipped)continue
    const loc=slot.split(':')[0],t=tile(b),row=rows[b.owner]
    icons[loc]+=t.links
    row.industry+=t.vp
    row.details.push([cities[loc].name+' · '+names[b.type]+' '+t.level+' 级',t.vp])
  }
  for(const [id,owner] of Object.entries(s.links)){
    const {a,b,c}=edges[id]
    const ends=c?[a,b,c]:[a,b],row=rows[owner]
    const points=ends.reduce((sum,k)=>sum+icons[k],0)
    row.network+=points
    row.details.push([ends.map(k=>cities[k].name).join('—'),points])
  }
  for(const [i,r] of rows.entries()){
    r.total+=r.industry+r.network
    if(!s.intro)continue
    const p=s.players[i]
    const cash=Math.min(15,Math.floor(Math.max(0,p.money)/4))
    const level=income(p.pos)
    const repeat=Object.values(s.buildings).reduce((sum,b)=>
      sum+(b.owner===i&&b.flipped&&tile(b).level>=2?tile(b).vp:0),0)
    r.extra=cash+level+repeat
    r.total+=r.extra
    r.details.push(['教学 · 每 £4 得 1 分（上限 15）',cash],['教学 · 收入等级',level],['教学 · 已翻面的二级及以上产业再计分',repeat])
  }
  return rows
}
export function ranking(s,rows){
  return s.order.slice().sort((a,b)=>rows[b].total-rows[a].total||
    income(s.players[b].pos)-income(s.players[a].pos)||s.players[b].money-s.players[a].money)
}
function score(s){
  const rows=tally(s)
  s.settlements.push({era:s.era,rows})
  rows.forEach((r,i)=>{
    s.players[i].vp=r.total
    s.logs.push(eraName(s)+'结算 · '+seatName(i)+' · 线路 +'+r.network+'，产业 +'+r.industry+(s.intro?'，教学加计 '+r.extra:'')+'，累计 '+r.total+' 分')
  })
  if(s.era==='rail'||s.intro){
    const order=ranking(s,rows),first=s.players[order[0]]
    const tied=order.filter(i=>s.players[i].vp===first.vp)
    const byIncome=tied.filter(i=>income(s.players[i].pos)===income(first.pos))
    const winners=byIncome.filter(i=>s.players[i].money===first.money)
    const tie=tied.length===1?'':winners.length>1?'（收入和现金也相同）':
      byIncome.length===1?'（同分，收入等级更高）':'（同分同收入，现金更多）'
    const reason=winners.map(seatName).join('、')+'以 '+first.vp+' 分'+(winners.length===1?'获胜':'战平')+tie
    s.result={winner:winners.length===1?winners[0]:null,winners,draw:winners.length>1,reason}
    s.logs.push(reason)
    s.turn=null;s.phase='end';s.remaining=0
    return
  }
  s.links={}
  for(const [key,b] of Object.entries(s.buildings))if(tile(b).level===1)delete s.buildings[key]
  for(const m of s.merchants)m.beer=Number(m.types.length>0)
  s.deck=shuffle(s.players.flatMap(p=>p.discard))
  for(const p of s.players){
    p.top=null;p.discard=[]
    refill(s,p)
  }
  s.era='rail'
  s.round=1
  s.logs.push('移除运河及地图上的一级产业，补满商人啤酒，重洗普通牌并发牌')
  begin(s)
}
function resolveDebt(s){
  for(const seat of s.order){
    const p=s.players[seat]
    if(p.money>=0)continue
    if(assets(s,seat).length){
      s.turn=seat;s.phase='liquidate'
      return
    }
    const penalty=Math.min(-p.money,p.vp)
    s.logs.push(seatName(seat)+' 无法补足 £'+(-p.money)+'，扣除 '+penalty+' 分')
    p.vp-=penalty;p.money=0
  }
  if(s.round===s.rounds)score(s)
  else {s.round++;begin(s)}
}
function next(s){
  s.phase='act'
  if(--s.remaining>0)return
  refill(s,s.players[s.turn])
  const idx=s.order.indexOf(s.turn)
  if(idx+1<s.order.length){
    s.turn=s.order[idx+1]
    s.remaining=s.era==='canal'&&s.round===1?1:2
    return
  }
  // Equal spending preserves the just-completed turn order.
  s.order.sort((a,b)=>s.players[a].spent-s.players[b].spent)
  const final=(s.era==='rail'||s.intro)&&s.round===s.rounds
  const books=s.players.map((p,i)=>{
    const amount=final?0:income(p.pos)
    const text=seatName(i)+'支出 £'+p.spent+(final?'':'，收入 '+(amount<0?'−':'')+'£'+Math.abs(amount))
    p.money+=amount;p.spent=0
    return text
  })
  s.logs.push('第 '+s.round+' 轮结账 · '+books.join(' / ')+(final?' · 终局不收收入':''))
  resolveDebt(s)
  if(!final)return s.order
}

function discard(s,p,plan,discards){
  const required=s.phase==='act'?(plan.kind==='scout'?3:1):0
  if(!Array.isArray(discards)||discards.length!==required)throw Error('请按要求选择弃牌')
  for(const card of discards){
    const index=p.hand.indexOf(card)
    if(index<0||plan.cards&&!plan.cards.includes(card))throw Error('所选手牌不能用于这次行动')
    p.hand.splice(index,1)
    if(!wild(card)){
      p.discard.push(card)
      p.top=card
    }
  }
  if(required)s.logs.push(seatName(s.turn)+' · 弃牌 '+discards.map(cardName).join('、'))
}

// Execute only the visible, deterministic effect. Never draw a card, run a
// bot, collect end-of-round income or change turns while previewing a move.
function execute(s,seat,plan){
  if(plan.kind==='loan'){
    const p=s.players[seat],target=income(p.pos)-3
    while(income(p.pos)>target)p.pos--
    p.money+=30
    s.logs.push(seatName(seat)+' · 贷款 £30，收入降至 £'+target)
  }else apply(s,seat,plan)
}
export function preview(visible,plan){
  if(!['build','network','develop','sell','loan'].includes(plan.kind))return null
  const seat=visible.turn
  const after=structuredClone({...visible,settlements:[],logs:[],receipts:[]})
  execute(after,seat,plan)
  const before=tally(visible)
  return {
    money:after.players[seat].money,
    flips:after.logs.filter(note=>note.includes('翻面')),
    scores:tally(after).map((row,i)=>({total:row.total,delta:row.total-before[i].total}))
  }
}

// Keep earlier records shared across bot replies. JSON restores mutable arrays,
// so take a frozen copy on first use rather than freezing the caller's state.
function immutable(value){
  if(value===null||typeof value!=='object'||Object.isFrozen(value))return value
  if(Array.isArray(value))return Object.freeze(value.map(immutable))
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([k,v])=>[k,immutable(v)])))
}

// Public fields only. In particular, a build plan's "cards" lists *every*
// matching card in hand and must never reach other seats. Discards, flips
// and auto-sales already have public log entries in [from, until).
function receipt(before,s,plan){
  const {turn:actor,era,round,remaining}=before
  const action=(era==='canal'&&round===1)||remaining===2?1:2
  const r={number:s.serial,actor,kind:plan.kind,era,round,action,
    from:before.logs.length,until:s.logs.length}
  if(plan.cost>0)r.cost=plan.cost
  if(plan.slot){
    const b=s.buildings[plan.slot]??before.buildings[plan.slot]
    r.slot=plan.slot
    r.type=b.type
    r.level=tile(b).level
  }
  if(plan.edges)r.edges=plan.edges
  if(plan.types)r.types=plan.types
  if(plan.merchant!=null){
    r.merchant=plan.merchant
    if(plan.sources.some(p=>p.from==='merchant'))r.merchantBeer=true
  }
  for(const [i,p] of before.players.entries()){
    const q=s.players[i]
    if(p.money!==q.money||p.pos!==q.pos||p.vp!==q.vp){
      ;(r.changes??=[]).push([i,p.money,q.money,p.pos,q.pos,p.vp,q.vp])
    }
  }
  for(const source of plan.sources||[]){
    const owner=before.buildings[source.from]?.owner
    if(owner==null||owner===actor)continue
    const existing=r.borrowed?.find(([slot])=>slot===source.from)
    if(existing)existing[2]++
    else (r.borrowed??=[]).push([source.from,owner,1])
  }
  const old=before.buildings[plan.slot]
  if(plan.kind==='build'&&old&&old.owner!==actor)r.replaced=old.owner
  for(const key of new Set([...Object.keys(before.buildings),...Object.keys(s.buildings)])){
    const x=before.buildings[key]?.qty??0,y=s.buildings[key]?.qty??0
    if(x!==y)(r.resources??=[]).push([key,x,y,(s.buildings[key]??before.buildings[key]).type])
  }
  for(const k of ['coal','iron']){
    const x=before.market[k],y=s.market[k]
    if(x!==y)(r.market??=[]).push([k,x,y])
  }
  return r
}

// Reuse generated plans only for the exact in-memory state of an immediate bot
// reply. HTTP actions never supply a trusted plan or a client-computed cost.
const botPlans=new WeakMap()
export function play(state,seat,action){
  if(state.result||state.turn!==seat)throw Error('还没有轮到你行动')
  if(action?.serial!==state.serial)throw Error('局面已变化，请重新选择')
  const plan=Number.isInteger(action.choice)&&(botPlans.get(state)??legal(state))[action.choice]
  if(!plan)throw Error('该行动当前不可用')
  const s={...state,players:state.players.map(p=>({...p,stock:{...p.stock},hand:p.hand.slice(),discard:p.discard.slice()})),
    buildings:Object.fromEntries(Object.entries(state.buildings).map(([k,b])=>[k,{...b}])),
    market:{...state.market},links:{...state.links},merchants:state.merchants.map(m=>({...m})),
    order:state.order.slice(),deck:state.deck.slice(),logs:state.logs.slice(),settlements:state.settlements.slice()}
  const p=s.players[seat]
  discard(s,p,plan,action.discards)
  s.serial++
  const who=seatName(seat)+' · '
  switch(plan.kind){
    case 'liquidate':{
      const b=s.buildings[plan.slot],amount=liquidationValue(b)
      p.money+=amount
      delete s.buildings[plan.slot]
      s.logs.push(who+'变卖'+cities[plan.slot.split(':')[0]].name+names[b.type]+'，收回 £'+amount)
      break
    }
    case 'pass':s.logs.push(who+'跳过行动');break
    case 'scout':
      p.hand.push('wildIndustry','wildCity')
      s.logs.push(who+'探查，取得万能产业和万能地点牌');break
    case 'done':s.logs.push(who+'结束出售');break
    default:
      execute(s,seat,plan)
      if(plan.kind==='sell')s.phase='sell'
  }
  // Snapshot before collecting income, clearing obsolete tiles or scoring.
  // Continuations and compulsory sales each get their own serial and log span.
  const record=receipt(state,s,plan)
  if(plan.kind==='liquidate')resolveDebt(s)
  else if(plan.kind!=='sell'||!options(s,seat).length){
    const order=next(s)
    if(order)record.order=order
  }
  record.end=s.logs.length
  s.receipts=immutable([...(state.receipts??[]),record])
  return s
}
export function bot(s,seat){
  if(s.result||s.turn!==seat)return null
  const visible=view(s,seat),plans=legal(visible)
  botPlans.set(s,plans)
  return decide(visible,seat,plans)
}
