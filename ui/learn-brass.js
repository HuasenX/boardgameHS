// Each stop uses the ordinary player view, legal actions and authoritative
// play function. Only the starting deal and the other seat's script are fixed.
import {create,play,legal,view} from '../games/brass.mjs'
import {deck,edges,tiles} from '../games/brass-data.mjs'

const edge=(a,b)=>edges.findIndex(e=>e.a===a&&e.b===b)
const level=(t,n)=>tiles[t].findIndex(b=>b.level===n)
function place(s,slot,type,owner=0,n=1,qty=0,flipped=false){
  const index=level(type,n)
  s.buildings[slot]={type,owner,index,qty,flipped}
  const stock=s.players[owner].stock
  stock[type]=Math.max(stock[type],index+1)
}
function link(s,a,b,seat=0){s.links[edge(a,b)]=seat}
function table(){
  const s=create(),pool=deck(2)
  Object.assign(s,{order:[0,1],turn:0,round:2,remaining:2,logs:['运河时代 · 第 2 轮 · 1 号 → 2 号']})
  s.merchants=['shrewsbury','gloucester','gloucester','oxford','oxford'].map((city,i)=>{
    const types=[[],['cotton'],[],['goods'],['goods','cotton','pottery']][i]
    return {city,types,beer:Number(types.length>0)}
  })
  const first=['worcester','birmingham','coal','cannock','beer','iron','dudley','coventry']
  first.forEach(c=>pool.splice(pool.indexOf(c),1))
  for(const [i,p] of s.players.entries()){
    p.hand=i?pool.splice(0,8):first
    p.discard=[pool.pop()]
  }
  s.deck=pool
  return s
}
function opening(){
  const s=table()
  return {...s,round:1,remaining:1,logs:['运河时代 · 第 1 轮 · 1 号 → 2 号']}
}
function move(s,kind,slot){
  const choice=legal(s).findIndex(p=>p.kind===kind&&(!slot||p.slot===slot))
  return play(s,s.turn,{choice,serial:s.serial,discards:[s.players[s.turn].hand[0]]})
}
function rival(s){
  // After our £12 build the rival spends nothing, wins initiative and
  // passes twice. The first card after our refill is still Birmingham.
  return move(move(move(s,'pass'),'pass'),'pass')
}
const factory=()=>rival(move(opening(),'build','worcester:0'))
function room(s,id){
  return {game:'brass',id,createdAt:1,version:s.serial,seat:0,players:['我','对手'],
    status:s.result?'finished':'playing',view:view(s,0),result:s.result,logs:s.logs.slice()}
}
function submit(s,a){
  const next=play(s,0,a)
  // The engine shuffles at the era boundary. Deal the same 40 cards in a
  // fixed order here so that stepping back reproduces the very same hands.
  if(s.era!==next.era){
    const pool=deck(2)
    for(const player of next.players)player.hand=pool.splice(0,8)
    next.deck=pool
  }
  return next
}
// The board keeps its zoom per room. A new lesson gets a fresh view.
const chapter=(title,start,steps)=>({title,start,steps,room:s=>room(s,'study-'+title),play:submit})
const math=(step,formula,details)=>({...step,formula,details})
const tour=(title,focus,text)=>({kind:'tour',title,focus,text})
const concept=(title,text)=>({kind:'concept',title,text})
const look=(text,focus,advance)=>({text,focus,advance})
const click=(target,rule,text,context)=>({target,rule,text,context})
const action={build:'建造',network:'铺路',develop:'研发',sell:'出售',loan:'贷款',pass:'跳过',scout:'探查'}
const kind=(id,rule)=>click('[data-kind="'+id+'"]',rule,'点「'+action[id]+'」。')
const card=(i,name,rule)=>click('.bb-card[data-card="'+i+'"]',rule,'选「'+name+'」牌。')
const option=(value,rule,text)=>click('[data-option][data-value="'+value+'"]',rule,text,'.bb-prompt')
const confirm=(rule,text)=>({...click('[data-submit]',rule,text,'.bb-recap'),submit:true})
const tools={market:'煤铁价格',mat:'玩家板图标',logs:'日志图标',scores:'奖杯图标'}
const panel=(id,rule)=>click('.bb-top [data-panel="'+id+'"]',rule,'点顶部的'+tools[id]+'。')
const close=(rule,context)=>click('#brass-ledger [data-bp=close]',rule,'点右上角 × 关闭。',context)
// The regional buttons collapse on wide screens. Use the board's camera
// before pointing at a real slot or link, regardless of the available toolbar.
const southwest=text=>({...look(text,'.bb-map'),enter(doc){
  doc.querySelector('[data-bmb-zone="西南"]').onclick()
}})
const me='.bb-player.bb-me'
const remaining='.bb-active'
const matSummary='#brass-ledger .bp-summary'
const finishEra=era=>[
  kind('pass','这是'+era+'的最后一次行动。保留当前布局，看看结算会怎样。'),
  card(0,'酿酒厂','跳过也要弃牌。牌库已空，这是你手里的最后一张。'),
  confirm('所有玩家的手牌用尽后，系统自动计算线路和产业得分。','确认跳过，结束'+era+'。')
]

function farm(){
  const s=table()
  link(s,'cannock','north')
  link(s,'dudley','kidderminster',1)
  return s
}
function mines(){
  const s=table()
  s.era='rail'
  s.logs=['铁路时代 · 第 2 轮 · 1 号 → 2 号']
  s.players[0].stock.goods=level('goods',3)
  place(s,'dudley:0','coal',1,2,1)
  place(s,'tamworth:0','coal',1,2,2)
  link(s,'birmingham','dudley',1)
  link(s,'birmingham','walsall',1)
  link(s,'tamworth','walsall',1)
  return s
}
function market(){
  const s=table()
  link(s,'birmingham','dudley',1)
  link(s,'birmingham','oxford',1)
  s.market.coal=11
  return s
}
function develop(){
  const s=table()
  s.players[0].stock.cotton=1
  place(s,'derby:2','iron',1,1,2)
  return s
}
function loan(){
  const s=table()
  Object.assign(s.players[0],{money:2,pos:33})
  return s
}
function shop(){
  const s=table()
  place(s,'birmingham:1','goods')
  place(s,'north:0','beer',0,1,1)
  place(s,'burton:1','beer',1,1,1)
  link(s,'birmingham','oxford',1)
  s.merchants[3].beer=0
  return s
}
function pottery(){
  const s=table()
  place(s,'coventry:0','pottery',0,3)
  place(s,'birmingham:1','goods',0,3)
  place(s,'walsall:1','beer',1,2,1)
  link(s,'birmingham','walsall',1)
  link(s,'birmingham','coventry',1)
  link(s,'birmingham','oxford',1)
  return s
}
function rail(){
  const s=table()
  s.era='rail'
  s.logs=['铁路时代 · 第 2 轮 · 1 号 → 2 号']
  s.players[0].money=20
  place(s,'birmingham:0','cotton',0,2)
  place(s,'north:0','beer',0,2,1)
  return s
}
function cover(){
  const s=table()
  s.era='rail'
  s.logs=['铁路时代 · 第 2 轮 · 1 号 → 2 号']
  s.players[0].money=30
  place(s,'north:0','beer',0,2,1)
  s.players[0].stock.beer=level('beer',3)
  place(s,'dudley:0','coal',1,2,0,true)
  s.players[0].stock.coal=level('coal',3)
  s.market.coal=0
  return s
}
function debt(){
  const s=table()
  s.order=[1,0]
  s.remaining=1
  Object.assign(s.players[0],{money:1,pos:6,spent:5})
  s.players[1].spent=12
  place(s,'dudley:0','coal',0,2,3)
  link(s,'birmingham','dudley')
  return s
}
function last(era='canal',intro=false){
  const s=table()
  Object.assign(s,{era,intro,round:s.rounds,order:[1,0],remaining:1})
  s.logs=[(era==='rail'?'铁路':'运河')+'时代 · 最后一轮 · 2 号 → 1 号']
  const [me,them]=s.players
  me.hand=['beer']
  them.hand=[]
  const pool=deck(2)
  pool.splice(pool.indexOf('beer'),1)
  me.discard=pool.splice(0,19)
  them.discard=pool
  s.deck=[]
  if(intro){
    Object.assign(me,{money:18,pos:9,vp:15})
    place(s,'worcester:0','cotton',0,2,0,true)
  }else if(era==='rail'){
    // The other player's level II mill survived the canal era. Both mills
    // contribute to my railway, but each owner scores their own industry.
    Object.assign(me,{money:5,pos:27,vp:54})
    Object.assign(them,{money:28,pos:25,vp:60})
    place(s,'worcester:0','cotton',1,2,0,true)
    place(s,'worcester:1','cotton',0,2,0,true)
    link(s,'worcester','gloucester')
  }else{
    place(s,'worcester:0','cotton',1,2,0,true)
    place(s,'dudley:0','coal',0,1,1)
    link(s,'worcester','gloucester')
  }
  return s
}

export const chapters=[
chapter('建造第一座棉纺厂',opening,[
  {kind:'intro',title:'建厂、铺路，把棉布卖出去',
    text:'你是蓝色 1 号工业家。双方轮流出牌，在同一张地图上建厂、修路、卖货。商品卖出或资源用完时，把产业板块翻到背面，叫翻面。',
    win:'运河和铁路两个时代结束时，分别算线路和已翻面产业的分。加上商人奖励，总分最高者胜。同分依次比收入等级、现金，仍相同则平局。',
    goal:'前两章连玩两轮。从 £17 起步，卖出第一批棉布。点「查术语」可复习规则、试算收入。'},
  tour('时代、轮次和行动','.bb-top','先玩运河，再玩铁路。1 / 10 表示运河时代共 10 轮，现在第 1 轮。每人依次做完自己的行动，才算一轮。'),
  math(tour('现金、收入和分数有什么区别？','.bb-roster','现金是现在能花的钱，£ 表示英镑。收入等级决定每轮收付多少，胜利点决定输赢。玩家按行动先后排列。'),
    '开局现金 £17，收入等级 0，胜利点 0。','现在有 £17 可用。即使第一轮没有收入，也能用这笔钱建厂。胜利点简称 VP，花钱不扣分。点玩家名可查玩家板。'),
  tour('城镇、地块与线路','.bb-map','产业就是厂矿。城内的格子叫地块，图案表示能建的产业。城镇间的线标出路线，铺好后所有人都能沿路运货。'),
  tour('哪里买材料，哪里卖货？','.bb-rates','黑方块是煤，橙方块是铁。标价指从市场买下一块要花的钱。打开还能查商人订单，也就是各地买家收什么货。'),
  tour('玩家板、计分和日志','.bb-tools','玩家板是你的待建库存。左边格子图标看库存和造价，中间奖杯预估得分，右边日志回看行动和结账。'),
  tour('轮到你时能做几件事？',remaining,'运河第一轮每人只能做 1 次行动。以后每轮轮到你时连续做 2 次，可以重复，铁路第一轮也做 2 次。'),
  tour('出牌与补牌','.bb-hand','开局拿 8 张手牌，另从牌库暗弃 1 张。每次行动通常弃 1 张。只有建造要匹配牌面，自己行动全做完才补牌。'),
  tour('七种行动','.bb-kinds','建造、铺路和出售用来经营。研发移走低级库存，贷款补现金，探查换万能牌。跳过也要弃牌。'),
  tour('灰色按钮为什么不能点？','[data-bb="guide"]','灰色表示当前不能做。实战中打开「指引」能查缺少的材料、现金或线路，也能从这里进入练习。'),
  math(concept('先找买家，再决定在哪儿建厂','棉纺厂建好时还没卖出棉布。沿已修好的路把货卖给匹配的商人，板块才会翻面。看清三个不同的时点。'),
    '卖出时，厂主的收入标记前进。\n普通轮末，按标记所在的收入等级收钱。\n时代末，留在地图上的翻面产业才计分。'),
  panel('market','棉纺厂要找收棉布的订单。先看伍斯特附近的格洛斯特。'),
  look('格洛斯特有「棉纺厂」订单，正好有一桶酒，可以用来交货。空白订单不收货。','#brass-ledger .bp-row:nth-of-type(4)'),
  close('两地之间有一条可修的运河。现在还没铺好，第二轮修通后才能卖货。'),
  panel('mat','高亮的是每类下一块能建的产业。先查棉纺厂的建造费、出售条件和翻面奖励。'),
  math(look('Ⅰ 是一级。建厂先付 £12，卖货时才要 1 桶啤酒。翻面后收入标记前进 5 格。','#brass-ledger .bp-tile.bp-next'),
    '「5 分」给厂主。「1 路」给每条相邻线路的主人各 1 分。都要等时代末才结算。',
    '每类产业从剩下的最低等级开始。一级棉纺厂有 3 块，建掉一块后还有两块。也可以通过研发移走库存，直到露出下一级。'),
  math(close('现在的钱足够建厂和铺路。这轮只有一次行动，先把厂建好。'),'£17 − 建厂 £12 ＝ £5，够付下轮 £3 的运河费。'),
  card(0,'伍斯特','地点牌让你直接在牌上写的城市建造，不要求先有自己的路或厂。'),
  kind('build','地点定了，再看地块图案、当前时代和可用库存，确认你能付清造价和材料费。'),
  southwest('地图已放大到西南部。实战中可以点高亮地块，也可以从操作区选同名地块。'),
  click('[data-slot="worcester:0"]','两块地都能建棉纺厂。运河时代每人在同一城市最多有一家产业，其他人仍可进来。','点伍斯特左边的地块。'),
  math(confirm('一级棉纺厂建造不耗煤铁。提交前能改选，确认后才公开弃牌并扣款。','确认建造。'),'造价 £12 ＋ 材料费 £0 ＝ 支出 £12'),
  math(look('厂已建成，还没翻面。首轮你的行动做完，补 1 张回到 8 张。接下来对手会跳过。',me,rival),'现金 £17 − £12 ＝ £5。收入还在第 10 格，等级 0，轮末收 £0。'),
  panel('logs','首轮随机排序。以后本轮花钱少的玩家下轮先走，支出相同时保持原顺序。看看为什么对手连着行动了。'),
  math(close('对手第二轮先走，又连跳两次。现在轮到你铺路、卖货。','#brass-ledger .bp-record > div'),'首轮对手支出 £0 ＜ 你的 £12，所以对手先走。')
]),
chapter('铺路与首次出售',factory,[
  math(concept('让棉布运到买家手里','上轮伍斯特的棉纺厂还没翻面。这轮先修路，再用买家的酒完成销售。看看手上的钱和每轮收入怎样分别变化。'),
    '第 1 次行动修运河，花 £3。\n第 2 次行动出售，交 1 桶啤酒。'),
  kind('network','自己有厂的地点和自己线路的端点组成你的网络。新路至少一端要在网络里，伍斯特就可以。'),
  southwest('出发地是你的棉纺厂，终点是收棉布的格洛斯特。线路一旦建好，双方都能用。'),
  click('[data-edge="'+edge('worcester','gloucester')+'"] > g','高亮的加号标出可铺的空线路。这段运河直接连接买家。','点伍斯特到格洛斯特的加号。'),
  card(0,'伯明翰','铺路可以弃任意牌，牌上的地名不限制线路。暂时不用这张牌建厂，就把它用于铺路。'),
  math(confirm('一次行动只能修一段运河，不用煤和啤酒。还有第二次行动，先不补牌。','确认铺设运河。'),'现金 £5 − £3 ＝ £2'),
  look('运河修好后，两地就「连通」了。沿任何玩家已修好的线路能到达，就能运货，不要求直达。',me),
  kind('sell','这座厂需要 1 桶啤酒。唯一匹配的订单正好有酒，系统已选好。用掉这桶商人酒还能拿奖励。'),
  option('coal','格洛斯特奖励一次免费研发，能从玩家板移除一块当前最低级的产业，也能放弃。','选「煤矿」。'),
  card(0,'煤矿','出售要弃一张任意牌。奖励研发不另耗牌或铁，移除的是待建库存，地图上的矿不会被拆。'),
  math(confirm('棉布卖出，工厂就翻面。收入先按格移动，轮末再按所在等级领钱。','确认出售。'),'收入轨第 10 格 ＋ 5 格 ＝ 第 15 格。现金暂时仍是 £2。','这块厂卖完就不能再卖。若留到时代末，还会给你 5 分，给相邻运河贡献 1 个连接图标。'),
  math(panel('mat','厂已翻面，这一轮也结束了。打开玩家板看看，为什么前进 5 格却只收到 £3？'),'第 11、12 格都是 1 级，第 13、14 格都是 2 级，第 15 格才到 3 级。'),
  math(look('格号告诉你标记在哪儿，等级决定收付金额。你刚走到第 15 格，收入等级是 3。可打开详解试算。',matSummary),
    '现金 £2 ＋ 本轮收入 £3 ＝ £5。\n再走 1 格仍是 3 级，走到第 17 格才是 4 级。',
    '前进 5 格只在翻面时发生一次。只要等级没再变，以后每个普通轮末都能领 £3。整局最后一轮不收也不付收入。'),
  close('格洛斯特的研发奖励移走了唯一一块一级煤矿。下次建矿，就能直接拿二级。'),
  look('两次行动共弃 2 张牌，再从牌库补 2 张回到 8 张。牌库空后继续打完手牌，才结束这个时代。','.bb-hand')
]),
chapter('专用地、农场与网络',farm,[
  concept('一条运河，两种建厂方式','你的运河把坎诺克和北农场连在一起。先用地名找地方建煤矿，再用产业牌找地方酿酒。'),
  card(3,'坎诺克','想在指定城市建厂，可以直接用它的地点牌。坎诺克有两块地能采煤。'),
  kind('build','只有煤车图案的地块只能建煤矿。画着煤车和箱子的地块，还能建制造厂。'),
  look('专用地还空着，就要先用它。系统选中了坎诺克 2 号地，把能建两种产业的 1 号地留了下来。','.bb-recap'),
  math(confirm('一级矿产两块煤。这里没连到外部市场，煤会留在矿上，双方都能沿路来取。','确认花 £5 建矿。'),'现金 £17 − 造价 £5 ＝ £12','最后一块煤被取走或卖出时，矿才会翻面。谁拿走煤都一样，收入由矿主获得。'),
  card(3,'酿酒厂','矿建好了。接下来去北农场。农场没有地点牌，万能地点牌也去不了，要用酿酒厂牌或万能产业牌。'),
  kind('build','有你的产业或线路端点的地方，都在你的网络内。产业牌能去北农场，因为那条运河是你的。'),
  math(confirm('一级酒厂还需一块铁。地图上没人生产铁，系统会按顶部橙色方块旁的价格买入。','确认建造酿酒厂。'),'造价 £5 ＋ 铁 £2 ＝ £7','市场中每个价格有两个位置。两个 £1 的铁位都空着，最便宜的现货是 £2。买铁不需要通往市场的路。'),
  math(look('酒厂建好，产出一桶酒。下一幕换到空地图，看看还没有产业和线路时怎样起步。',me,table),'余款 £12 − £7 ＝ £5','有网络时，产业牌的建造范围取决于自己的产业和线路。对手的路可以帮忙运货，但不能扩展你的建造范围。'),
  kind('network','你还没有自己的网络。此时产业牌能从任意匹配空地起步，铺路也能选任意可修的空线路。'),
  option(edge('kidderminster','worcester'),'这条运河经过南农场，一次就能连通三个地方。','选连接基德明斯特、伍斯特和南农场的线路。'),
  card(0,'伍斯特','铺路只需弃一张牌，地名不必匹配。暂时不用这张去建厂，就用它铺路。'),
  math(confirm('这条路虽然连着三地，也只用一块线路板块。每个时代每人有 14 块。','确认修运河。'),'现金 £17 − 运河 £3 ＝ £14'),
  math(look('三地都已加入你的网络。到时代末，把这三处已翻面产业的连接图标加起来，就是这条路的分数。',me),'目前没有翻面产业，0 ＋ 0 ＋ 0 ＝ 0 分','线路归你，沿线的产业可以属于任何玩家。即使对手先在南农场建了酒厂，酒厂翻面后也能帮你的路得分。')
]),
chapter('煤铁运输与研发',mines,[
  concept('找煤要看路，找铁看全图','先看铁路时代。你打算在伯明翰建三级制造厂，需要两块煤。最近的矿只剩一块，怎样凑齐第二块？'),
  card(1,'伯明翰','伯明翰有制造厂地块，还能沿对手的铁路通往两座煤矿。运输可以借用任何玩家已修好的路。'),
  kind('build','取煤时，沿路经过的线路越少，矿就越近。先从还有煤的矿里选最近的，距离相同才可自选。'),
  math(option('birmingham:1','达德利只隔一段铁路，先取走它的最后一块煤。每取一块，都要重新检查最近的来源。','选伯明翰 2 号地。'),'需要 2 块 − 达德利 1 块 ＝ 还缺 1 块'),
  math(confirm('第二块煤从两段铁路外的塔姆沃思取。地图上的煤免费，即便矿和路都属于对手。','确认建造制造厂。'),'余款 £17 − 造价 £12 − 煤 £0 ＝ £5','从伯明翰经沃尔索尔到塔姆沃思。那座矿原有两块煤，取走一块后还剩一块，暂不翻面。'),
  math(look('厂已建成。达德利矿耗尽，马上翻面。加收入的是对手，因为矿是他的。接下来换到运河时代。','.bb-player[data-seat="1"]',market),'对手的收入轨 10 ＋ 7 ＝ 第 17 格（£4）','达德利是二级煤矿，翻面加 7 格。收入轨每格未必对应 £1，轮末按所在格的收入等级领钱。'),
  concept('修到市场，买煤也能卖煤','连不到有煤的矿时，要连到外部市场才能买煤。市场售罄后每块仍可花 £8 买。现在反过来，试试开矿卖煤。'),
  card(6,'达德利','达德利借对手的运河，经伯明翰通往外部市场牛津。这里开矿就有销路。'),
  kind('build','新矿建成时已经连到市场，才会自动卖煤。以后才接通，矿上剩下的煤不会补卖。'),
  math(option('dudley:0','一级矿产两块煤。煤市有足够空位，两块都能卖掉。','选达德利 1 号煤矿地。'),'市场容量 14 − 库存 11 ＝ 3 个空位'),
  math(confirm('先付足 £5 建造费。卖煤时从价格最高的空位开始填，卖得的钱立即到账。','确认建矿。'),'两块煤卖得 £2 ＋ £1 ＝ £3','三个空位分别值 £2、£1、£1。这次填了前两个，市场只剩一个 £1 空位。卖煤收入不会抵扣决定顺位的 £5 支出。'),
  math(look('煤已卖光，矿立即翻面。一级矿让收入轨前进 4 格，到第 14 格，轮收入 £2。下一幕换到没有路的地图。',me,develop),'现金 £17 − 建矿 £5 ＋ 卖煤 £3 ＝ £15'),
  concept('用铁研发，提前建更高级的厂','研发能从玩家板移除一至两块产业，每块用一块铁。地图上还有铁就先免费取，谁的铁厂都行，不需要线路。'),
  kind('develop','你的玩家板还剩两块一级棉纺厂。对手在德比有两块铁，够你一次移除这两块。'),
  option('cotton','研发和建造一样，从该产业剩下的最低等级开始。地图上已建成的厂不受影响。','选一级棉纺厂。'),
  option('cotton','第二块可以选同类，也可换另一类。带禁止研发标志的一级和三级陶瓷厂只能建造。','再选一次棉纺厂。'),
  math(card(0,'伍斯特','研发两块仍是一次行动，只弃一张牌。这里用地点牌也行。'),'2 块板块 × 每块用 1 铁 ＝ 2 铁'),
  math(confirm('先免费取完德比的铁。只有全图没铁时才向市场买，铁市售罄后每块 £6。','确认研发。'),'德比库存 2 − 取走 2 ＝ 0 块','德比的一级铁厂耗尽后立即翻面，厂主的收入轨从第 10 格前进 3 格，到第 13 格，轮收入变为 £2。'),
  panel('mat','对手的铁厂翻面了。你没有花钱，研发也不直接加收入或得分。看看下一座能建的棉纺厂。'),
  close('棉纺厂Ⅰ已用完，下一块是Ⅱ。记住煤铁的区别，新铁厂能立刻填补铁市空位，不用先修路。','#brass-ledger .bp-tile.bp-next')
]),
chapter('贷款与收入等级',loan,[
  concept('用今后的收入换眼前的现金','你只有 £2，连一段 £3 的运河都修不起。贷款能立刻拿到 £30，不用还本金，但以后每轮能领的钱会变少。'),
  math(kind('loan','贷款会让收入等级下降三级。降完不能低于 −£10，所以收入已是 −£8 时就不能再借。'),'本局轮收入 £11 − £3 ＝ £8'),
  card(0,'伍斯特','借钱也要用一次行动，弃一张任意手牌。借来的钱不会抵扣本轮支出。'),
  math(confirm('同一级收入可能占好几格。贷款降的是等级，标记停在新等级的最后一格。','确认贷款。'),'现金 £2 ＋ 贷款 £30 ＝ £32','原来收入 £11，对应第 31 至 33 格。降三级后是 £8，对应第 25 和 26 格，标记放在第 26 格。'),
  panel('mat','现金已经到账。打开玩家板，核对现在每轮能领多少钱，以及收入标记退了几格。'),
  math(close('现在每轮收入 £8，标记在第 26 格。下一次翻面只要加一格，就能升到 £9。',matSummary),'原第 33 格 − 现第 26 格 ＝ 后退 7 格')
]),
chapter('跳过与探查换牌',table,[
  concept('不想花钱，手牌又不合用','这轮你有两次行动。先试试跳过一次，再用探查把不合用的普通牌换成两张万能牌。'),
  kind('pass','跳过只放弃当前这一次行动。你的第二次行动还在，不会马上轮到对手。'),
  card(0,'伍斯特','跳过不花钱，但要弃一张牌。暂时不去伍斯特建厂，可以放弃这张地点牌。'),
  math(confirm('这轮你的行动还没全部完成，弃掉的牌暂时不会补回来。','确认跳过。'),'手牌 8 − 弃牌 1 ＝ 还剩 7 张'),
  kind('scout','探查需要三张普通牌，手里也不能已有万能牌。你还有七张普通牌，符合条件。'),
  card(0,'伯明翰','探查的三张弃牌中，第一张就是平时做行动要交的牌。'),
  card(1,'煤矿','还要多弃两张牌。手里不急着用的产业牌也可以拿来换。'),
  card(2,'坎诺克','再弃一张地点牌。三张牌可以混用，不要求图案相同。'),
  math(confirm('你会拿到万能地点和万能产业各一张。用过的万能牌要还回供应区，不进普通弃牌堆。','确认探查。'),'手牌 7 − 弃 3 ＋ 换回 2 ＝ 6 张','这是本轮你的最后一次行动。牌库充足，换完牌后会再补两张，回到八张手牌。'),
  look('两张金色牌已入手。万能地点能去任意城市，不能去农场。万能产业能在网络内建任意合规产业，包括农场酒厂。','.bb-wild')
]),
chapter('出售、啤酒和连续交易',shop,[
  concept('卖什么，卖给谁，去哪找酒','棉纺厂、制造厂和陶瓷厂都要连到收这种货的商人。看厂的板块，印了几桶酒就要交几桶。市场不卖酒。'),
  kind('sell','伯明翰的一级制造厂沿对手的路连到牛津。收制成品的 4 号和收任意商品的 5 号都能接单。'),
  option(3,'这批货需要一桶酒。4 号商人虽然没酒，只要你能从别处找到啤酒，他仍能收货。','选牛津 4 号商人。'),
  card(0,'伍斯特','自家啤酒不必连通，可以从北农场取。对手在伯顿也有酒，但酒厂与制造厂不通，不能取。'),
  math(confirm('用完北农场最后一桶酒，酒厂会和制造厂一起翻面。没用买家提供的酒，就没有商人奖励。','确认出售。'),'收入轨前进 5 格（制造厂）＋ 4 格（酒厂）＝ 9 格'),
  math(look('两座厂都已翻面。出售提升收入，现金要等轮末才发。下一幕试试一次行动连卖两家的货。',me,pottery),'收入轨 10 ＋ 9 ＝ 第 19 格（£5）'),
  kind('sell','考文垂的陶瓷厂和伯明翰的制造厂都连到牛津。一次出售能卖多家，逐家检查订单和啤酒。'),
  math(option('coventry:0','三级陶瓷厂要两桶酒。牛津 5 号商人有一桶，对手相连的沃尔索尔酒厂还有一桶。','先选考文垂的陶瓷厂。'),'买家 1 桶 ＋ 对手 1 桶 ＝ 2 桶','不同来源的啤酒可以混用。只能取本次买家的商人酒。用掉对手最后一桶酒，会让他的二级酒厂翻面，收入轨前进 5 格。'),
  card(0,'伍斯特','这次出售只在第一笔交易弃一张牌，后面继续卖货不用再弃。'),
  math(confirm('用掉买家提供的酒，就能拿当地奖励。牛津给你加 2 格收入，和陶瓷厂翻面一起计算。','确认卖出陶瓷。'),'收入轨 10 ＋ 陶瓷厂 5 ＋ 牛津 2 ＝ 第 17 格','牛津奖励的是收入格数，不是现金。走到第 17 格后每轮收入 £4。其他城市可能给现金、分数，或一次免费研发。'),
  option(3,'陶瓷已卖出。三级制造厂不需要酒，即使商人有酒也不能为了领奖多拿。','选牛津 4 号商人继续出售。'),
  math(confirm('第二笔仍属于刚才的出售行动。制造厂翻面能再加 4 格收入。','确认卖出制成品。'),'收入轨 17 ＋ 4 ＝ 第 21 格（£6）'),
  look('两家厂都卖完了，只用了一次行动，你还有一次机会。实战中也可以在第一笔交易后主动结束出售。',remaining)
]),
chapter('铁路与双线铺设',rail,[
  concept('一次行动怎么修两段铁路','修一段铁路花 £5。一次修两段，共花 £15，另用一桶酒。无论修几段，每铺下一段，都要立刻为它取一块煤。'),
  kind('network','你有 £20 和伯明翰的棉纺厂。地图上没有煤矿，第一段铁路必须能连到外部市场买煤。'),
  math(look('第一段不能借还没铺的第二段运煤。现在只有伯明翰到牛津能买到煤，系统已选好。','.bb-prompt'),'若只修一段，路费 £5 ＋ 煤 £1 ＝ £6'),
  option(edge('birmingham','coventry'),'第二段能借第一段通往牛津。买完第一块煤，£1 的库存用尽，下一块要 £2。','再选伯明翰到考文垂。'),
  card(0,'伍斯特','两段合起来只弃一张牌。铺双铁路不能用商人的酒，好在你的北农场还有一桶，无需连通。'),
  math(confirm('若用对手的酒，第二段铺好后必须和那家酒厂连通。这次用自家的酒，只需付路费和煤钱。','确认铺两段铁路。'),'总支出 £15 ＋ £1 ＋ £2 ＝ £18','两段的 £15 已经包含第一段的费用。两块煤分别按取用时的市场价付钱，消耗一桶自家啤酒不用付钱。'),
  math(look('两条铁路都已铺好。北农场最后一桶酒用完，二级酒厂也翻面了，你的收入轨从第 10 格走到第 15 格。',me),'现金 £20 − £18 ＝ £2，轮收入升至 £3')
]),
chapter('铁路建造与产业覆盖',cover,[
  concept('怎样在原址换一家更高级的厂？','在原地建造更高级的同类产业叫覆盖。旧厂连同剩余资源一起移走，不会因此翻面。新厂要按原价支付造价和材料。'),
  card(4,'酿酒厂','铁路时代同城可以有多家自有产业。但北农场只有一块地，已被你的二级酒厂占用。'),
  kind('build','覆盖自己的同类低级产业不用等它耗尽。旧酒厂还剩 1 桶，直接移除，不会给你翻面收入。'),
  math(confirm('三级酒厂要 1 块铁。全图没有铁，市场买价 £2。新酒厂在铁路时代产 2 桶，运河时代只产 1 桶。','确认覆盖。'),'支出 £9 ＋ £2 ＝ £11，余 £30 − £11 ＝ £19。'),
  look('新酒厂有 2 桶。铁路时代一级产业中只有陶瓷厂能建。四级酒厂和五级陶瓷厂只限铁路时代。',me),
  card(5,'达德利','覆盖对手只限煤矿和铁厂。达德利有对手已翻面的二级煤矿，你手上能建三级煤矿。'),
  kind('build','全图和市场都没有煤才可覆盖对手的矿。哪怕有 1 块煤运不到这里也不行。覆盖对手铁厂则要检查铁。'),
  math(confirm('三级煤矿要 1 块铁。上次买铁后市场仍有一块 £2 的铁。','确认建造三级煤矿。'),'支出 £8 ＋ £2 ＝ £10，余 £19 − £10 ＝ £9。','铁市有 10 个位置，每个价格占两格。第一次买前有 8 块，两个 £1 的位置都空着。两次都先买 £2 的铁，下一块才是 £3。'),
  math(look('旧矿被移除。对手保留已获得的收入和分数，但这块旧矿不能再给他计分。',me),'新矿产 4 煤。达德利没连到外部市场，自动售出 0 块，余 4 块，暂不翻面。')
]),
chapter('顺位与变卖补款',debt,[
  math(concept('负收入时，现金不够怎么办？','当收入等级是负数，每个普通轮末都要付钱。你在第 6 格，收入等级 −4。现在只有 £1，这次故意不贷款。'),
    '轮末余额 ＝ 现有现金 ＋ 收入等级。\n£1 ＋（−£4）＝ −£3，还差 £3。'),
  kind('pass','先按本轮支出排顺序，再收付收入。你花了 £5，对手花了 £12，跳过就能保住下轮先手。'),
  card(0,'伍斯特','跳过需要弃一张牌，既不花钱也不改变收入等级。'),
  math(confirm('这是这一轮最后一次行动。支出一样就维持原顺序。付给银行的负收入不计入行动支出。','确认跳过。'),'£5 ＜ £12，下轮你先行动。'),
  look('你取得先手，但账上还缺 £3。此时不能临时贷款或卖线路，只能变卖自己的产业。系统已选中唯一可卖的煤矿。','.bb-recap'),
  math(confirm('每块产业收回印刷造价的一半，舍去小数，不计算材料费。','确认变卖煤矿。'),'二级煤矿 £7 ÷ 2 ＝ £3.5，取整得 £3。\n补款后 −£3 ＋ £3 ＝ £0。'),
  math(look('煤矿连同余煤移除。够付就必须停止变卖，多余现金保留。若全部卖光还欠钱，每缺 £1 扣 1 分，最低扣到 0。',me),
    '本次缺口 £3 − 收回 £3 ＝ £0，所以不扣分。','例如卖光仍欠 £3，但只有 2 分，就只扣 2 分。变卖不会降低原先已经获得的收入等级。')
]),
chapter('两个时代与最终胜负',()=>last(),[
  math(concept('路是你的，厂是对手的，分别给谁得分？','现在是运河末轮。你的运河连着伍斯特和格洛斯特。对手在伍斯特有一座已翻面的二级棉纺厂。'),
    '时代结束后的总分 ＝ 已有分数 ＋ 线路分 ＋ 产业分。\n厂主拿产业分，线路主人按沿线连接图标得分。',
    '2、3、4 人局每时代分别有 10、9、8 轮。标准局运河末轮照常收付收入，铁路末轮不收不付。已有分数包含商人直接给的胜利点和以前结算的分数，不要重复相加。'),
  panel('scores','奖杯面板先显示预估，不会提前把分数记入总分。先看对手的产业，再看你的线路。'),
  click('#brass-ledger summary','矿还有煤，没翻面，得 0 分。','点 2 号的计分行。'),
  math(look('对手的二级棉纺厂写着「5 分 · 2 路」。5 分归对手，2 个连接图标则能给每一条相邻线路加分。','#brass-ledger .bp-detail'),'对手已有 0 ＋ 线路 0 ＋ 产业 5 ＝ 5 分。'),
  math(close('你的运河一端是伍斯特，另一端是外部市场格洛斯特。外部市场固定提供 2 个图标。'),
    '你的线路分 ＝ 伍斯特 2 ＋ 格洛斯特 2 ＝ 4 分。','线路逐条计。端点所有人的翻面产业都提供图标，未翻面产业没有图标。外部市场即使没有商人订单，也提供 2 个图标。'),
  ...finishEra('运河时代'),
  panel('scores','运河分已记入。再移除运河和地图上的一级产业，包括未耗尽的矿。对手的二级厂还在。'),
  math(look('下方是已结算的运河分，上方是铁路预估。保留的二级棉纺厂如果留到铁路结束，还能再得 5 分。','#brass-ledger .bp-body section:last-of-type'),
    '你的运河分 0 ＋ 4 ＋ 0 ＝ 4。\n对手的厂跨两个时代可得 5 ＋ 5 ＝ 10 分。'),
  close('商人补酒，普通牌重洗，每人再拿 8 张，不再暗弃。玩家板的一级库存不会自动清掉。'),
  math(look('换到铁路末轮的预设局面。你已有 54 分，对手有 60 分。伍斯特现在有两家已翻面的二级棉纺厂，一人一家。',null,()=>last('rail')),
    '你已把伍斯特和格洛斯特用铁路连起来。两座厂都给你的铁路加分。'),
  ...finishEra('铁路时代'),
  math(panel('scores','最后一轮不收付收入。你的铁路连着两家厂和一个外部市场，每处各贡献 2 分。两家厂的产业分各归厂主。'),
    '你 54 ＋ 线路 6 ＋ 产业 5 ＝ 65 分。\n对手 60 ＋ 线路 0 ＋ 产业 5 ＝ 65 分。',
    '伍斯特有两家翻面的二级棉纺厂，各贡献 2 个图标，格洛斯特是外部市场，贡献 2 个。线路分是 2 ＋ 2 ＋ 2 ＝ 6。对手没有线路，只拿自己的 5 分产业分。'),
  math(close('同分先比收入等级，再比现金，都相同才平局。标准局现金不换分，收入也不直接加分。','#brass-ledger .bp-result'),
    '你的第 27 格是 9 级，对手第 25 格是 8 级。9 ＞ 8，你获胜，现金 £5 和 £28 不必再比。'),
  look('最后换到只玩运河的短局。你已有 15 分、现金 £18，收入等级 −1，有一座已翻面的二级棉纺厂，没有线路。',null,()=>last('canal',true)),
  math(concept('运河短局另外算三项','这种玩法只玩一个时代。末轮不收付收入，先按常规算产业和线路，再加现金换分、收入等级和符合条件的产业分。'),
    '现金每满 £4 得 1 分，最多 15 分。\n收入等级照数加入，负数要扣。\n已翻面的二级及以上产业再计一次，线路不重算。'),
  ...finishEra('短局'),
  math(panel('scores','二级棉纺厂正常得 5 分，短局再得 5 分。现金 £18 只有 4 组完整的 £4，余 £2 不计。'),
    '现金换 4 分。额外分 ＝ 4 ＋（−1）＋ 5 ＝ 8 分。'),
  math(close('面板的「教学」列就是短局额外分。只在运河短局加这一列。','#brass-ledger .bp-result'),
    '已有 15 ＋ 线路 0 ＋ 产业 5 ＋ 额外 8 ＝ 28 分。','标准双时代局不会把现金和收入等级加进总分。只有总分相同时，才依次比较收入等级和现金。')
])
]
export function recommend(v){
  if(v?.result)return 10
  if(v?.phase==='liquidate')return 9
  if(v?.phase==='sell')return 6
  if(v?.era==='rail')return 7
  return v?.round>1?2:0
}
