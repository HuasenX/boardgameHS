// The strategy evaluates only public information and its own hand. In particular it
// never simulates a draw or consults an opponent's hand when comparing two moves.
import {cities, edges, income, tiles} from './brass-data.mjs'

const towns=Object.keys(cities)
const endpoints=edges.map(({a,b,c})=>c?[a,b,c]:[a,b])
const cityOf=slot=>slot.split(':')[0]
const spec=b=>tiles[b.type][b.index]
const products=['pottery','goods','cotton']
const sale=type=>products.includes(type)
const byCity=make=>Object.fromEntries(towns.map(k=>[k,make(k)]))

// Merge towns already joined by links of either colour. One step in the resulting
// graph is one *new* link, not one mile of transport through an existing network.
function mapPosition(s,seat,urgency){
  const group=byCity(k=>k)
  const points=byCity(k=>cities[k].merchant?2:0)
  const margin=byCity(()=>0), own=new Set()
  for(const [i,p] of Object.entries(s.links)){
    const ends=endpoints[i]
    for(const town of ends){
      margin[town]+=p===seat?1:-1/(s.players.length-1)
      if(p===seat)own.add(town)
    }
    const merged=ends.map(k=>group[k])
    for(const k of towns)if(merged.includes(group[k]))group[k]=merged[0]
  }
  const exits=byCity(()=>new Set()), buyers=byCity(()=>[]), barrels=byCity(()=>0)
  const pending=[], supply={beer:0,iron:0,coal:0}
  for(const [slot,b] of Object.entries(s.buildings)){
    const town=cityOf(slot)
    if(b.owner===seat)own.add(town)
    // Partly credit expected link points for factories that may still flip.
    points[town]+=spec(b).links*(b.flipped?1:urgency*.55)
    if(b.flipped)continue
    if(b.owner===seat){
      if(sale(b.type))pending.push({town,type:b.type,beer:spec(b).beer})
      else supply[b.type]+=b.qty
    }else if(b.type==='beer')barrels[group[town]]+=b.qty
  }
  for(const m of s.merchants)buyers[group[m.city]].push(m)
  for(const [i,e] of edges.entries()){
    if(!e[s.era]||i in s.links)continue
    for(const a of endpoints[i])for(const b of endpoints[i]){
      if(group[a]!==group[b])exits[group[a]].add(group[b])
    }
  }
  const distance={}
  for(const type of products){
    const d=byCity(()=>99), queue=[]
    for(const m of s.merchants){
      const k=group[m.city]
      if(m.types.includes(type)&&d[k]){d[k]=0;queue.push(k)}
    }
    for(const k of queue)for(const j of exits[k]){
      if(d[j]>d[k]+1){d[j]=d[k]+1;queue.push(j)}
    }
    distance[type]=d
  }
  const market=new Set(towns.filter(k=>cities[k].merchant).map(k=>group[k]))
  return {exits,group,points,margin,own,pending,supply,buyers,barrels,distance,market}
}

// Preserve cards that grant scarce access, especially when the network is small.
// Discard a spare copy before breaking up a varied hand.
function cardOrder(s,p,plans){
  const useful=new Set()
  for(const plan of plans)if(plan.kind==='build')for(const c of plan.cards)useful.add(c)
  const value=c=>{
    if(c==='wildCity'||c==='wildIndustry')return 15
    const space=cities[c]?.slots.filter((_,i)=>!s.buildings[c+':'+i]).length
    const access=space==null?1+c.split('+').length:space
    return access+(useful.has(c)?3:0)
  }
  return p.hand.map((card,i)=>({card,value:value(card)-(p.hand.indexOf(card)<i?4:0)}))
    .sort((a,b)=>a.value-b.value).map(x=>x.card)
}

export function decide(s,seat,plans){
  if(!plans.length)return null
  const p=s.players[seat], canal=s.era==='canal'
  const left=(s.rounds-s.round)*2+s.remaining
  const time=Math.max(0,Math.min(1,(left-1)/4))
  const future=(canal&&!s.intro)||left>1
  const cash=p.money+(s.remaining===1&&future?income(p.pos):0)
  const solvency=Math.max(0,-income(p.pos))
  const graph=mapPosition(s,seat,time)
  const {points,margin,group,pending,supply,buyers,barrels,distance,market}=graph
  const longGame=canal&&!s.intro?1:time
  const price=longGame*(p.money>35 ? .055 : .15)
  const incomeValue=longGame*(canal ? .92 : .44)*(solvency?1.5:1)
  const tileValue=(t,town)=>t.vp*(canal&&t.level>1?1.85:1)+
    t.income*incomeValue+t.links*margin[town]
  const beerNeed=pending.some(b=>distance[b.type][group[b.town]]===0&&
    b.beer>supply.beer+barrels[group[b.town]]+
      Number(buyers[group[b.town]].some(m=>m.types.includes(b.type)&&m.beer)))
  const ironVacancy=10-s.market.iron,coalVacancy=14-s.market.coal

  function sourceValue(plan){
    let score=0
    for(let i=0;i<plan.sources.length;i++){
      const {from}=plan.sources[i]
      if(from==='market')continue
      if(from==='merchant'){
        const {city}=s.merchants[plan.merchant]
        score+=({vp4:4,vp3:3,cash:5*price,income:2*incomeValue,develop:0})[cities[city].bonus]
        continue
      }
      const b=s.buildings[from], t=spec(b)
      let units=1
      for(let j=0;j<i;j++)if(plan.sources[j].from===from)units++
      const own=b.owner===seat
      if(units===b.qty){
        score+=(own?1:-1/(s.players.length-1))*t.vp*(canal&&t.level>1?1.8:1)*(1-.58*time)
        score+=margin[cityOf(from)]*t.links+(own?1:-.4)*t.income*incomeValue
      }else score+=(own ? .6 : -.25)*time
    }
    return score
  }

  function build(plan){
    const {type,slot}=plan, town=cityOf(slot), k=group[town]
    const t=tiles[type][p.stock[type]], old=s.buildings[slot]
    let score=0
    if(old?.flipped)score+=(old.owner===seat?-1:1/(s.players.length-1))*
      (spec(old).vp*(canal&&spec(old).level>1?1.85:1))-margin[town]*spec(old).links
    const worth=tileValue(t,town)
    if(sale(type)){
      const steps=distance[type][k]
      const local=buyers[k].filter(m=>m.types.includes(type))
      const beer=supply.beer+barrels[k]+Number(local.some(m=>m.beer))
      const missing=t.beer>beer?1:0
      const ready=steps===0&&!missing
      // A new sale needs at least one more action, even on a connected site.
      if(left<2+steps+missing)return score+(canal&&t.level>1 ? .25*t.vp : -5)
      const reachable=s.merchants.some(m=>m.types.includes(type)&&m.beer&&t.beer&&
        (local.includes(m)||steps===1&&graph.exits[k].has(group[m.city])))
      const bonus=reachable?1.9:0
      score+=worth/(1.65+.64*steps+.36*missing)+bonus+(ready?1.7:0)
      if(steps<=1&&!pending.length)score+=1.2+Number(supply.beer>0)+1.4*Number(solvency>2)
      score-=pending.length*(ready?0:2.5)
      if(type==='pottery'&&t.level%2===0)score-=1.5
    }else if(type==='beer'){
      const beerTime=canal?Math.max(time,t.level>1 ? .35 : 0):time
      const demand=beerNeed||(!supply.beer&&!canal&&p.money>=15)
      score+=worth*(demand&&left>1 ? .82 : .54*beerTime)+(beerNeed&&left>1?6:0)
      score-=supply.beer*4
      if(canal&&!demand&&!pending.length)score-=2.6
      if(!future)score-=4
    }else{
      const vacancy=type==='iron'?ironVacancy:market.has(k)?coalVacancy:0
      const sold=Math.min(vacancy,t.output)
      for(let j=0;j<sold;j++)score+=Math.ceil((vacancy-j)/2)*price
      const activity=type==='iron' ? .65 : canal ? .35 : .75
      const fraction=t.output?sold/t.output:0
      score+=worth*(sold===t.output?1:time*(activity+fraction*.25))
      score-=supply[type]*(sold===t.output ? .15 : 1.2)
      if(type==='coal'&&market.has(k))score+=.65*time
      if(type==='iron'&&sold===t.output)score+=3.5*time
    }
    return score+Math.min(3,cities[town].slots.length)*.18*time
  }

  // Rate possible routes once, independently of competing coal/beer suppliers.
  const routes=new Map()
  function network(ids){
    const key=ids.join(',')
    if(routes.has(key))return routes.get(key)
    let score=0
    const joins=[]
    for(const i of ids){
      const parts=endpoints[i].map(k=>group[k])
      for(const k of endpoints[i]){
        score+=points[k]
        if(!graph.own.has(k))score+=Math.min(cities[k].slots.length,3)*.34*time
      }
      for(let j=joins.length-1;j>=0;j--){
        if(joins[j].some(k=>parts.includes(k)))parts.push(...joins.splice(j,1)[0])
      }
      joins.push(parts)
    }
    if(left>1&&canal&&!graph.own.size){
      // A first link to a market can make coal immediately available for
      // ironworks or a manufacturer, even without an established factory.
      for(const k of endpoints[ids[0]]){
        if(!joins[0].some(j=>market.has(j))||market.has(group[k]))continue
        if(cities[k].slots.some(slot=>slot.includes('iron'))&&ironVacancy>=4&&
          p.hand.some(c=>c===k||c==='iron'))score+=4.8
        else if(cities[k].slots.some(slot=>slot.includes('goods'))&&
          p.hand.some(c=>c===k||c.includes('goods')))score+=2.1
      }
    }
    if(left>1)for(const b of pending){
      const d=distance[b.type]
      const start=group[b.town]
      const path=joins.find(parts=>parts.includes(start))
      if(path&&d[start]>0){
        const end=Math.min(...path.map(k=>d[k]))
        if(end===0)score+=6
        else if(end<d[start])score+=3
      }
    }
    routes.set(key,score)
    return score
  }

  function develop(type,index){
    const t=tiles[type][index], next=tiles[type][index+1]
    if(!next)return -10
    if(!t[s.era])return type==='beer'?4.7:3.4
    if(type==='pottery')return 3.7
    if(t.level===1&&canal)return type==='beer'?3.25:type==='cotton'?2.55:2.05
    if(t.level===next.level)return -2
    return Math.min(2.8,(next.vp-t.vp)*.58)-.4
  }

  function rate(plan){
    if(plan.kind==='liquidate'){
      const b=s.buildings[plan.slot], t=spec(b)
      const value=b.flipped?tileValue(t,cityOf(plan.slot)):t.vp*.45
      const refund=Math.floor(t.cost/2)
      return -value+Math.min(refund,-p.money)*1.2+refund*.08
    }
    if(plan.kind==='done')return 0
    if(plan.kind==='pass')return -.04
    if(plan.kind==='loan'){
      if(!future)return -5
      if(cash<0)return 20
      if(cash<7)return 6
      if(cash<12)return 3.4
      return cash<18?2:-5
    }
    if(plan.kind==='scout')return left>2&&cash>=10?2.55:-5
    let score=sourceValue(plan)-plan.cost*price
    if(plan.kind==='sell'){
      const value=tileValue(spec(s.buildings[plan.slot]),cityOf(plan.slot))
      if(plan.bonusType)score+=Math.max(-1,develop(plan.bonusType,p.stock[plan.bonusType]))*longGame
      return score+value+time*2
    }
    if(plan.kind==='build')score+=build(plan)
    if(plan.kind==='network')score+=network(plan.edges)
    if(plan.kind==='develop'){
      if(canal&&p.pos<10)score-=2
      if(canal&&p.stock.beer>=2)score-=.8
      for(const [i,type] of plan.types.entries()){
        const index=p.stock[type]+Number(i===1&&plan.types[0]===type)
        score+=develop(type,index)*longGame
      }
    }
    if(plan.kind==='build'&&plan.type==='iron'&&ironVacancy>=tiles.iron[p.stock.iron].output)return score
    // Avoid compulsory liquidation when negative income is due this round.
    if(cash<plan.cost&&s.remaining===1&&future)score-=30
    // Withdrawing the last available loan leaves little room for recovery.
    // Keep enough cash to lay a link or open a viable mine next round.
    if(solvency>=5&&cash-plan.cost<8&&future)score-=3
    return score
  }
  let choice=0,best=-Infinity
  for(const [i,plan] of plans.entries()){
    let score=rate(plan)
    // In the short game a late loan exchanges three income levels for up
    // to eight cash points. Price the last action using the exact cash cap.
    if(s.intro&&left===1&&s.phase==='act'){
      const cashPoints=money=>Math.min(15,Math.floor(money/4))
      if(plan.kind==='loan')score=cashPoints(p.money+30)-cashPoints(p.money)-3
      else score+=cashPoints(p.money-plan.cost)-cashPoints(p.money)
    }
    if(score>best){choice=i;best=score}
  }
  const plan=plans[choice], discards=[]
  if(s.phase==='act'){
    const hand=cardOrder(s,p,plans)
    if(plan.kind==='build')discards.push(hand.find(card=>plan.cards.includes(card)))
    else discards.push(...hand.slice(0,plan.kind==='scout'?3:1))
  }
  return {serial:s.serial,choice,discards}
}
