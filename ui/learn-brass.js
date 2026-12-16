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
const look=(text,focus,advance)=>({text,focus,advance})
const click=(target,text)=>({target,text})
const kind=(id,text)=>click('[data-kind="'+id+'"]',text)
const card=(i,text='点亮一张手牌作为本次弃牌。')=>click('.bb-card[data-card="'+i+'"]',text)
const option=(value,text)=>click('[data-option][data-value="'+value+'"]',text)
const confirm=text=>({target:'[data-submit]',text,submit:true})
const panel=(id,text)=>click('.bb-top [data-panel="'+id+'"]',text)
const close=text=>click('#brass-ledger [data-bp=close]',text)
const zone=(name,text)=>click('[data-bmb-zone="'+name+'"]',text)
const build=(i,text)=>[card(i,text),kind('build','点「建造」，系统会筛出与这张牌匹配、付得起的地块。')]
const pass=()=>[kind('pass','点「跳过」。即使不花钱，也要交一张牌。'),card(0),confirm('确认跳过，把这次行动交给结算。')]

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
  look('你是蓝色 1 号。运河时代开局有 £17、8 张手牌，另暗弃一张。先在伍斯特建厂，再把棉布卖给南边的商人。','.bb-player.bb-me'),
  panel('market','目标是两时代累计得分最高。先看买家，点上方的煤铁价格，打开市场和商人订单。'),
  close('格洛斯特有收购棉布的商人，还提供啤酒和免费研发奖励。点右上角关闭。'),
  panel('mat','点玩家板查看下一块产业，建造必须从还剩的最低等级取。'),
  close('一级棉纺厂造价 £12，出售要一桶酒，翻面后加 5 格收入，时代末值 5 分。关闭玩家板。'),
  ...build(0,'点「伍斯特」地点牌。即使不在自己的网络里，地点牌也能直达。提交前可取消或回退。'),
  zone('西南','点「西南」放大伍斯特。实战也可直接选地图，或点操作栏里同名的选项。'),
  click('[data-slot="worcester:0"]','点伍斯特左侧高亮的棉纺地块。运河时代每位玩家在每城只能有一家自己的产业。'),
  confirm('核对费用。确认建造后会支付 £12，暂时不会得分。'),
  look('地图上已经有一座蓝色厂，现金还剩 £5。运河首轮只做一次行动，自动补回 8 张。对手少花钱，下轮先手。','.bb-player.bb-me',rival),
  panel('logs','对手首轮跳过，又在第二轮连跳两次。点日志查看弃牌和轮末顺位。'),
  close('首轮随机排顺序，之后上轮花钱少的先走，同额保留原顺序。关闭日志，准备铺路。')
]),
chapter('铺路与首次出售',factory,[
  kind('network','继续上一章。从本轮起每轮行动两次，可重复。先点「铺路」，从伍斯特修运河通往格洛斯特。'),
  zone('西南','点「西南」，找到通往外部市场的空线路。'),
  click('[data-edge="'+edge('worcester','gloucester')+'"] > g','点伍斯特和格洛斯特之间的加号。建路从自己的产业或线路端点出发。'),
  card(0,'铺路可弃任何牌。点第一张手牌，保留其他牌供后续使用。'),
  confirm('确认修一段运河，支付 £3。本轮还有第二次行动，所以暂不补牌。'),
  kind('sell','点「出售」。只有一家可售工厂和一个匹配的商人，系统会自动选好，并取用商人的酒。'),
  option('coal','用了交易商人的酒才有奖励。选煤矿领取免费研发，实战也可放弃。'),
  card(0,'再弃一张牌。这次免费研发不另外耗牌或铁。'),
  confirm('确认卖出。棉纺厂翻面，收入轨前进 5 格。接着轮末按新收入结账。'),
  panel('mat','点玩家板查看销售结果。手牌在两次行动都结束后才补回，牌库空了则继续打完手牌。'),
  close('收入轨在第 15 格，等级 £3。一级煤矿已移除，下次可以建二级。关闭玩家板结束本章。')
]),
chapter('专用地、农场与网络',farm,[
  ...build(3,'新局面。点坎诺克牌，准备建一座煤矿。'),
  look('系统已选坎诺克 2 号地。专用地空着时，必须优先于能建两种产业的混合地块。','.bb-recap'),
  confirm('确认建矿。矿里有两个煤，尚未连通外部市场，不会自动卖出。'),
  ...build(3,'点酿酒厂产业牌。你的线路连到北农场，那里没有地点牌，万能地点牌也不能用。'),
  confirm('只有北农场匹配。确认花 £5，另买一铁。用产业牌看自己的网络，运货才可借道别人的线路。'),
  look('没有产业和线路时可在任意匹配空地起步。两人局没有德比地点牌，也可用产业牌去建厂。下一幕试试空网络铺路。',null,table),
  kind('network','点铺路。地图上的南农场和其他两城共享一块线路。'),
  option(edge('kidderminster','worcester'),'选基德明斯特、伍斯特、南农场这条运河。每位玩家每时代最多铺 14 块。'),
  card(0),confirm('确认铺设。现在这三地都属于你的网络，线路计分也会看三地的连接图标。')
]),
chapter('煤铁运输与研发',mines,[
  ...build(1,'铁路例局。点伯明翰牌，准备建需两煤的三级制造厂。'),
  option('birmingham:1','选伯明翰 2 号制造厂地。最近的达德利只剩一煤，第二块须从更远的塔姆沃思取。'),
  confirm('确认并支付 £12。煤免费取，不论矿主是谁。同距可选，每取一块重新检查最近来源。'),
  look('对手的达德利矿耗尽，立即翻面加收入。连不到煤矿时须连外部市场才能买煤，煤市空时每块 £8。',null,market),
  ...build(6,'换到运河局面。点达德利牌。这里通过对手线路连到了牛津，煤市正有三个空位。'),
  option('dudley:0','点 1 号煤矿地，注意当前煤市还有三个空位。'),
  confirm('确认建煤矿。建成时立刻从最高价填空，卖两煤收 £3。以后才接通市场不会补卖。'),
  look('煤矿已翻面，收入加 4 格。下一幕在无线路时取铁研发。',null,develop),
  kind('develop','点研发。全图还有两铁，必须先用掉，不必有相连线路。'),
  option('cotton','选一级棉纺厂，移除玩家板上的一块。'),
  option('cotton','再选棉纺厂。一次最多两块，每块一铁。禁止研发的陶瓷厂必须建造才能移除。'),
  card(0),confirm('确认研发。两铁耗尽让对手的铁厂翻面。没有铁时才买市场铁，铁市空时每块 £6。'),
  panel('mat','点玩家板核对刚解锁的二级棉纺厂。'),
  close('研发不直接得分，也不提高收入。新建铁厂会直接填铁市，不必连外部市场。关闭玩家板。')
]),
chapter('贷款与收入等级',loan,[
  kind('loan','你只有 £2。点贷款，补充现金。注意玩家板上的收入格和收入等级并不相同。'),
  card(0,'贷款也要弃牌。选第一张。'),
  confirm('确认借 £30。收入下降三级到新等级的最高格，最低 −10。贷款不必偿还，也不抵扣支出。'),
  panel('mat','点玩家板核对现金和收入。'),
  close('现在现金 £32。收入从第 33 格的 £11 下降至第 26 格的 £8。关闭玩家板。')
]),
chapter('跳过与探查换牌',table,[
  kind('pass','你还有两次行动。点「跳过」，只放弃第一次。'),
  card(0),confirm('确认跳过，手里还剩七张，第二次行动仍能正常进行。'),
  kind('scout','点探查。手里没有万能牌时，可用三张牌换万能地点和万能产业各一张。'),
  card(0,'选第一张，支付行动的弃牌。'),card(1,'再点第二张。'),card(2,'点第三张。'),
  confirm('确认探查。万能牌用完归还供应区，不进普通弃牌堆。'),
  look('两张金色万能牌已入手。万能地点不能建农场，万能产业牌可在自己网络内建任意合规产业。','.bb-wild')
]),
chapter('出售、啤酒和连续交易',shop,[
  kind('sell','点出售。制造厂沿对手的线路连到牛津，普通制成品商人和全品类商人都匹配。'),
  option(3,'选择牛津 4 号商人。他没有酒，改用自己的北农场啤酒。自己的酒不必连通。'),
  card(0),confirm('确认出售。两座厂一起翻面，收入轨共加 9 格。用自己的酒不会拿到商人奖励。'),
  look('下一幕试试需要两桶酒的陶瓷厂。市场不卖酒，取对手的酒需要线路相连。',null,pottery),
  kind('sell','点出售。这次一次行动可以卖两座工厂。'),
  option('coventry:0','先选考文垂的三级陶瓷厂。消耗一桶牛津商人的酒和一桶对手的酒。'),
  card(0),confirm('确认卖陶瓷。牛津给你额外两格收入，商人酒还可能奖励现金、分数或免费研发。'),
  option(3,'不要结束出售。三级制造厂不需要酒，选牛津 4 号商人。不能为了拿奖励额外耗酒。'),
  confirm('确认继续卖出，无需再弃一张牌。制造厂收入加 4 格。'),
  look('两座产业已完成销售，你仍有第二次行动。实战中有多家厂可卖，也可以主动结束出售。','.bb-active')
]),
chapter('铁路与双线铺设',rail,[
  kind('network','点铺路。铁路单段 £5，双段共 £15 加一桶酒。每段铺下后都要立即支付一煤。'),
  look('唯一能取煤的第一段是伯明翰到牛津，系统已选好。第一段不能借尚未建成的第二段运煤。','.bb-prompt'),
  option(edge('birmingham','coventry'),'再选伯明翰到考文垂。消耗自己的北农场酒。双铁路不能用商人酒。'),
  card(0,'整次行动只打一张牌。用对手的酒须在第二段铺完后与该段连通。'),
  confirm('确认双铁路。线路 £15，加上市场两块煤 £1 和 £2，总支出 £18。'),
  look('两条线路已经铺好，余 £2。用完最后一桶酒，你的酿酒厂也翻面了。','.bb-player.bb-me')
]),
chapter('铁路建造与产业覆盖',cover,[
  ...build(4,'点酿酒厂牌。铁路时代一城可建多家，一级产业仅陶瓷厂可建。四级酿酒厂和五级陶瓷厂限铁路。'),
  confirm('确认用三级酒厂覆盖自己的二级厂。必须同类且更高级，旧酒作废。铁路时代酒厂产两桶。'),
  ...build(5,'点达德利牌。对手的二级煤矿已空，全图和市场也无煤，才允许覆盖。'),
  confirm('确认建三级煤矿。即使远方仍有一煤都会阻止这次覆盖。对手只有煤矿、铁厂可按此规则被覆盖。'),
  look('替换不收回对手已得的收入和分数。自己的厂也能被覆盖，覆盖后旧厂不再计分。')
]),
chapter('顺位与变卖补款',debt,[
  look('本轮你花 £5，对手花 £12。你收入 −£4，只有 £1。结束本轮看看会发生什么。','.bb-player.bb-me'),
  ...pass(),
  look('少花钱的人下轮先走。轮末收入使你短缺 £3，不能临时贷款，也不能卖线路。','.bb-recap'),
  confirm('确认变卖造价 £7 的煤矿，收回一半向下取整，刚好 £3。补足即停。'),
  look('现金归零。若产业卖完仍不足，每缺 £1 扣 1 分，最低扣至零分。','.bb-player.bb-me')
]),
chapter('两个时代与最终胜负',()=>last(),[
  panel('scores','两、三、四人局每时代分别有 10、9、8 轮。现在是运河末轮。点计分，预估本时代得分。'),
  click('#brass-ledger summary','点 2 号玩家的计分行。已翻面的二级棉纺厂给对手 5 分。'),
  close('你的运河也受益，棉纺厂两个连接图标加外部市场两个，共 4 分。未翻面产业不算。关闭计分。'),
  ...pass(),
  panel('scores','所有运河和地图上的一级产业已移除，二级厂和玩家板的一级产业保留。点计分查看刚才的结算。'),
  close('商人补酒，重洗普通牌，每人发八张，不再暗弃。保留的翻面产业仍能再次计分。关闭后进入铁路终局。'),
  look('下一幕在铁路末轮。双方已有 65 分，你的收入等级更高，但现金更少。',null,()=>last('rail')),
  ...pass(),
  panel('scores','铁路末轮不再领收入。点计分看谁胜出。'),
  close('同分先比收入等级，再比现金，三项都相同才并列。标准局不把现金换成分数。关闭计分。'),
  look('再试只玩运河的短局。你已有 15 分，余 £18，收入 −1，有已翻面的二级棉纺厂。',null,()=>last('canal',true)),
  ...pass(),
  panel('scores','点计分查看短局的额外计分。'),
  close('棉纺厂计 5 分，再计一次 5 分。每 £4 加一分，最多 15 分，再加收入等级，最终 15＋5＋5＋4−1＝28 分。关闭结算。')
])
]
export function recommend(v){
  if(v?.result)return 10
  if(v?.phase==='liquidate')return 9
  if(v?.phase==='sell')return 6
  if(v?.era==='rail')return 7
  return v?.round>1?2:0
}
