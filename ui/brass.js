import {updateFeed,replayFeed} from './action-feed.js'
import {describeBrass} from './brass-feedback.js'
import {illustrations} from './brass-art.js'
import {legal,cardName,price,preview,rules} from '../games/brass.mjs'
import {types,tiles,cities,names,edges,income} from '../games/brass-data.mjs'
import {renderBoard,colors,icon,locateAction} from './brass-board.js'
import {openPanel,checkSettlement} from './brass-panels.js'

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const signs={
  guide:'M12 6Q7 2 2 4v15q5-2 10 1 5-3 10-1V4q-5-2-10 2v14',
  menu:'M3 5h18M3 12h18M3 19h18',
  build:'M2 21V11l6-4v4l6-4v4h2l1-9h3l1 9v10zM6 15v2m5-2v2m5-2v2',
  network:'M7 2 3 22M17 2l4 20M5 5h14M4 10h16M3 15h18M2 20h20',
  develop:'M9 18v-2c0-2-4-3-4-8a7 7 0 0 1 14 0c0 5-4 6-4 8v2zM10 22h4m-2-5v-6m-3-2 3 3 3-3',
  sell:'M4 12v9h16v-9M2 9l3-6h14l3 6a3.4 3.4 0 0 1-6.7 0 3.4 3.4 0 0 1-6.6 0A3.4 3.4 0 0 1 2 9Zm7 12v-6h5v6',
  loan:'M2 8l10-6 10 6H2Zm4 3v7m6-7v7m6-7v7M3 21h18',
  scout:'M4 5h10v15H4zM9 2h8l3 15h-3M7 12h4M9 10v4',
  pass:'M4 6l11 6-11 6zM19 6v12',
  mat:'M3 4h18v16H3zM3 10h18M10 10v10',
  logs:'M5 3h14v18H5zM3 7h4M3 12h4M3 17h4M10 8h6m-6 4h6m-6 4h4',
  scores:'M6 3h12v5a6 6 0 0 1-12 0zM6 5H2v2q0 5 5 5M18 5h4v2q0 5-5 5M12 15v5m-5 1h10',
  back:'M9 4 2 11l7 7M3 11h11q7 0 7 8',
  city:'M12 22C9 18 4 12 4 9a8 8 0 1 1 16 0c0 3-5 9-8 13ZM9 9a3 3 0 1 0 6 0 3 3 0 0 0-6 0',
  canal:'M3 15l-2-5 11-3 11 3-2 5M6 8V4h12v4M12 8v7M2 20q3-4 6 0 4-4 8 0 3-4 6 0',
  deck:'M8 3h12v15H8zM4 6v15h12'
}
const glyph=k=>`<svg viewBox="0 0 24 24" aria-hidden="true" class="bb-mark" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${signs[k]}"/></svg>`
const labels={build:'建造',network:'铺路',develop:'研发',sell:'出售',loan:'贷款',scout:'探查',pass:'跳过',done:'结束出售',liquidate:'变卖'}
const actions=['build','network','develop','sell','loan','scout','pass']
const bonus={vp3:'＋3 分',vp4:'＋4 分',cash:'＋£5',income:'收入轨＋2 格',develop:'免费研发'}
const citiesAt=slot=>cities[slot.split(':')[0]]
const route=i=>[edges[i].a,edges[i].b,edges[i].c].filter(Boolean).map(k=>cities[k].name).join(' — ')
const byType=t=>icon(t)+names[t]
const typesAt=card=>card.split('+').filter(t=>names[t])
const signed=x=>x>0?'+'+x:x
const lvl=n=>['','Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ','Ⅶ','Ⅷ'][n]||n
const dot=i=>`<b class="bb-seat" style="--seat:${colors[i]}">${i+1}</b>`
function tileText(t,output){
  return `£${t.cost}${t.coal?' ＋ 煤'+t.coal:''}${t.iron?' ＋ 铁'+t.iron:''}　${t.vp} 分 · 收入轨＋${t.income} 格 · 连接 ${t.links}${t.beer?' · 卖出需 '+t.beer+' 啤酒':''}${output?' · 产出 '+output:''}`
}
function cardHelp(c){
  if(c==='wildCity')return '可在任何有名称的地点建造，不含两处农场酒厂。'
  if(c==='wildIndustry')return '可在你的网络内建造任何产业，也可建造相连的农场酒厂。'
  if(cities[c])return '地点牌 · 无需在你的网络内。可用地块类型为'+[...new Set(cities[c].slots.flat())].map(t=>names[t]).join('、')+'。'
  return '产业牌 · 在你的网络内建造'+typesAt(c).map(t=>names[t]).join('或')+'。若你在地图上还没有产业或线路，可以在任意合法地点建造。'
}

const guideButton=`<button data-bb="guide" aria-label="行动指引" aria-haspopup="dialog">${glyph('guide')}指引</button>`
const rulebook=rules.split('\n').map(line=>{
  const [title,text]=line.split('｜')
  return '<p><b>'+esc(title)+'</b>　'+esc(text)+'</p>'
}).join('')
function hints(v){
  return {
    build:'地点牌直达指定城市。产业牌在自己的网络内用，空网络可另起点。优先用专用空位，只能建玩家板上尚存的最低等级。'+(v.era==='canal'?'运河时代每城限一家自己的产业。':'标有限运河的板块须先研发移除。'),
    network:'从自己的产业或线路端点延伸，空网络可任选起点。'+(v.era==='canal'?'一段运河 £3。':'单段 £5，双段共 £15 加一桶酒。每段铺完立即取一煤，不能借第二段为第一段取煤。'),
    develop:'从玩家板依次移除一至两块，每块用一铁。可重复同类，带禁研发标记的陶瓷厂只能建造。',
    sell:'找相连且匹配的商人，按需付酒后翻面。可借道对手线路。用该商人的酒才有奖励，继续出售无需再弃牌。',
    loan:'获得 £30，收入降三级至相应等级的最高格，最低 −10。收到的钱不冲抵当轮支出。',
    scout:'弃三张牌，换万能地点与万能产业各一张。持有任一万能牌时不能探查。',
    pass:'弃一张牌，放弃这一次行动。尚有第二次行动时仍可继续。',
    liquidate:'按建造价的一半向下取整收回现金，不能卖线路。补足欠款就停止。无产业可卖时，每缺 £1 扣 1 分，最低 0 分。'
  }
}
// Query the same legal plans as the board with only the cash constraint
// relaxed. This distinguishes an exact shortfall from a blocked route.
function blocked(v,kind,card,plans=[]){
  const p=v.players[v.turn]
  if(kind==='loan')return '收入等级为 '+income(p.pos)+'，再降三级会低于 −10。'
  if(kind==='scout')return p.hand.some(c=>c.startsWith('wild'))?'手里还有万能牌，先用掉它。':'只有 '+p.hand.length+' 张牌，需要至少三张。'
  if(kind==='pass')return '没有手牌可弃。'
  if(kind==='sell'){
    const stock=Object.values(v.buildings).filter(b=>b.owner===v.turn&&!b.flipped&&['cotton','pottery','goods'].includes(b.type))
    if(!stock.length)return '没有未翻面的棉纺厂、制造厂或陶瓷厂。'
    if(!stock.some(b=>v.merchants.some(m=>m.types.includes(b.type))))return '没有商人收购你的产品。'
    return '请检查通往匹配商人的线路和可用啤酒。'
  }
  const matching=plans.filter(a=>a.kind===kind&&(!card||kind!=='build'||a.cards.includes(card)))
  if(matching.length){
    const min=matching.reduce((cost,a)=>Math.min(cost,a.cost),Infinity)
    return '最低需 £'+min+'，还差 £'+(min-p.money)+'。'
  }
  if(kind==='network')return Object.values(v.links).filter(x=>x===v.turn).length>=14?'线路板块已用完。':'没有可铺的线路。请检查网络端点'+(v.era==='rail'?'及煤炭来源。':'。')
  if(kind==='develop')return '可研发板块已耗尽或被禁止研发的板块挡住。'
  if(card&&plans.some(a=>a.kind==='build'))return cardName(card)+'无匹配方案，试试换牌。'
  return '没有匹配方案，请核对牌、空位、可建等级和相连煤源。'
}

function top(v){
  const rail=v.era==='rail'
  return `<button data-bb="menu" aria-label="房间菜单" title="大厅、房间号、规则及认输" aria-expanded="false">${glyph('menu')}</button>
    <strong class="bb-title">工业革命<span> · </span>伯明翰</strong>
    <strong class="bb-age">${glyph(rail?'network':'canal')}${v.intro?'教学':rail?'铁路':'运河'}<span>${v.intro?'局':'时代'}</span></strong>
    <span class="bb-round"><span>第 </span>${v.round} / ${v.rounds} 轮</span>
    <span class="bb-deck" title="剩余牌库">${glyph('deck')}${v.deck}</span>
    <button class="bb-rates" data-panel="market" title="市场余量及价格" aria-label="市场价格"><i></i>£${price(v,'coal')}<i></i>£${price(v,'iron')}</button>
    <div class="bb-tools">${[['mat','玩家板'],['scores','计分'],['logs','日志']].map(([k,n])=>`<button data-panel="${k}" title="${n}" aria-label="${n}">${glyph(k)}<span>${n}</span></button>`).join('')}</div>`
}
function roster(room,v){
  return `<div class="bb-columns"><span>行动顺序</span><span>现金</span><span>收入</span><span>花费</span><span>得分</span></div>`+
    v.order.map(i=>{
      const p=v.players[i],me=i===room.seat,now=i===v.turn&&room.status==='playing'
      const who=esc(room.players[i])
      return `<button class="bb-player${me?' bb-me':''}${now?' bb-turn':''}" data-panel="mat" data-seat="${i}" title="${who} · 点击查看产业和收入轨" aria-label="查看 ${who} 玩家板">
        <span>${dot(i)}<b>${me?'我':who}</b></span><span>£${p.money}</span><span>${signed(income(p.pos))}</span><span>£${p.spent}</span><strong>${p.vp}</strong></button>`
    }).join('')
}
function nextTiles(v,me){
  return types.map(k=>{
    const piece=tiles[k][v.players[me].stock[k]]
    const available=piece&&piece[v.era]
    const text=piece?(available?'£'+piece.cost:(piece.canal?'限运河':'限铁路')):'用完'
    const cost=available?tileText(piece,k==='beer'&&v.era==='rail'?2:piece.output):text
    return `<span title="${names[k]} · ${cost}">${icon(k)}<small>${piece?lvl(piece.level):'—'}</small><b>${text}</b></span>`
  }).join('')
}
function journal(room,previous){
  const all=room.view.receipts||[]
  const history=all.slice(-10).reverse().map(r=>{
    const name=r.actor===room.seat?'我':room.players[r.actor]
    return name+' · '+describeBrass(r,room).title
  })
  const count=all.filter(r=>r.from>=previous).length
  const first=history.shift()||room.logs.at(-1)||'尚无行动'
  return `<div class="bb-records"><span class="bb-latest">${glyph('logs')}<b>${esc(first)}</b><em>${count>1?count+' 条 · ':''}${all.length?'回放':'日志'}</em></span>
    ${history.map(text=>'<span>'+esc(text)+'</span>').join('')}</div>`
}
function sourceText(v,s){
  const what={coal:'煤',iron:'铁',beer:'啤酒'}[s.type]
  if(s.from==='market')return '市场'+what+' £'+s.price
  if(s.from==='merchant')return '商人啤酒'
  const b=v.buildings[s.from]
  return citiesAt(s.from).name+' · '+(b.owner+1)+' 号'+what+' ('+(+s.from.split(':')[1]+1)+'号地)'
}
function summary(v,p,me){
  const stock=v.players[me].stock
  const b=v.buildings[p.slot]
  const card=t=>tiles[t][stock[t]]
  switch(p.kind){
    case 'build':{
      const t=card(p.type)
      return (b?'覆盖 ':'')+citiesAt(p.slot).name+' '+(+p.slot.split(':')[1]+1)+' 号位 · '+names[p.type]+lvl(t.level)+'　'+tileText(t,p.type==='beer'&&v.era==='rail'?2:t.output)
    }
    case 'network':return p.edges.map(route).join('，')
    case 'develop':return '移除 '+p.types.map((t,i)=>names[t]+lvl(tiles[t][stock[t]+(i&&p.types[0]===t?1:0)].level)).join('、')
    case 'liquidate':return '移除 '+citiesAt(p.slot).name+'的'+names[b.type]+'，收回 £'+Math.floor(tiles[b.type][b.index].cost/2)
    case 'sell':{
      const m=v.merchants[p.merchant],town=cities[m.city]
      const gain=p.sources.some(s=>s.from==='merchant')?(p.bonusType?'免费研发 '+names[p.bonusType]:town.bonus==='develop'?'放弃研发':bonus[town.bonus]):''
      return citiesAt(p.slot).name+names[b.type]+' → '+town.name+(gain?' · '+gain:'')
    }
    case 'loan':return '获得 £30，收入等级降至 '+signed(income(v.players[me].pos)-3)
    case 'pass':return '弃 1 张牌，放弃这次行动'
    case 'scout':return '弃 3 张牌，换取万能地点牌和万能产业牌各 1 张'
  }
}

// A draft only filters complete legal plans. No half-completed action is sent
// to the server, and backing up never reveals an earlier card choice.
function steps(kind,v,me){
  const fields=[]
  const add=(title,get,label,board=null)=>fields.push({title,get,label,board})
  if(['build','sell','liquidate'].includes(kind))add(kind==='build'?'选择建造地块':kind==='sell'?'选择要出售的产业':'选择变卖的产业',p=>p.slot,k=>{
    const location=citiesAt(k),i=+k.split(':')[1],b=v.buildings[k]
    const badge=b?dot(b.owner)+byType(b.type)+lvl(tiles[b.type][b.index].level):location.slots[i].map(byType).join(' / ')
    return `${location.name} · ${i+1}　${badge}${b&&kind==='build'?' · 覆盖':''}`
  },'slot')
  if(kind==='build')add('选择产业',p=>p.type,t=>byType(t)+' '+lvl(tiles[t][v.players[me].stock[t]].level))
  if(kind==='network')for(let i=0;i<2;i++)add(i?'修一段或再选第二段':'选择线路',p=>p.edges[i]??null,j=>j===null?'只修第一段':route(j),'edge')
  if(kind==='develop')for(let i=0;i<2;i++)add(i?'研发一块或再选第二块':'选择研发产业',p=>p.types[i]??null,(t,p)=>{
    if(!t)return '只研发第一块'
    const m=tiles[t][v.players[me].stock[t]+(i&&t===p.types[0]?1:0)]
    return byType(t)+' '+lvl(m.level)
  })
  if(kind==='sell')add('选择商人',p=>p.merchant,i=>{
    const m=v.merchants[i],city=cities[m.city]
    return city.name+' · '+(i+1)+' 号 '+(m.beer?'有酒 · '+bonus[city.bonus]:'无酒')
  },'merchant')
  for(let i=0;i<4;i++)add('选择资源来源',p=>p.sources?.[i]?.from??null,(k,p)=>k===null?'不用资源':sourceText(v,p.sources[i]))
  if(kind==='sell')add('选择免费研发奖励',p=>p.bonusType??null,t=>t?byType(t):'放弃奖励')
  return fields
}

function forecast(v,plan){
  const info=preview(v,plan)
  if(!info)return ''
  const scores=info.scores.map(({total,delta},i)=>
    '<span>'+dot(i)+' '+total+' 分 <b>'+(!delta?'不变':signed(delta))+'</b></span>').join('')
  const change=info.scores[v.turn].delta
  const flips=info.flips.map(line=>'<p>'+esc(line)+'</p>').join('')
  return `<details class="bb-forecast"><summary>余 £${info.money} · 预估得分${change?' '+signed(change):'不变'}${info.flips.length?' · '+info.flips.length+' 块翻面':''}</summary>
    <div>假设行动后即结束时代，不含轮末收支</div><div class="bb-delta">${scores}</div>${flips}</details>`
}
function fresh(v){
  return {path:[],cards:[],kind:v.phase==='liquidate'?'liquidate':v.phase==='sell'?'sell':null}
}
export function renderTable(root,room,send){
  const v=room.view
  const active=room.status==='playing'&&room.seat===v.turn
  const me=room.seat,hand=v.players[me].hand
  const list=active?legal(v):[]
  const notes=hints(v)
  const discarding=active&&v.phase==='act'
  let draft=fresh(v),undo=[],sending=false,error=''
  let el=root.querySelector('.bb-game')
  if(!el){
    root.innerHTML=`<div class="bb-game"><div class="bb-top"></div><div class="bb-map"></div>
    <aside class="bb-desk"><div class="bb-roster"></div><button data-panel="mat" aria-label="我的下一块产业" class="bb-stock"></button><button data-panel="logs" class="bb-last"></button><div class="bb-play"></div></aside></div>`
    el=root.firstElementChild
  }
  const previous=el.dataset.recordCount===undefined?room.logs.length:Number(el.dataset.recordCount)
  Object.assign(el.dataset,{recordCount:room.logs.length,active,phase:room.status==='playing'?v.phase:'end',serial:v.serial})
  const q=s=>el.querySelector(s)
  q('.bb-top').innerHTML=top(v)
  q('.bb-roster').innerHTML=roster(room,v)
  q('.bb-stock').innerHTML=nextTiles(v,me)
  const last=q('.bb-last')
  if(v.receipts?.length){
    delete last.dataset.panel
    last.dataset.bb='replay'
    last.setAttribute('aria-label','回放全部行动')
  }
  last.innerHTML=journal(room,previous)
  q('.bb-last').classList.toggle('bb-fresh',room.logs.length>previous)
  q('.bb-last').title=q('.bb-latest b').textContent+' · 点击回放'
  q('[data-bb="menu"]').setAttribute('aria-expanded',el.classList.contains('bb-expanded'))
  let selections=[],step,plan,validCards,required,possible
  function remember(change){
    if(sending)return
    undo.push(draft)
    draft={...draft,...change}
    redraw()
  }
  function setKind(kind){
    if(kind==='done'){commit(list.find(p=>p.kind==='done'));return}
    remember({kind,path:[],cards:draft.cards.slice(0,kind==='scout'?3:1)})
  }
  function select(i){
    if(!step||!selections[i])return
    const value=selections[i][0]
    remember({path:[...draft.path,{step,value}]})
  }
  function onMap(kind,id){
    if(sending||q('.bmb-locating'))return
    if(!draft.kind&&kind==='slot'){
      remember({kind:'build',path:[{step:steps('build',v,me)[0],value:id}]})
    }else if(step?.board===kind)select(selections.findIndex(([k])=>k===id))
  }
  function chooseCard(i){
    const cards=draft.cards
    if(cards.includes(i))remember({cards:cards.filter(x=>x!==i)})
    else if(required===1)remember({cards:[i]})
    else if(cards.length<required)remember({cards:[...cards,i]})
  }
  function available(p){return p.kind!=='build'||!draft.cards.length||p.cards.includes(hand[draft.cards[0]])}
  function resolve(){
    const {kind,path}=draft
    step=null;plan=null;selections=[]
    required=discarding?(kind==='scout'?3:1):0
    const choices=list.filter(p=>p.kind===kind&&path.every(f=>f.step.get(p)===f.value))
    validCards=kind==='build'?new Set(choices.flatMap(p=>p.cards)):null
    possible=choices.filter(available)
    if(!possible.length)return
    for(const f of steps(kind,v,me)){
      const variants=new Map()
      for(const p of possible){
        const key=f.get(p)
        const row=variants.get(key)
        if(row){
          row[2]=Math.min(row[2],p.cost)
          row[3]=Math.max(row[3],p.cost)
        }else variants.set(key,[key,p,p.cost,p.cost])
      }
      if(variants.size<=1)continue
      step=f
      selections=[...variants.values()].sort(([a],[b])=>a===null?-1:b===null?1:0)
      return
    }
    plan=possible[0]
  }
  async function commit(p){
    if(!p||sending||draft.cards.length!==required)return
    sending=true
    redraw()
    try{
      await send({serial:v.serial,choice:list.indexOf(p),discards:draft.cards.map(i=>hand[i])})
    }catch(e){
      if(el.dataset.serial!==String(v.serial)||!el.isConnected||el.dataset.phase!==v.phase)return
      sending=false;error=e.message||'提交失败，请再试一次'
      redraw()
    }
  }
  function handHTML(){
    if(!hand.length)return ''
    const {cards}=draft
    const status=!discarding?'手牌 '+hand.length:required===3?'弃牌 '+cards.length+' / 3':cards.length?'已选 '+esc(cardName(hand[cards[0]])):draft.kind==='build'?'选择匹配的手牌':draft.kind?'选择 1 张弃牌':'我的手牌'
    return `<div class="bb-hand-title"><b>${status}</b><span>${discarding?'提交前仅自己可见':'仅自己可见'}</span></div>
      <div class="bb-hand">${hand.map((c,i)=>{
        const selected=cards.includes(i)
        const valid=discarding&&!sending&&(!validCards||validCards.has(c))&&(selected||required===1||cards.length<required)
        const city=cities[c],wild=c.startsWith('wild')
        const sign=city?glyph('city'):wild?'✦':typesAt(c).map(icon).join('')
        const desc=cardHelp(c)
        const key=({wildCity:'wild-location',wildIndustry:'wild-industry','cotton+goods':'cotton-goods'})[c]||c
        const art=illustrations.includes(key)?`<img alt="" src="/art/brass/${key}.webp">`:''
        return `<button class="bb-card ${city?'bb-place':wild?'bb-wild':'bb-industry'}" data-card="${i}" aria-pressed="${selected}" ${valid?'':'disabled'} aria-label="${cardName(c)} · ${desc}">
          <span>${sign}</span><b>${cardName(c)}</b>${selected?'<i>✓</i>':''}<em>${art}${desc}</em></button>`
      }).join('')}</div>`
  }
  function guideHTML(){
    const {kind,cards}=draft
    const p=v.players[me],card=cards.length?hand[cards[0]]:null
    const kinds=active&&kind?[kind]:actions
    const resources=kinds.some(k=>['build','network','develop','sell'].includes(k))
    const drill={build:v.era==='canal'?0:8,network:v.era==='canal'?1:7,develop:3,sell:6,loan:4,scout:5,pass:5,liquidate:9}
    const task=!active?'等待对手时可以先了解行动。':step?step.title+' · '+selections.length+' 个选项':
      plan?summary(v,plan,me):card?'已选 '+cardName(card)+' · 只有建造需匹配牌':'先选手牌或行动，灰色行动的限制见下方。'
    let rich
    const rows=kinds.map(k=>{
      const offers=kind&&active?possible:list.filter(a=>a.kind===k&&available(a))
      const locked=active&&!offers.length
      let status=''
      if(locked){
        if(['build','network','develop'].includes(k))rich??=legal({...v,players:v.players.map((a,i)=>i===me?{...a,money:Infinity}:a)})
        status=blocked(v,k,card,rich)
      }else if(active){
        const min=offers.reduce((cost,a)=>Math.min(cost,a.cost),Infinity)
        const max=offers.reduce((cost,a)=>Math.max(cost,a.cost),0)
        const discards=k==='scout'?3:required
        status=(discards?'弃 '+discards+' 张':'无需弃牌')+(max?' · 支出 £'+min+(min===max?'':'–'+max):'')
      }
      return `<section data-guide-kind="${k}" class="${locked?'bp-locked':''}">
        <strong>${labels[k]}</strong><span>${esc(status)}</span>
        <button data-do="drill:brass:${drill[k]}" aria-label="练一下${labels[k]}">练一下</button>
        <p>${notes[k]}</p></section>`
    }).join('')
    const cardsInfo=[...new Set(hand)].map(c=>'<p><b>'+esc(cardName(c))+'</b>　'+esc(cardHelp(c))+'</p>').join('')
    return `<div class="bp-guide"><div><b>现金 £${p.money} · ${resources?'市场煤 £'+price(v,'coal')+' · 铁 £'+price(v,'iron'):'收入等级 '+signed(income(p.pos))}</b><br>${esc(task)}</div>
      ${rows}
      ${resources?'<p>煤取相连最近的矿，无煤须连外部市场购买。铁可取全图，用尽才可买。自己的啤酒无需连通，对手的须相连。</p>':''}
      ${cardsInfo?'<details><summary>查看我的手牌用途</summary>'+cardsInfo+'</details>':''}
      <details><summary>查看完整规则</summary>${rulebook}</details></div>`
  }
  function commandHTML(){
    if(!active)return ''
    const {kind,cards,path}=draft
    if(!kind){
      const zero=cards.length&&hand[cards[0]]
      const help=zero?(!list.some(p=>p.kind==='build'&&available(p))?'这张牌暂时不能建造，仍可用于其他行动。':cardHelp(zero)):'仅建造需匹配手牌。点「指引」查看费用和受限原因。'
      return `<div class="bb-kinds">${actions.map(k=>{
        const ok=list.some(p=>p.kind===k&&available(p))
        return `<button data-kind="${k}" title="${notes[k]}" ${ok?'':'disabled'}>${glyph(k==='network'&&v.era==='canal'?'canal':k)}${labels[k]}</button>`
      }).join('')}${guideButton}</div><p class="bb-explain">${help}</p>`
    }
    const shortage=required-cards.length
    const prompt=shortage?(kind==='scout'?'还需选 '+shortage+' 张手牌':kind==='build'?'先选择匹配的牌':'选择任意 1 张弃牌'):''
    let body=''
    if(step){
      const trail=path.map(entry=>{
        const p=possible[0]
        return entry.step.label(entry.value,p)
      }).join(' › ')
      body=`<div class="bb-prompt">${step.title}${step.board?' · 可点地图':''}</div>
        ${trail?'<div class="bb-trail">'+trail+'</div>':''}
        <div class="bb-options">${selections.map(([value,p,min,max],i)=>`<button data-option="${i}" data-value="${esc(value)}">${step.label(value,p)}${max&&step.title!=='选择资源来源'?'<small>£'+min+(min<max?' 起':'')+'</small>':''}</button>`).join('')}</div>`
    }else if(plan){
      const bill=plan.sources?.map(s=>sourceText(v,s)).join('、')
      body=`<div class="bb-recap">${summary(v,plan,me)}${bill?'<p>取用 '+bill+'</p>':''}</div>
        ${forecast(v,plan)}
        <button class="bb-send" data-submit ${shortage||sending?'disabled':''}>${sending?'提交中…':prompt||'确认'+labels[kind]+(plan.cost?' · 支付 £'+plan.cost:'')}</button>`
    }
    return `<div class="bb-edits"><strong>${labels[kind]}</strong>${guideButton}
      ${undo.length?'<button data-bb="back">'+glyph('back')+'上一步</button>':''}
      ${v.phase==='sell'?'<button data-kind="done">结束出售</button>':''}
      ${discarding?'<button data-bb="reset">取消</button>':''}</div>${body}`
  }
  function statusHTML(){
    if(room.status!=='playing')return `<button class="bb-final" data-panel="scores">${glyph('scores')}${esc(room.result?.reason||'已结束')} · 查看结算</button>`
    const note=v.phase==='sell'?'可继续出售 · 无需弃牌':v.phase==='liquidate'?'需补足 £'+(-v.players[v.turn].money):'剩 '+v.remaining+' 次行动'
    const name=active?'轮到你了':'等待 '+esc(room.players[v.turn])
    return `<div class="bb-active" role="status">${dot(v.turn)}<strong>${name}</strong><span>${note}</span>${active?"":guideButton}</div>`
  }
  function redraw(){
    resolve()
    const play=q('.bb-play')
    const highlights={slots:[],edges:[],merchants:[],select:onMap,room}
    if(!sending){
      if(step?.board)highlights[step.board+'s']=selections.map(([id])=>id).filter(id=>id!==null)
      else if(possible.length&&possible[0].slot)highlights.slots=[possible[0].slot]
      else if(possible.length&&possible[0].edges)highlights.edges=possible[0].edges
      else if(!draft.kind&&draft.cards.length)highlights.slots=list.filter(p=>p.kind==='build'&&available(p)).map(p=>p.slot)
    }
    renderBoard(q('.bb-map'),v,highlights)
    play.innerHTML=statusHTML()+(error?'<p class="bb-error" role="alert">'+esc(error)+'</p>':'')+
      commandHTML()+handHTML()
    play.classList.toggle('bb-editing',active&&Boolean(draft.kind))
    if(sending)play.querySelectorAll('button').forEach(b=>b.disabled=true)
    const desk=q('.bb-desk')
    desk.scrollTop=active&&draft.kind?Math.max(0,play.offsetTop-desk.offsetTop):0
    play.scrollTop=0
  }
  function locate(item,back){
    const map=q('.bb-map')
    if(!locateAction(map,item,back))return false
    const blocked=[q('.bb-top'),q('.bb-desk'),document.querySelector('#top')].filter(Boolean)
    blocked.forEach(node=>node.inert=true)
    return ()=>blocked.forEach(node=>node.inert=false)
  }
  el.onclick=e=>{
    const b=e.target.closest('button')
    if(!b||b.disabled)return
    const d=b.dataset
    if(d.bb==='guide')return openPanel(room,'guide',me,guideHTML())
    if(d.bb==='replay')return replayFeed(room,describeBrass,locate)
    if(d.panel)return openPanel(room,d.panel,d.seat===undefined?me:Number(d.seat))
    if(d.bb==='menu'){
      b.setAttribute('aria-expanded',el.classList.toggle('bb-expanded'))
      return
    }
    if(!active||sending)return
    error=''
    if(d.kind)setKind(d.kind)
    else if(d.card!==undefined)chooseCard(Number(d.card))
    else if(d.option!==undefined)select(Number(d.option))
    else if(d.submit!==undefined)commit(plan)
    else if(d.bb==='back'&&undo.length){draft=undo.pop();redraw()}
    else if(d.bb==='reset'){undo=[];draft=fresh(v);redraw()}
  }
  redraw()
  if(!room.tutorial)updateFeed({room,describe:describeBrass,locate,onReady:()=>checkSettlement(room)})
}
