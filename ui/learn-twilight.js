// The lesson runner mounts the normal board in an isolated frame. Each
// submission goes through the same play / view functions as an online turn.
import {create,play,view,logs} from '../games/twilight.mjs'
import {cards} from '../games/ts-cards.mjs'

const red=[8,7,9,10,11,12,22,32],blue=[18,25,4,20,19,23,5,21]
function deal({civilWar=false,turn=1,hands=[red,blue]}={}){
  const s=create({civilWar})
  s.turn=turn
  s.hands=hands.map(hand=>[...hand])
  const era=turn<4?1:turn<8?2:3
  s.deck=Object.values(cards).filter(c=>c.era<=era&&c.id!==6&&!s.hands.some(h=>h.includes(c.id))).map(c=>c.id)
  return s
}
function command(s,seat,value,count=1){
  return play(s,seat,{serial:s.serial,value,count})
}
function deployed(config){
  let s=deal(config)
  for(const [p,name,n] of [[0,'poland',3],[0,'finland',3],[1,'westgermany',4],[1,'italy',2],[1,'greece',1]]){
    s=command(s,p,name,n)
  }
  return s
}
// Later chapters reconstruct a particular teaching position. Establish the
// chosen influences before the round starts so legal reach is computed anew.
function round({head=[12,27],hands=[[7],[25]],inf={},flags={},...config}={}){
  let s=deployed({...config,hands:hands.map((hand,i)=>[head[i],...hand])})
  Object.assign(s.inf,structuredClone(inf))
  Object.assign(s.flags,flags)
  for(const k of ['vp','defcon','space','mil'])if(k in config)s[k]=structuredClone(config[k])
  return command(command(s,0,head[0]),1,head[1])
}
function position(board,seat=0,dice=[]){
  return {board,seat,dice,read:board.receiptNumber||0}
}
function submit(state,action){
  const {board,seat}=state,dice=state.dice.slice()
  const next=play(board,seat,action,()=>dice.shift())
  return {...state,board:next,dice,read:board.receiptNumber||0}
}
const changeSide=seat=>state=>({...state,seat,read:state.board.receiptNumber||0})
const reply=(value,count)=>state=>({...state,board:command(state.board,1-state.seat,value,count),read:state.board.receiptNumber||0})
function chapter(id,title,start,steps){
  return {title,start,steps,play:submit,room({board,seat,read}){
    return {id:'lesson-ts-'+id,createdAt:1,seat,players:['红方','蓝方'],game:'twilight',
      tutorial:true,tutorialRead:read,status:board.result?'finished':'playing',result:board.result,
      logs:logs(board,seat),view:view(board,seat)}
  }}
}

const inspect=(text,focus,advance)=>({text,focus,advance})
const tap=(target,text)=>({target,text})
const ack=text=>tap('dialog[open] [data-ack]',text)
const dismiss=text=>tap('dialog[open] [data-dismiss]',text)
const card=(id,text)=>tap('.ts-fan [data-card="'+id+'"]',text)
function send(value,text,operation,count=1){
  const target=(doc,room)=>{
    const i=room.view.options.findIndex(o=>o.value===value)
    const key=operation?'[data-operation="'+operation+'"]':''
    return doc.querySelector('dialog[open] [data-commit="'+i+'"]'+key+', .ts-commands [data-select="'+i+'"]'+key)
  }
  return {text,target,submit:true,command:{value,count,...(operation?{operation}:{})}}
}
function country(id,count,text,confirm){
  const target='[data-place="'+id+'"]'
  // Keyboard focus uses the table's own camera to center small targets.
  return [
    {...tap(target,text),enter(doc){doc.querySelector(target).focus({preventScroll:true})}},
    ...Array.from({length:count-1},(_,i)=>tap('dialog[open] [data-more]',
      '按 ▲ 把本次增加量调至 '+(i+2)+' 点。'+(i===0?'右边是放置后的总影响力。':'本次共需增加 '+count+' 点。'))),
    send(id,confirm,undefined,count)
  ]
}
const atStart=()=>position(deployed())
const afterHeadlines=()=>position(command(command(deployed(),0,8),1,18))
function frenchFront(){
  const s=round({inf:{france:[3,0]},hands:[[10],[25,19]]})
  return position(command(command(s,0,'ops:10'),0,'stop'),1)
}
function finalAction(final){
  const s=round({turn:final?10:4,defcon:final?3:4,mil:[1,3],vp:final?0:18,
    hands:[[10],[final?38:4,19]],inf:{thailand:[2,0],philippines:[0,2]}})
  if(final)s.queue.find(job=>job.type==='round').ar=7
  return position(command(command(s,0,'ops:10'),0,'stop'),1)
}

export const chapters=[
chapter(1,'在欧洲部署',()=>position(deal()),[
  tap('[data-area="east"]','你执红色苏联，先在东欧分配 6 点。点击顶部「东欧」，地图会自动放大并标出这一地区。'),
  ...country('poland',3,'点波兰。红底的 3 表示它是稳定度为 3 的战场国。领先对手至少 3 点即可控制。','确认放置 3 点。苏联以 3 比 0 控制波兰，实心色块表示控制方。'),
  ...country('finland',3,'芬兰同时属于东欧和西欧，开局已有 1 点苏联影响力。点芬兰，把余下 3 点放在这里。','确认从 1 增至 4。部署完成，现在由美国在西欧分配 7 点。'),
  inspect('接下来从美国的视角完成另一半部署。真实对局中，两方只能操作各自的席位。','.ts-turn-info',changeSide(1)),
  tap('[data-area="west"]','切换到蓝色美国。点「西欧」查看可部署的国家，芬兰和奥地利也在其中。'),
  ...country('westgermany',4,'点西德。它与东德相邻，且是欧洲战场国。先集中 4 点建立控制。','确认把西德增至 4 点，刚好取得控制。'),
  ...country('italy',2,'再点意大利。稳定度低的战场国较容易控制，也容易受到政变影响。','放入 2 点，拿下第二个战场国。'),
  ...country('greece',1,'最后点希腊。它是普通国家，在争取地区支配时很重要。','分配最后 1 点。希腊稳定度为 2，已有影响力但尚未被控制。'),
  inspect('双方部署完成，进入头条阶段。下一章继续这盘棋，换回苏联视角。','.tst-turn')
]),
chapter(2,'秘密选择头条',atStart,[
  card(8,'你执苏联。双方各有 8 张手牌，苏联还持有中国牌。点《菲德尔》，准备在古巴建立据点。'),
  send(8,'点「作为头条公开」。只有双方选完才会揭晓，头条只执行事件。中国牌和《联合国干预》不能作头条。'),
  inspect('对方还没选，你可收回重选。继续后，美国将提交《俘获纳粹科学家》。','[data-retract]',reply(18)),
  ack('两张头条按印刷行动值从高到低结算，同值美国优先。苏联控制古巴，美国进入太空第 1 格并获得 2 VP。确认结算。'),
  inspect('行动轮由苏联先开始，每方各行动 6 次。第 4 回合起通常为 7 次，补至 9 张手牌。','.tst-turn')
]),
chapter(3,'用行动点建立据点',afterHeadlines,[
  card(7,'苏联的第一个行动轮。点《社会主义政府》，这次只使用牌上的 3 个行动点。'),
  send('ops:7','在手牌上选「放置影响力」。本次行动不能同时政变或调整阵营。','influence'),
  ...country('haiti',1,'古巴已有苏联影响力。点与它相邻的海地，花 1 点进入。','先放 1 点。可达范围以行动轮开始时为准，这一轮还不能借海地继续进入多米尼加。'),
  ...country('haiti',2,'再次点海地。刚放置的点数没有扩大选择范围，但可以继续在同一国家增加影响力。','确认放完剩余 2 点。目标若由对方控制，每点要花 2 个行动点。'),
  ack('核对海地的三次增加。这次没有触发己方事件，牌会进入弃牌堆。'),
  inspect('切换到另一个局面。苏联以 3 比 0 控制法国，美国已在西德建立影响力。',null,frenchFront),
  card(25,'现在你执美国。点《遏制政策》，尝试用 3 点打破苏联对法国的控制。'),
  send('ops:25','点「放置影响力」，使用牌面行动点，不执行事件。','influence'),
  ...country('france',2,'点法国。第 1 点要花 2 点，打破控制后，第 2 点只花 1 点。','核对按钮上的费用。总共花 3 个行动点，可放 2 点影响力。'),
  ack('法国变为苏 3、美 2，双方都未控制。绿色栏单列你这次的变化。')
]),
chapter(4,'事件与对手响应',()=>position(round({hands:[[9,22,7],[25,19]]})),[
  card(9,'回到苏联视角。罗马尼亚已有 3 点苏联影响力。点《越南起义》，先练习带星事件。'),
  send('event:9','点「执行事件」。苏联在越南增加 2 点。本回合内，行动点全用于东南亚时还能额外获得 1 点。'),
  ack('星号表示事件发生后移出这张牌。持续效果依牌文保留，仍可在牌局中查看。'),
  inspect('现在轮到美国。继续后，对手将打出《遏制政策》。','.ts-turn-info',reply('event:25')),
  ack('美国本回合打出的行动牌加 1 点，最高 4 点。确认后继续第二个苏联行动轮。'),
  card(22,'点美国牌《独立的共产党》。你要花它的 2 点巩固罗马尼亚，但美国事件也会触发。'),
  send('before:22','点「先结算对方事件」。让美国先补齐影响力，再把自己的点数放上去。'),
  inspect('现在等美国选择。继续后，模拟对手将选择罗马尼亚。','.ts-turn-info',reply('romania')),
  ack('美国选择了罗马尼亚，影响力从 0 增至 3，与苏联持平。点「知道了，继续行动」。'),
  send('influence','在底部选择「放置影响力」。换成行动点先行，美国随后就能直接追平。'),
  ...country('romania',2,'点罗马尼亚，投入本牌的 2 点。','确认把苏联从 3 增至 5。美国仍有 3 点，领先 2 点还不足以控制稳定度为 3 的罗马尼亚。'),
  ack('这次只列出剩余行动的结果。通过「记录」里的结算回放，可以重看完整的两段结算。')
]),
chapter(5,'政变与核危机',()=>position(round({hands:[[7],[20]]}),0,[4,1]),[
  card(7,'初始核危机等级为 5。点《社会主义政府》，用它的 3 个行动点在中东发动政变。'),
  send('ops:7','点「政变」。一次政变使用这张牌的全部行动点，目标国必须有对方影响力。','coup'),
  ...country('iran',1,'点伊朗。战场国政变通常会使 DEFCON 降一级，无论成败。','查看成功率后掷骰。教学固定掷出 4，加 3 点行动力，减去两倍稳定度 4，得到 3。'),
  ack('先移除美国的 1 点，余下 2 点转成苏联影响力。苏联军事行动加 3，DEFCON 降至 4。'),
  inspect('现在欧洲禁止政变和调整。换到美国视角，尝试夺回伊朗。','.ts-def',changeSide(1)),
  card(20,'点中立牌《奥运会》。红蓝各半表示双方都能主动触发事件。这里将它用于行动。'),
  send('ops:20','选择「政变」，本次使用 2 个行动点。','coup'),
  ...country('iran',1,'点伊朗。核危机等级为 4，中东仍可进行政变。','再次掷骰。这次固定掷出 1，结果是 1＋2－4，未能移除影响力。'),
  ack('尽管失败，美国仍获得 2 点军事行动，DEFCON 降至 3，亚洲也进入禁区。降至 2 时中东也禁止政变和调整。'),
  inspect('下一幕是危机演练。DEFCON 已降至 2。让它降到 1 的行动轮所属方会输掉游戏。',null,()=>position(round({head:[8,18],defcon:2,hands:[[10],[20]]}),0,[2])),
  card(10,'你执苏联。点《柏林封锁》，在教学局里亲自试一次危险行动。'),
  send('ops:10','选「政变」。即使目标地区未被禁，战场国政变也可能引发核战。','coup'),
  ...country('panama',1,'点巴拿马。它属于中美洲，是有美国影响力的战场国。','看清落败警告再掷骰。这里是隔离演练，不会影响实战。'),
  ack('DEFCON 降至 1，苏联当场落败。即使是对方事件引发核战，仍由当前行动轮所属方承担后果。')
]),
chapter(6,'调整阵营',()=>position(round({hands:[[11],[20]],inf:{mexico:[1,2],guatemala:[0,1]}}),0,[6,2,1,5]),[
  card(11,'苏联在墨西哥有 1 点，美国有 2 点，还控制危地马拉。点《朝鲜战争》，改用它的 2 个行动点。'),
  send('ops:11','选择「调整阵营」。每次花 1 点，双方都掷骰，低者移除差额。','realign'),
  ...country('mexico',1,'点墨西哥。美国有本土相邻、控制危地马拉、当地影响力较高三项加成。','确认调整。教学骰为苏联 6、美国 2。美国加 3 后为 5，比苏联少 1。'),
  ...country('mexico',1,'美国失去 1 点。现在双方都是 1 点，美国只剩两项加成。再点一次墨西哥。','第二次掷出苏联 1、美国 5。差额超过当地苏联影响力，只移除现有的 1 点。'),
  ack('两次调整都只移除影响力，不会给胜方增加影响力，也不增加军事行动或降低 DEFCON。')
]),
chapter(7,'太空竞赛',()=>position(round({hands:[[22,20,11],[25,19]],space:[1,0]}),0,[4,2]),[
  tap('[data-fold="race"]','苏联已在太空第 1 格，美国仍在起点。点击顶部「太空」，展开轨道。'),
  inspect('第 2 格需至少 2 行动点，掷出 1 至 4 成功。先到且对手尚未到达时，本回合可尝试两次。','.tst-space li:nth-child(2)'),
  tap('[data-fold="race"]','第 4、6、8 格的领先奖励分别是后选头条、弃掉非计分留牌、额外行动轮。收起轨道。'),
  card(22,'点美国事件《独立的共产党》，用太空竞赛避免美国补齐影响力。'),
  send('space:22','选择「太空竞赛」。教学掷出 4，正好成功。即使失败也会消耗本次尝试。'),
  ack('苏联进入第 2 格，拿到第二次发射机会。太空使用的牌进弃牌堆，不执行事件。'),
  inspect('第二次尝试需要等到下一个自己的行动轮。继续后，美国会执行《遏制政策》。','.ts-turn-info',reply('event:25')),
  ack('本回合尚未结束，苏联又可以出牌了。'),
  card(20,'点《奥运会》。这张 2 点牌达到进入第 3 格的最低要求。'),
  send('space:20','第二次选「太空竞赛」。第 3 格需要掷出 1 至 3，教学掷出 2。'),
  ack('苏联率先抵达第 3 格，得到 2 VP。美国到达第 2 格后，苏联将失去每回合第二次尝试的特权。')
]),
chapter(8,'预览与结算区域',()=>position(round({turn:4,head:[8,27],hands:[[10,37],[25,19]],inf:{mexico:[2,0],panama:[0,2]}})),[
  tap('[data-area="ca"]','第 4 回合加入中期牌。点顶部「中美洲」。苏联控制古巴和墨西哥，美国控制巴拿马。'),
  tap('[data-scores]','点「计分」，查看中美洲当前双方的控国、战场、邻接和净胜分。'),
  inspect('苏联虽有两个战场国，但缺普通国家，因此只得存在基础分。古巴和墨西哥还各有与美国本土邻接的加分。','.tst-selected'),
  dismiss('关闭试算面板，先争取支配，再打出计分牌。'),
  card(10,'点《柏林封锁》。只需用它的 1 点，在墨西哥旁边建立一个普通国家据点。'),
  send('ops:10','选「放置影响力」。支配要求控制更多国家、更多战场国，且至少控制一个普通国家。','influence'),
  ...country('guatemala',1,'点稳定度为 1 的危地马拉。','放入 1 点，控制这个普通国家后，苏联就达成了中美洲支配。'),
  ack('净胜利点还没有移动。仅仅达到支配并不会自动结算地区。'),
  inspect('继续后美国将执行《遏制政策》，不改变本地区控制权。',null,reply('event:25')),
  ack('现在该由苏联打出计分牌了。'),
  card(37,'点《中美洲计分》，在牌面核对当前局面的得分预览。'),
  send('score:37','点击「立即计分」。计分牌不可留到回合结束，且不能用于普通行动。'),
  ack('苏联得 3 分支配、2 分战场、2 分邻接，共 7 分。美国得 2 分。苏联净得 5 VP。')
]),
chapter(9,'中国内战与中国牌',()=>position(round({civilWar:true,hands:[[7,11],[25,19]]})),[
  card(7,'切换到默认的中国内战变体。标准局苏联开局持有中国牌，这里需要先取得它。点《社会主义政府》。'),
  send('ops:7','选择「放置影响力」。只有苏联能在中国内战格投入点数。','influence'),
  ...country('china',3,'点地图上的「中国内战」。这个特殊区域不参与亚洲计分。','一次投入 3 点，中国牌正面朝上归苏联。'),
  ack('内战结束。中国牌不占手牌上限，也不能作为头条牌。'),
  inspect('美国将执行《遏制政策》。下一个苏联行动轮就可以使用中国牌。',null,reply('event:25')),
  ack('确认对方事件后，在手牌中找到中国牌。'),
  card(6,'点《中国牌》。它有 4 个行动点，全部用于亚洲可额外获得 1 点。'),
  send('ops:6','选「放置影响力」。先把印刷的 4 点都用在亚洲。','influence'),
  ...country('afghanistan',4,'点击与苏联本土相邻的阿富汗。','放入 4 点。接下来剩余的奖励点只能用于亚洲目标。'),
  ...country('northkorea',1,'点朝鲜，使用亚洲奖励。','把苏联影响力从 3 增至 4，完成第 5 点。'),
  ack('中国牌背面朝上交给美国，下一回合翻开后才能使用。终局持有者另得 1 VP。')
]),
chapter(10,'胜负与终局计分',()=>finalAction(false),[
  card(4,'美国已领先 18 VP，DEFCON 为 4。点《低头与掩护》，尝试在常规行动中提前取胜。'),
  send('event:4','选择「执行事件」。DEFCON 从 4 降到 3，美国得到 5 减 3 等于 2 VP。'),
  ack('美国达到 20 VP，立即获胜。另一种立即获胜的方式是在欧洲计分时控制全部战场国且控国总数更多。'),
  inspect('换到第 10 回合最后一手。继续后，你将执美国完成一次真正的终局结算。',null,()=>finalAction(true)),
  card(38,'手中还有《东南亚计分》。最后一轮必须打出它，避免因保留计分牌落败。'),
  send('score:38','点「立即计分」。苏联控制泰国得 2 分，美国控制菲律宾得 1 分，台湾不属于东南亚。'),
  ack('再看回合末。DEFCON 为 3，苏联军事行动少 2 点，美国因此净得 2 VP。随后结算六大区，最后给中国牌持有者加 1 分。'),
  inspect('终局计分途中达到 20 VP 也要算完六区，欧洲控制除外。六区后双方打平，中国牌让苏联以 1 VP 险胜。','.ts-turn-info')
])
]

export function recommend(v,seat){
  if(!v||v.phase==='setup')return 0
  if(v.phase==='finished'||v.phase==='final'||v.phase==='end')return 9
  if(v.selectingHeadline||v.phase==='headline')return 1
  if(v.current===6||v.civilWar&&v.china==null&&seat===0&&v.mode==='influence')return 8
  if(v.mode==='coup'||v.defcon===2)return 4
  if(v.mode==='realign')return 5
  if(v.mode==='influence')return 2
  if(v.spaceAttempts?.[seat])return 6
  if(v.hand?.some(id=>cards[id].scoring))return 7
  return 3
}
