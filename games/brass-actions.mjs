// Birmingham, rules pp. 8–11. Plans are generated identically from the acting
// player's view and the server state. No hidden card or draw pile is consulted.
import {cities, edges, tiles, types, names, maxIncome} from './brass-data.mjs'

const locations=Object.keys(cities)
const ports=locations.filter(id=>cities[id].merchant)
const ends=edges.map(e=>e.c?[e.a,e.b,e.c]:[e.a,e.b])
const at=slot=>slot.split(':')[0]
const spec=b=>tiles[b.type][b.index]
const marketCapacity={coal:14,iron:10}
const price=(type,qty)=>1+Math.floor((marketCapacity[type]-qty)/2)
const resource={coal:'煤',iron:'铁',beer:'啤酒'}
const goods=['cotton','goods','pottery']

// Ownership controls construction. Every player's links count for transport.
// A hyperedge (Kidderminster–Worcester) reaches all three ends in one step.
function context(s,seat){
  const own=new Set(),built=new Set(),adj={},resources={coal:[],iron:[],beer:[]}
  let linksLeft=14
  for(const id of locations)adj[id]=[]
  for(const [id,owner] of Object.entries(s.links)){
    if(owner===seat)linksLeft--
    for(const city of ends[id]){
      adj[city].push(ends[id])
      if(owner===seat)own.add(city)
    }
  }
  const slots=Object.keys(s.buildings).sort()
  for(const slot of slots){
    const city=at(slot),b=s.buildings[slot]
    if(b.owner===seat){
      built.add(city)
      own.add(city)
    }
    if(b.qty>0)resources[b.type].push({city,slot,owner:b.owner,qty:b.qty})
  }

  // Start from the site or *all* ends of the newly placed link. For rail
  // number two we must also be able to cross the first one, at distance 1.
  function distances(starts,extra){
    const distance={},queue=starts.slice()
    for(const id of starts)distance[id]=0
    function cross(group,d){
      for(const id of group)if(distance[id]===undefined){
        distance[id]=d
        queue.push(id)
      }
    }
    for(let j=0;j<queue.length;j++){
      const id=queue[j],d=distance[id]+1
      for(const group of adj[id])cross(group,d)
      if(extra?.includes(id))cross(extra,d)
    }
    return distance
  }
  const known={}
  const reach=id=>known[id]??=distances([id])
  return {s,seat,player:s.players[seat],own,built,resources,slots,linksLeft,reach,distances}
}

// Enumerate distinct payments, not permutations of interchangeable cubes.
// 'prior' is fixed: one coal already paid for the first of two rails. Its
// source might be the only cube at a mine, or the next market price may rise.
function payments(ctx,type,count,dist,prior=[],merchant=null){
  if(!count)return [prior]
  const {s,seat,resources}=ctx
  const available=[]
  for(const src of resources[type]){
    if(type==='beer'&&src.owner!==seat&&dist[src.city]===undefined)continue
    if(type==='coal'&&dist[src.city]===undefined)continue
    let qty=src.qty
    for(const p of prior)if(p.from===src.slot)qty--
    if(qty>0)available.push({from:src.slot,qty,d:type==='coal'?dist[src.city]:0})
  }
  if(type==='coal')available.sort((a,b)=>a.d-b.d)
  if(type==='beer'&&merchant?.beer)available.push({from:'merchant',qty:1,d:0})
  const choices=[]
  function take(left,first,paid){
    if(!left){choices.push(paid);return}
    const nearest=available.find(a=>a.qty>0)
    if(!nearest){
      if(type==='beer'||(type==='coal'&&!ports.some(id=>dist[id]!==undefined)))return
      let qty=s.market[type]-paid.filter(p=>p.type===type&&p.from==='market').length
      const bill=paid.slice()
      for(let i=0;i<left;i++)bill.push({type,from:'market',price:price(type,Math.max(0,qty--))})
      choices.push(bill)
      return
    }
    for(let i=first;i<available.length;i++){
      const src=available[i]
      if(src.d>nearest.d)break
      if(src.qty>0){
        src.qty--
        take(left-1,i,paid.concat({type,from:src.from,price:0}))
        src.qty++
      }
    }
  }
  take(count,0,prior)
  return choices
}
function offer(ctx,out,plan,base,sources){
  const cost=sources.reduce((a,b)=>a+b.price,base)
  if(cost<=ctx.player.money)out.push({...plan,cost,sources})
}

function builds(ctx,out){
  const {s,player,own,built,seat,resources,reach}=ctx
  const hand=[...new Set(player.hand)]
  for(const type of types){
    const t=tiles[type][player.stock[type]]
    if(!t?.[s.era]||t.cost>player.money)continue
    const shortage=(type==='coal'||type==='iron')&&!s.market[type]&&!resources[type].length
    for(const city of locations){
      const {slots,farm}=cities[city]
      if(!slots.some(icons=>icons.includes(type)))continue
      // The no-presence exception on p. 9 specifically requires a matching
      // undeveloped space. A city card still allows a normal overbuild.
      const connected=own.has(city)||(!own.size&&slots.some((icons,i)=>
        icons.includes(type)&&!s.buildings[city+':'+i]))
      const cards=hand.filter(card=>(!farm&&(card===city||card==='wildCity'))||
        (connected&&(card==='wildIndustry'||card.split('+').includes(type))))
      if(!cards.length)continue
      const dedicated=slots.some((icons,i)=>icons.length===1&&icons[0]===type&&!s.buildings[city+':'+i])
      for(const [i,icons] of slots.entries()){
        if(!icons.includes(type))continue
        const slot=city+':'+i,old=s.buildings[slot]
        if(s.era==='canal'&&built.has(city)&&old?.owner!==seat)continue
        // Overbuilding replaces like with like. A dual-use space cannot be
        // converted to a different industry even when replacing one's own.
        if(old){
          if(old.type!==type||t.level<=spec(old).level)continue
          if(old.owner!==seat&&!shortage)continue
        }else if(dedicated&&icons.length>1)continue
        const plan={kind:'build',type,slot,cards}
        for(const coal of payments(ctx,'coal',t.coal,reach(city))){
          for(const sources of payments(ctx,'iron',t.iron,null,coal)){
            offer(ctx,out,plan,t.cost,sources)
          }
        }
      }
    }
  }
}
function networks(ctx,out){
  const {s,own,linksLeft,player,distances,resources}=ctx
  const rail=s.era==='rail'
  if(linksLeft<1||player.money<(rail?5:3))return
  const double=rail&&linksLeft>=2&&player.money>=15&&resources.beer.length
  const open=edges.flatMap((e,i)=>e[s.era]&&s.links[i]==null?[i]:[])
  for(const i of open){
    if(own.size&&!ends[i].some(id=>own.has(id)))continue
    const plan={kind:'network',edges:[i]}
    if(!rail){
      offer(ctx,out,plan,3,[])
      continue
    }
    // A first rail may not borrow connectivity from a future second rail.
    const first=payments(ctx,'coal',1,distances(ends[i]))
    for(const src of first)offer(ctx,out,plan,5,src)
    if(!double||!first.length)continue
    for(const j of open){
      if(i===j||!ends[j].some(id=>own.has(id)||ends[i].includes(id)))continue
      const dist=distances(ends[j],ends[i])
      if(!resources.beer.some(b=>b.owner===ctx.seat||dist[b.city]!==undefined))continue
      for(const src of first){
        for(const coal of payments(ctx,'coal',1,dist,src)){
          for(const sources of payments(ctx,'beer',1,dist,coal)){
            offer(ctx,out,{kind:'network',edges:[i,j]},15,sources)
          }
        }
      }
    }
  }
}
const developable=(player,type,offset=0)=>tiles[type][player.stock[type]+offset]?.develop
function developments(ctx,out){
  const {player}=ctx
  const single=payments(ctx,'iron',1,null),pair=payments(ctx,'iron',2,null)
  for(const a of types){
    if(!developable(player,a))continue
    for(const sources of single)offer(ctx,out,{kind:'develop',types:[a]},0,sources)
    // The player chooses the first tile; check the newly exposed level if
    // they choose the same industry again. Protected pottery is never skipped.
    for(const b of types){
      if(!developable(player,b,Number(a===b)))continue
      for(const sources of pair)offer(ctx,out,{kind:'develop',types:[a,b]},0,sources)
    }
  }
}
function sales(ctx,out){
  const {s,slots,seat,player,reach}=ctx
  for(const slot of slots){
    const b=s.buildings[slot]
    if(b.owner!==seat||b.flipped||!goods.includes(b.type))continue
    const dist=reach(at(slot))
    for(const [merchant,m] of s.merchants.entries()){
      if(!m.types.includes(b.type)||dist[m.city]===undefined)continue
      for(const sources of payments(ctx,'beer',spec(b).beer,dist,[],m)){
        const plan={kind:'sell',slot,merchant,bonusType:null,cost:0,sources}
        out.push(plan)
        if(cities[m.city].bonus==='develop'&&sources.some(p=>p.from==='merchant')){
          for(const type of types)if(developable(player,type))out.push({...plan,bonusType:type})
        }
      }
    }
  }
}

export function options(s,seat){
  if(seat!==s.turn||!['act','sell'].includes(s.phase))return []
  const ctx=context(s,seat),out=[]
  if(s.phase==='act'){
    if(!ctx.player.hand.length)return []
    builds(ctx,out)
    networks(ctx,out)
    developments(ctx,out)
  }
  sales(ctx,out)
  return out
}

const title=b=>names[b.type]+' '+spec(b).level+' 级'
const place=slot=>cities[at(slot)].name+' '+(Number(slot.split(':')[1])+1)+' 号位'
const route=id=>ends[id].map(city=>cities[city].name).join('—')
const note=(s,seat,text)=>s.logs.push((seat+1)+' 号 · '+text)
function advance(p,n){
  const before=p.pos
  p.pos=Math.min(maxIncome,p.pos+n)
  return p.pos-before
}
function flip(s,slot){
  const b=s.buildings[slot]
  b.flipped=true
  const amount=advance(s.players[b.owner],spec(b).income)
  note(s,b.owner,place(slot)+'的'+title(b)+'翻面，收入轨前进 '+amount+' 格')
}
function develop(s,seat,type,bonus=false){
  const p=s.players[seat],tile=tiles[type][p.stock[type]++]
  note(s,seat,(bonus?'商人奖励 · 免费研发':'研发移除')+names[type]+' '+tile.level+' 级')
}
function bonus(s,seat,plan){
  const p=s.players[seat],m=s.merchants[plan.merchant],city=cities[m.city]
  m.beer=0
  let effect=''
  switch(city.bonus){
    case 'cash':p.money+=5;effect='获得 £5';break
    case 'vp3':case 'vp4':{
      const vp=Number(city.bonus.slice(2))
      p.vp+=vp
      effect='获得 '+vp+' VP'
      break
    }
    case 'income':effect='收入轨前进 '+advance(p,2)+' 格';break
    case 'develop':
      if(plan.bonusType){develop(s,seat,plan.bonusType,true);return}
      effect='放弃免费研发'
  }
  note(s,seat,city.name+'商人奖励 · '+effect)
}
function construct(s,seat,{type,slot}){
  const p=s.players[seat],index=p.stock[type]++,t=tiles[type][index]
  const qty=type==='beer'?(s.era==='canal'?1:2):t.output
  const b=s.buildings[slot]={owner:seat,type,index,flipped:false,qty}
  if(type!=='iron'&&type!=='coal')return
  // A coal mine sells only at construction, via any external market even
  // if no merchant tile was dealt there. Iron works need no connection.
  if(type==='coal'){
    const dist=context(s,seat).reach(at(slot))
    if(!ports.some(id=>dist[id]!==undefined))return
  }
  let revenue=0,sold=0
  while(b.qty&&s.market[type]<marketCapacity[type]){
    revenue+=price(type,++s.market[type])
    b.qty--
    sold++
  }
  if(sold){
    p.money+=revenue
    note(s,seat,place(slot)+'向市场出售 '+sold+' '+resource[type]+'，收取 £'+revenue)
    if(!b.qty)flip(s,slot)
  }
}

// Only called with a server-generated plan, on the transaction's private copy.
// No draw, discard or turn transitions here, including for a repeat sale.
export function apply(s,seat,plan){
  const p=s.players[seat]
  const {kind,slot,type,cost,sources}=plan
  const paid=' · 支出 £'+cost
  let summary
  if(kind==='build'){
    const old=s.buildings[slot]
    summary=place(slot)+(old?'覆盖 '+(old.owner+1)+' 号的'+title(old)+'，':'')+
      '建造'+names[type]+' '+tiles[type][p.stock[type]].level+' 级'+paid
  }else if(kind==='network'){
    summary=(s.era==='canal'?'修建运河 ':'铺设铁路 ')+plan.edges.map(route).join('、')+paid
  }else if(kind==='develop'){
    summary='研发 '+plan.types.length+' 块产业板块'+paid
  }else{
    const m=s.merchants[plan.merchant]
    summary=place(slot)+'的'+title(s.buildings[slot])+'向'+cities[m.city].name+'商人出售'
  }
  const payment=sources.map(src=>{
    const where=src.from==='market'?'市场 £'+src.price:
      src.from==='merchant'?'商人':place(src.from)+'（'+(s.buildings[src.from].owner+1)+' 号）'
    return resource[src.type]+'来自'+where
  })
  note(s,seat,summary+(payment.length?' · '+payment.join('、'):''))
  p.money-=cost
  p.spent+=cost
  for(const src of sources){
    if(src.from==='market')s.market[src.type]=Math.max(0,s.market[src.type]-1)
    else if(src.from==='merchant')bonus(s,seat,plan)
    else if(--s.buildings[src.from].qty===0)flip(s,src.from)
  }
  if(kind==='build')construct(s,seat,plan)
  else if(kind==='network')for(const id of plan.edges)s.links[id]=seat
  else if(kind==='develop')for(const t of plan.types)develop(s,seat,t)
  else if(kind==='sell')flip(s,slot)
}
