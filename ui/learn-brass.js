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
    Object.assign(me,{money:5,pos:27,vp:65})
    Object.assign(them,{money:28,pos:25,vp:65})
  }else{
    place(s,'worcester:0','cotton',1,2,0,true)
    place(s,'dudley:0','coal',0,1,1)
    link(s,'worcester','gloucester')
  }
  return s
}

export const chapters=[
chapter('建造第一座棉纺厂',opening,[
  {kind:'intro',title:'建厂、铺路、卖棉布',
    text:'你是蓝色 1 号工业家。双方轮流出牌，共用地图建厂、铺路和卖货。',
    win:'运河和铁路时代结束时，线路和翻面产业得分。加上商人奖励，总分最高者胜。同分依次比收入等级、现金，仍相同则平局。',
    goal:'前两章连玩两轮。先在伍斯特建棉纺厂，再修运河卖出棉布，看看收入怎样变成现金。'},
  tour('时代和轮次','.bb-top','先修运河，后建铁路。1 / 10 表示运河时代第 1 轮。实战中，左上角菜单可查看房间号和规则。'),
  tour('行动顺序和现金','.bb-roster','玩家按行动先后排列。你有 £17，£ 表示英镑。点玩家名字可以查收入和工厂，手机上也能这样查看。'),
  tour('城镇和线路','.bb-map','城市里的格子是地块，图案表示能建的产业。城镇间的线是待修的路线。铺好后，双方都能用它运货。'),
  tour('资源市场和买家','.bb-rates','黑方块代表煤，橙方块代表铁。这里显示下一块的买价，打开后还能查哪座城的商人收什么货。'),
  tour('玩家板、计分和日志','.bb-tools','从左到右，格子图标查工厂和造价，奖杯预估得分，日志记录双方的行动和每轮结账。'),
  tour('谁在行动',remaining,'这里显示当前玩家和剩余行动。运河首轮每人只做一次，以后每轮连续做两次，可以重复。'),
  tour('你的手牌','.bb-hand','开局每人拿八张，另暗弃一张。地名牌指定城市，产业牌指定厂种。只有建造时，牌面才要匹配。'),
  tour('七种行动','.bb-kinds','建造、铺路和出售能把生意做起来。研发可升级，贷款补钱，探查换牌，也能跳过。行动通常要弃一张牌。'),
  tour('遇到灰色按钮怎么办','[data-bb="guide"]','灰色表示现在做不了。实战中可以打开「指引」查缺多少钱、缺哪种资源，或带着当前选择去练习。'),
  concept('先找买家，再决定在哪儿建厂','棉纺厂建好后还不能得分。把棉布卖给相连的商人，工厂才会翻面，提升收入，等到时代结束再计分。'),
  panel('market','要把棉布卖出去，先找一个收棉布、离伍斯特近的商人。'),
  look('格洛斯特的订单写着「棉纺厂」。那里还有一桶啤酒，卖货时能用。空白订单不能交易。','#brass-ledger .bp-row:nth-of-type(4)'),
  close('格洛斯特离伍斯特只有一段运河，正好适合作为第一条销路。'),
  panel('mat','先算手里的 £17 够不够建厂铺路。玩家板列出每类产业剩余的板块和费用。'),
  look('棉纺厂Ⅰ就是一级。建造要 £12，出售需一桶酒。翻面收入加 5 格，时代结束得 5 分。','#brass-ledger .bp-tile.bp-next'),
  close('同类产业从剩下的最低等级开始建。造价 £12，建完还有 £5，够修一段 £3 的运河。'),
  card(0,'伍斯特','地点牌让你直接去指定城市建厂，哪怕那里还没有你的路。'),
  kind('build','牌选好了。系统会找出这座城里既能建、又付得起的地块。'),
  southwest('地图已放大到西南部的伍斯特。实战中能直接点高亮地块，也可以从操作区选同名地块。'),
  click('[data-slot="worcester:0"]','伍斯特两块地都能建棉纺厂。运河时代你在每城最多拥有一家产业。','点伍斯特左边的地块。'),
  confirm('核对地名、厂种和支出。提交前可撤回选择，确认后就会公开弃牌并扣款。','确认建造，支付 £12。'),
  look('你的厂已落地，还剩 £5。首轮行动结束，手牌自动补回八张。接下来模拟对手跳过行动。',me,rival),
  panel('logs','首轮顺序随机，以后上轮花钱少的人先走，花费相同则顺序不变。查一下对手怎么先走了。'),
  close('对手首轮没花钱，第二轮先走，又连跳两次。现在轮到你修运河了。','#brass-ledger .bp-record > div')
]),
chapter('铺路与首次出售',factory,[
  concept('让棉布运到买家手里','伍斯特已经有你的棉纺厂，还剩 £5。第二轮有两次行动，正好能修一段运河，再把棉布卖到格洛斯特。'),
  kind('network','有自己的厂或路的地方，合起来叫你的网络。新路要从网络里的一端向外修。'),
  southwest('出发地是你的棉纺厂，终点是收棉布的商人，两地都在西南边。'),
  click('[data-edge="'+edge('worcester','gloucester')+'"] > g','高亮的加号是能铺的空线路。通往格洛斯特的这条可以直达买家。','点伍斯特到格洛斯特的加号。'),
  card(0,'伯明翰','铺路可以弃任意牌。我们暂时不打算去伯明翰建厂，先用它。'),
  confirm('每次只能铺一段运河，费用 £3。还有第二次行动，暂时不补牌。','确认铺设运河。'),
  look('路已修好，还剩 £2。工厂现在通往格洛斯特，可以把棉布卖给当地商人。',me),
  kind('sell','这座厂出售要一桶酒。唯一匹配的买家正好有酒，系统会自动选好。'),
  option('coal','用了这位商人的酒，就能免费研发，移除玩家板上的一块低级产业。也可放弃。','选「煤矿」。'),
  card(0,'煤矿','出售要弃一张牌。免费研发不另耗牌或铁，也不会拆掉地图上的矿。'),
  confirm('卖出能把厂翻面，让收入轨前进 5 格。每轮结束时，才按收入等级领钱。','确认出售。'),
  panel('mat','棉纺厂翻面了！这轮结束，现金从 £2 涨到 £5。看看为什么走了 5 格却只领 £3。'),
  look('同一个收入等级能包含好几格。你从第 10 格走到第 15 格，收入等级正好是 £3。',matSummary),
  close('免费研发也生效了。一级煤矿已从玩家板移除，下次建矿可以直接拿二级。'),
  look('完成了第一笔生意！两次行动都做完才补回八张牌。牌库用尽时，把剩下的手牌打完就结束这个时代。','.bb-hand')
]),
chapter('专用地、农场与网络',farm,[
  concept('城市能建什么，农场又怎么去','换个局面。你的运河已连接坎诺克与北农场。试着用地点牌建一座煤矿，再用产业牌建一家酿酒厂。'),
  card(3,'坎诺克','坎诺克能建煤矿。用地点牌就能在这座城里找合适的地。'),
  kind('build','地块上只有一种图案就是专用地。两种图案表示可以二选一。'),
  look('能用煤矿专用地时，必须优先用它。系统已选 2 号地，留下混合地块供其他产业使用。','.bb-recap'),
  confirm('一级矿花 £5，产两块煤。这里还没通往外部市场，煤会留在矿上供双方取用。','确认建造煤矿。'),
  card(3,'酿酒厂','煤矿已建好。北农场没有地点牌，连万能地点牌也不能去，要用产业牌。'),
  kind('build','产业牌只能在自己的网络内建造。对手的线能帮你运货，却不能扩展你的网络。'),
  confirm('北农场是唯一合规地。酿酒厂造价 £5，还需一块铁。地图上没有铁，自动从市场买。','确认建造酿酒厂。'),
  look('酒厂落地，产出一桶酒。没有任何产业和线路时，产业牌可在任意匹配空地起步。接下来从空地图铺路。',me,table),
  kind('network','没有自己的网络时，任意合法空线路都能作为起点。试试只用一段运河连接三地。'),
  option(edge('kidderminster','worcester'),'南农场在两座城市之间，修这段运河就能把三地都纳入网络。','选基德明斯特到伍斯特、南农场的线路。'),
  card(0,'伍斯特','铺路不要求同名牌。这里刚好有伍斯特牌，也可以把它弃掉。'),
  confirm('每个时代每人最多铺 14 块线路。这条连着三处，也只用一块、花 £3。','确认铺路。'),
  look('三地已相连！到时代末，三处已翻面产业的连接图标都会给这条运河加分。',me)
]),
chapter('煤铁运输与研发',mines,[
  concept('煤走线路，铁看全图','有些产业除了造价还要煤或铁。先在铁路时代建一座需要两块煤的制造厂，看看取谁的煤，谁会因此赚钱。'),
  card(1,'伯明翰','伯明翰有制造厂地块，还连着对手的两座矿。我们能从那里免费取煤。'),
  kind('build','取煤要沿已建线路，先取相连且最近的矿。矿主和路主是谁都没关系。'),
  option('birmingham:1','三级制造厂要两块煤。最近的达德利只剩一块，取完要重新找最近的矿。','选伯明翰 2 号地。'),
  confirm('第二块来自更远的塔姆沃思。同样近的矿可以自选。两块煤都免费，只付厂房造价。','确认支付 £12。'),
  look('你的厂建好了。对手的达德利矿耗尽，立即翻面，提升的是对手的收入。接下来换到运河时代看新矿怎么卖煤。',me,market),
  concept('什么时候能用市场的煤','连不到有煤的矿时，必须连通任意外部市场才能买煤。市场没库存也能买，每块 £8。反过来，建矿能填补市场空位。'),
  card(6,'达德利','达德利借对手的路连到外部市场牛津。煤市正缺三块，适合在这里开矿。'),
  kind('build','新建煤矿如果已经连通市场，就会立即卖煤。以后才连通，不能补卖。'),
  option('dudley:0','一级矿花 £5，产两块煤。市场有三个空位，能全卖掉。','选达德利 1 号煤矿地。'),
  confirm('新煤从价格最高的空位开始填。这里两块共卖 £3，抵掉大半建造费。','确认建矿。'),
  look('£17 减 £5 再加 £3，还剩 £15。煤已售完，矿翻面，收入加 4 格。下一幕试试没有线路也能取用的铁。',me,develop),
  concept('研发能提前解锁高级产业','研发可以从玩家板移除一至两块产业，每块用一铁。地图上还有铁时，必须先取用它，距离不限，也不看归属。'),
  kind('develop','一级棉纺厂还剩两块。对手在德比有两块铁，刚好够用。'),
  option('cotton','研发和建造一样，要从剩余的最低级开始。','选一级棉纺厂。'),
  option('cotton','同一行动能连续研发同类产业。一级和三级陶瓷厂标了禁止研发，必须建造。','再选一次棉纺厂。'),
  card(0,'伍斯特','两块一起研发只用一次行动，弃一张任意手牌就够了。'),
  confirm('这次从德比免费取两铁。全图没铁才从市场买，铁市空了仍可每块 £6 购买。','确认研发。'),
  panel('mat','铁被拿完，对手的铁厂翻面了。你的研发不直接得分或加收入，看看它解锁了什么。'),
  close('棉纺厂Ⅰ已用完，下次从Ⅱ开始。将来新建铁厂时，有铁市空位就会自动出售，不用连线路。','#brass-ledger .bp-tile.bp-next')
]),
chapter('贷款与收入等级',loan,[
  concept('用以后的收入换眼下的现金','你只剩 £2，连一段运河都铺不起。贷款能立刻拿 £30，不用还本金，代价是以后每轮少领钱。'),
  kind('loan','你现在的收入等级是 £11。贷款要降三级，降完不能低于 −£10。'),
  card(0,'伍斯特','贷款占用一次行动，需要弃一张任意牌。'),
  confirm('贷款后收入从 £11 降到 £8，标记移到新等级的最高格。借来的钱不抵扣本轮支出。','确认贷款。'),
  panel('mat','手上的现金变成 £32。核对收入标记到底退了几格。'),
  close('收入从第 33 格退到第 26 格。虽然退了 7 格，收入等级只降了三级。',matSummary)
]),
chapter('跳过与探查换牌',table,[
  concept('牌不合用时，也有选择','跳过能放弃一次行动，省下现金。探查能把不合用的牌换成万能牌。这轮有两次行动，各试一次。'),
  kind('pass','跳过只放弃这一次机会，第二次仍然可以行动。'),
  card(0,'伍斯特','不花钱也要弃牌。暂时不去伍斯特建厂，可以放弃这张。'),
  confirm('这次弃牌不会立刻补回。还有一次行动能用剩下的牌。','确认跳过。'),
  kind('scout','你还剩七张牌。手上至少三张而且没有万能牌时，能用三张换两张万能牌。'),
  card(0,'伯明翰','第一张用来支付这次行动。'),
  card(1,'煤矿','还要交出两张普通牌，先放弃不急着用的煤矿牌。'),
  card(2,'坎诺克','再放弃一张地点牌，就能同时换到万能地点和万能产业。'),
  confirm('三张普通牌已选好。以后用完万能牌要还回供应区，不能混进普通弃牌堆。','确认探查。'),
  look('两张金色牌到手！万能地点能指定任意城市，但不能去农场。万能产业能在自己网络内建任意合规产业，包括农场酒厂。','.bb-wild')
]),
chapter('出售、啤酒和连续交易',shop,[
  concept('卖货前，先找买家和啤酒','棉纺厂、制造厂和陶瓷厂要把产品卖给相连、且收这种货的商人。板块印了几桶酒，卖出就得交几桶。市场不卖酒。'),
  kind('sell','你的制造厂沿对手的线连到牛津。收制成品的商人和收任意商品的商人都可以买。'),
  option(3,'制造厂要一桶酒。试试没有酒的商人，他也能收货，前提是你能另找啤酒。','选牛津 4 号商人。'),
  card(0,'伍斯特','自家啤酒不必连通。系统会取你在北农场的酒。要用对手的酒，酒厂必须和出售的工厂相连。'),
  confirm('北农场只剩一桶。用完后酒厂也会翻面。没用商人的酒，就没有商人奖励。','确认出售。'),
  look('制造厂加 5 格，酒厂加 4 格，收入轨一共前进 9 格。下一幕试试在一次行动中连续卖两家的货。',me,pottery),
  kind('sell','两家工厂都连到牛津。同一次出售可以逐家卖货，每家都要单独满足交易条件。'),
  option('coventry:0','三级陶瓷厂需要两桶酒。牛津商人和相连的对手各有一桶，来源可以混用。','先选考文垂的陶瓷厂。'),
  card(0,'伍斯特','同一次出售只在第一笔交易时弃一张牌。'),
  confirm('用掉牛津商人的酒，收入额外加 2 格。其他城市也可能奖励现金、分数或免费研发。','确认卖出陶瓷。'),
  option(3,'陶瓷已卖出。三级制造厂不需要酒，也不能为了拿奖励多用酒。','选牛津 4 号商人继续出售。'),
  confirm('这是同一次出售中的第二笔交易，不用再弃牌。','确认卖出制成品。'),
  look('第二笔交易让收入再加 4 格。两家厂都卖完了，你还有第二次行动。实战中也可以提前结束出售。',remaining)
]),
chapter('铁路与双线铺设',rail,[
  concept('一张牌修两段铁路','铁路时代能一次修一段，付 £5，也能一次修两段，共付 £15 和一桶酒。每铺下一段还要立刻取一块煤。'),
  kind('network','现在有 £20，伯明翰有你的厂，附近却没有煤矿。要先连到外部市场才能买煤。'),
  look('第一段不能借还没修的第二段取煤。因此只有通往牛津的路合规，系统已自动选好。','.bb-prompt'),
  option(edge('birmingham','coventry'),'第一段通往牛津，第二段就能借它运煤。现在可以只修第一段，也能延伸到考文垂。','选伯明翰到考文垂。'),
  card(0,'伍斯特','这两段合起来只弃一张牌。啤酒用自家北农场的，双铁路不能用商人的酒。'),
  confirm('借对手的酒，须在铺完第二段时和该段连通。这里用自己的酒，另付煤钱 £1 和 £2。','确认支付 £18。'),
  look('两段铁路都修好了。£20 减 £15 路费和 £3 煤钱，余 £2。北农场的最后一桶酒用完，酒厂也翻面了。',me)
]),
chapter('铁路建造与产业覆盖',cover,[
  concept('同一块地能换成高级产业','在旧厂原址建更高级的同类产业，叫覆盖。旧厂连同剩余资源一起移除。先换掉自家酒厂，再试试覆盖对手的矿。'),
  card(4,'酿酒厂','铁路时代同城能建多家产业。北农场只有一个地块，已被你的二级酒厂占用。'),
  kind('build','覆盖自己的同类低级厂，不必等资源用完。旧厂还剩一桶酒，会随旧厂一起移除。'),
  confirm('三级酒厂造价 £9，还要买一块铁。铁路时代新酒厂产两桶酒，运河时代只产一桶。','确认覆盖旧酒厂。'),
  look('新酒厂已产出两桶。铁路时代一级产业只有陶瓷厂能建，四级酒厂和五级陶瓷厂则只有铁路时代能建。',me),
  card(5,'达德利','对手的产业只能覆盖煤矿或铁厂。达德利的二级煤矿已空，试试能否建三级矿。'),
  kind('build','全图和市场都没有煤，才能覆盖对手的矿。哪怕远处有一块也不行。铁厂同理。'),
  confirm('三级煤矿同样要付全部费用，包括 £8 造价和一块铁的买价。','确认建造三级煤矿。'),
  look('旧矿已被你的新矿取代。对手留住此前获得的收入和分数，但被移走的矿不再参与时代末计分。',me)
]),
chapter('顺位与变卖补款',debt,[
  concept('轮末付不起负收入怎么办','收入是负数时，每轮结账要向银行交钱。这轮你只有 £1，却要交 £4。为了看清缺钱的后果，这次先不贷款。'),
  kind('pass','你的本轮支出 £5，对手花了 £12。再不花钱，下轮你会先走。'),
  card(0,'伍斯特','跳过需要弃一张牌，不会增加这轮支出。'),
  confirm('这是本轮最后一次行动。结束后先按支出重排顺序，花费相同保留原顺序，再结算收入。','确认跳过。'),
  look('你取得先手，但账上还差 £3。结账时不能临时贷款，也不能卖线路，只能变卖自己的产业。','.bb-recap'),
  confirm('按建造费的一半向下取整。你的二级煤矿造价 £7，收回 £3 正好补足。','确认变卖煤矿。'),
  look('矿已移除，现金归零，欠款补足就停止变卖。若卖光仍不够，每缺 £1 扣 1 分，最低扣到零分。',me)
]),
chapter('两个时代与最终胜负',()=>last(),[
  concept('时代结束，谁的产业给谁的路加分','两、三、四人局的每个时代分别有 10、9、8 轮。现在是运河末轮，你有一条运河，对手在沿线有一家翻面的棉纺厂。'),
  panel('scores','工厂要翻面才有分。先预估一下，如果此刻结算，这座厂能给谁带来几分。'),
  click('#brass-ledger summary','对手的二级棉纺厂已经翻面，产业分归厂主。展开计分行能查到每一项。','点 2 号玩家的计分行。'),
  look('棉纺厂给对手 5 分。你的运河也受益，线路按两端已翻面产业的连接图标计分，不限谁的产业。','#brass-ledger .bp-detail'),
  close('伍斯特的厂有两个连接图标，另一端的外部市场也有两个，所以这条运河给你 4 分。'),
  ...finishEra('运河时代'),
  panel('scores','铁路时代开始了。运河和地图上的一级产业已移除，二级厂保留。核对结算和刚才的预估。'),
  look('运河已结算，你得 4 分，对手得 5 分。铁路预估中，对手的棉纺厂还能再次得分。','#brass-ledger .bp-body section:last-of-type'),
  close('商人补酒，普通牌重洗，每人拿八张，不再暗弃。玩家板上的一级产业不会因时代切换自动移除。'),
  look('接下来跳到铁路末轮。假设双方已有 65 分，你的收入等级更高，现金却更少。',null,()=>last('rail')),
  ...finishEra('铁路时代'),
  panel('scores','铁路末轮不结算收入，现金也不直接换分。双方同为 65 分，看看什么决定了胜负。'),
  close('你的收入 £9 高于对手的 £8，获胜！同分先比收入等级，再比现金，三项相同才为平局。','#brass-ledger .bp-result'),
  look('最后换成只玩运河的短局。你已有 15 分，余 £18，收入 −£1，有一座已翻面的二级棉纺厂。',null,()=>last('canal',true)),
  concept('短局有额外计分','短局末轮不收收入。每剩 £4 加 1 分，最多 15 分，再加收入等级。已翻面的二级及以上产业会再得一次分。'),
  ...finishEra('短局'),
  panel('scores','棉纺厂得两次 5 分，现金 £18 折算 4 分，负收入再扣 1 分。看看总数。'),
  close('原有 15 分，加 10 分产业和 4 分现金，扣 1 分收入，共 28 分。额外计分只适用于短局。','#brass-ledger .bp-result')
])
]
export function recommend(v){
  if(v?.result)return 10
  if(v?.phase==='liquidate')return 9
  if(v?.phase==='sell')return 6
  if(v?.era==='rail')return 7
  return v?.round>1?2:0
}
