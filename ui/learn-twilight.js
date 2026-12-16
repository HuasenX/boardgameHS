// The lesson runner mounts the normal board in an isolated frame. Each
// submission goes through the same play / view functions as an online turn.
import {create,play,view,logs} from '../games/twilight.mjs'
import {cards} from '../games/ts-cards.mjs'
import {countries} from '../games/ts-map.mjs'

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

// A short worked line stays visible beside the relevant control. Longer
// derivations open in the reference without advancing or replaying the turn.
const math=(step,formula,details)=>({...step,formula,details})
const tour=(title,focus,text)=>({kind:'tour',title,focus,text})
const concept=(title,text)=>({kind:'concept',title,text})
const inspect=(text,focus,advance)=>({text,focus,advance})
const tap=(target,rule,text,context)=>({target,rule,text,context})
const ack=(rule,text='点下方确认。')=>tap('dialog[open] [data-ack]',rule,text,
  doc=>Array.from(doc.querySelectorAll('dialog[open] .ts-report-lines')).at(-1))
const card=(id,rule)=>tap('.ts-fan [data-card="'+id+'"]',rule,'点手牌《'+cards[id].name+'》。')
const visible=selector=>doc=>Array.from(doc.querySelectorAll(selector)).find(el=>el.getClientRects().length)
const center=selector=>doc=>doc.querySelector(selector).focus({preventScroll:true})
function send(value,rule,text,operation,count=1,context){
  const target=(doc,room)=>{
    const i=room.view.options.findIndex(o=>o.value===value)
    const key=operation?'[data-operation="'+operation+'"]':''
    return doc.querySelector('dialog[open] [data-commit="'+i+'"]'+key+', .ts-commands [data-select="'+i+'"]'+key)
  }
  return {...tap(target,rule,text,context),submit:true,command:{value,count,...(operation?{operation}:{})}}
}
const ops=(id,rule,method='influence')=>send('ops:'+id,rule,
  '选「'+({influence:'放置影响力',coup:'政变',realign:'调整阵营'})[method]+'」。',method)
function country(id,rule){
  const target='[data-place="'+id+'"]'
  const name=id==='china'?'中国内战':countries[id].name
  // Use the real map camera, including when replaying a lesson on a phone.
  return {...tap(target,rule,'点地图上的「'+name+'」。'),enter:center(target)}
}
function place(id,count,rule,cost,start=0){
  const output='dialog[open] .ts-amount output'
  return [
    country(id,rule),
    ...Array.from({length:count-1},(_,i)=>tap('dialog[open] [data-more]',
      i===0?'箭头左边是原有点数，右边是放置后的总数。':'现在预览增加 '+(i+1)+' 点，还差 '+(count-i-1)+' 点。',
      '按 ▲，把右侧数字调到 '+(start+i+2)+'。',output)),
    send(id,cost,'点底部按钮，放置 '+count+' 点。',undefined,count,count>1?output:undefined)
  ]
}
function coup(id,rule,preview){
  return [country(id,rule),send(id,preview,'点「掷骰政变」。',undefined,1,'dialog[open] .ts-coup-outlook')]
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
chapter(1,'从波兰开始，学会控制国家',()=>position(deal()),[
  {kind:'intro',title:'用手牌争夺全球影响力',
    text:'你代表苏联，对手代表美国。轮流出牌，在各国积累代表本方势力的点数，叫影响力。领先够多就能控制该国，为所在地区争分。',
    win:'领先 20 分或在欧洲计分时控制欧洲即可获胜。轮到你时爆发核战就输。打满 10 回合则算最终得分，领先者胜，平分为和局。',
    goal:'先帮苏联控制波兰，再换到美国一侧分配开局点数。随时可点「查术语」复习规则。'},
  tour('我是哪一方','.ts-player.ts-f0','「我」是红色苏联，蓝色是美国。「手牌」是可出的牌数。「军」记录本回合政变、战争等行动，回合末检查是否达标。'),
  tour('一回合怎么走','.tst-turn','开局先分配影响力，叫部署。之后每回合先各选一张牌作头条，公开执行牌面效果，再轮流出牌，最后结算得失。'),
  tour('谁在领先','.ts-vp','胜利点简称 VP。双方共用一条分数轨，分数互相抵消。美国先得 2 分，苏联再得 3 分，就由苏联领先 1 分。'),
  tour('核危机等级','.ts-def','DEFCON 表示核危机等级，从 5 开始，数字越低越危险。这里列出受限制的地区。降到 1 就爆发核战。'),
  tour('太空竞赛','[data-fold="race"]','红蓝数字是双方在太空轨道上的位置。出牌可以尝试前进，争取胜利点和特殊能力。'),
  tour('查地区和分数','.ts-areas','若干国家组成一个地区。点欧洲等地区可放大，多选能一起看。计分按钮可预览此刻双方能拿几分，不会改变分数。'),
  {...tour('读世界地图','[data-place=eastgermany]','东德左下红色是苏联 3 点，右下蓝点表示美国 0 点。右上角是稳定度，即控制所需的领先点数。连线表示相邻。'),enter:center('[data-place=eastgermany]')},
  tour('轮到谁行动','.ts-turn-info','这里说明轮到谁、还剩几点。苏联开局可在东欧分配 6 点，每放 1 点就少 1 点。地图金框标出可选目标。'),
  tour('从哪里出牌','[data-fold="hand"]','「手牌」可以展开或收起自己的牌。下方操作区会随选牌变化，进入地图操作时手牌会自动收起。'),
  tour('查看记录与牌局',visible('[data-info="logs"]'),'记录可回看已公开的行动和结果。牌局里能查弃牌（用过后可能再抽到的牌）、仍有效的事件和双方进度。'),
  math(concept('领先多少才算控制？','稳定度是控制一个国家所需的领先点数。己方影响力减去对方影响力，大于或等于稳定度就控制该国。否则再看对方。'),'己方影响力 − 对方影响力 ≥ 该国稳定度\n波兰稳定度为 3。苏联 3 − 美国 0 = 3，刚好控制。若美国有 1 点，3 − 1 = 2，双方都没达标，无人控制。'),
  tap('[data-area="east"]','地图上已有固定点数。苏联可另放 6 点，只限东欧。波兰属于东欧，先放大这里。','点地区栏的「东欧」。'),
  ...place('poland',3,'稳定度是红底的叫战场国。控制它通常可在地区计分时多得 1 分。波兰就是其中一个。','波兰双方都是 0。苏联放 3 点后，3 − 0 = 3，正好达到稳定度。'),
  inspect('波兰变成红色实心，表示苏联控制。最初有 6 点，放了 3 点，还剩 6 − 3 = 3 点。','[data-place="poland"]'),
  ...place('finland',3,'芬兰稳定度为 4。美国 0 点，苏联已有 1 点，还需 4 − 1 = 3 点。','苏联 1 + 3 = 4，领先 4 点就能控制芬兰。',1),
  inspect('波兰和芬兰都已由苏联控制。下面换到美国视角练另一半部署。实战中双方只能操作自己的席位。','.ts-turn-info',changeSide(1)),
  tap('[data-area="west"]','美国在西欧分配 7 点。芬兰和奥地利同时属于东西欧。','点「西欧」。'),
  ...place('westgermany',4,'先争取战场国。西德与东德相邻，稳定度为 4。','美国 4 − 苏联 0 = 4，刚好控制。还剩 7 − 4 = 3 点。'),
  ...place('italy',2,'西德已归美国。意大利也是战场国，稳定度只有 2。','2 − 0 = 2，刚好控制。还剩 3 − 2 = 1 点。'),
  ...place('greece',1,'希腊的稳定度没有红底，属于普通国家。它能帮助争取地区优势，和意大利之间也有连线。','希腊稳定度为 2。1 − 0 = 1，还差 1 点，先留个据点。'),
  inspect('部署完成。希腊的蓝色数字是 1，美国有影响力但还没控制它。下一章回到苏联一侧选牌。','.tst-turn')
]),
chapter(2,'把第一张牌放上头条',atStart,[
  math(concept('头条会发生什么','每回合补牌后，双方通常各暗选一张头条牌，再同时揭晓。执行牌上的事件或计分，不能花牌角的数字做其他行动。'),'牌角的数字叫行动点。头条比原印点数，大的先执行。同点时美国打出的牌先执行，计分牌按 0 点算。'),
  math(inspect('前 3 回合各补至 8 张，第 4 回合加入中期牌，改补至 9 张，第 8 回合加入后期牌。中国牌另算。','[data-fold="hand"]'),'补牌数 = 目标张数 − 已有手牌数。早期还剩 1 张就补 8 − 1 = 7 张。'),
  card(8,'红色是苏联事件，蓝色是美国事件，双色属双方。你执苏联，这张红色事件能帮你控制古巴。'),
  send(8,'《菲德尔》清除美国在古巴的影响力，再给苏联补到能控制。中国牌和《联合国干预》不能作头条。','点「作为头条公开」。'),
  inspect('美国还没选，所以你能收回重选。继续后，美国选《俘获纳粹科学家》，双方的牌才会公开。','[data-retract]',reply(18)),
  math(inspect('头条按原印点数排序。苏联 2 点大于美国 1 点，《菲德尔》先执行。','dialog[open] .ts-summary'),'古巴稳定度 3，双方原来都是 0。苏联补到 3 点，3 − 0 = 3，取得控制。'),
  ack('美国事件让太空前进 1 格。第 1 格先到得 2 分，后到得 1 分。美国先到，领先 2 分。','点确认，进入行动轮。'),
  inspect('一轮通常是苏联先出一张，美国再出一张，叫行动轮。前 3 回合每回合各行动 6 次，之后通常各 7 次。','.tst-turn')
]),
chapter(3,'从古巴扩展到邻国',afterHeadlines,[
  math(concept('把一张牌用作行动','行动点是这张牌的预算。打己方牌，可执行事件或使用点数。用点数时，从放影响力、政变、调整阵营中选一种。'),'放 1 点影响力的费用，看放之前由谁控制。\n对方控制要花 2 行动点，其他情况花 1 点。每放完 1 点都要重新判断。'),
  card(7,'现在轮到苏联。这张牌有 3 点，足够在古巴附近建立新据点。'),
  ops(7,'选行动点就不会执行这张己方牌的事件。通常每增加 1 点影响力花 1 点。'),
  ...place('haiti',1,'可投在己方已有影响力的国家、其邻国或己方本土邻国。邻国看连线，海地就与古巴相连。','海地无人控制，花 1 点。1 − 0 = 1，达到稳定度，预算还剩 3 − 1 = 2 点。'),
  ...place('haiti',2,'海地已归苏联。可达范围按行动轮开始时计算，本轮还不能经海地进入多米尼加。','稳定度不是上限。再花 2 点，海地就有 1 + 2 = 3 点。',1),
  ack('海地现在有苏联 3 点。牌进入弃牌堆，以后洗牌时可能再次抽到。'),
  inspect('下面换到美国一侧。另一个局面中，苏联在法国以 3 比 0 领先，刚好控制法国。',null,frenchFront),
  card(25,'对方控制的国家，每放 1 点要花 2 点。美国可以从西德进入法国。'),
  ops(25,'这张牌有 3 点。只要先打破苏联控制，后续投入就会便宜。'),
  ...place('france',2,'法国稳定度为 3。第一点花 2 点，苏联的领先变成 3 − 1 = 2，失去控制。','第二点只花 1 点。总费用 2 + 1 = 3，恰好用完。'),
  ack('法国现在苏联 3、美国 2。差值 3 − 2 = 1，小于稳定度 3，双方都未控制。')
]),
chapter(4,'执行事件，处理对方的牌',()=>position(round({hands:[[9,22,7],[25,19]]})),[
  concept('事件由谁执行','看牌面颜色。红色事件属于苏联，蓝色属于美国，红蓝各半的事件双方都能执行。你是苏联，先执行自己的红色事件。'),
  card(9,'有些事件立即改变地图，还会留下持续效果。牌名后的星号关系到这张牌的去向。'),
  send('event:9','越南将增加 2 点。本回合余下时间，行动点全用在东南亚可加 1 点。','选「执行事件」。'),
  ack('越南稳定度 1，苏联 2 − 美国 0 = 2，已控制。带星号的牌事件发生后移出，奖励仍持续到回合末。'),
  tap(visible('[data-info="piles"]'),'牌已移出，还可以查看持续生效的事件。','打开「牌库与进度」或「牌局」。'),
  math(inspect('在「生效中」找《越南起义》。只要本回合这次行动点全花在东南亚，就能额外用 1 点。','dialog[open] [data-effect][data-card="9"]'),'例如一张 3 点牌，全部用在东南亚可用 3 + 1 = 4 点。混用到其他地区就没有奖励。'),
  tap('dialog[open] [data-dismiss]','牌库还会分别列出弃牌和已移出游戏的牌。','点右上角的关闭按钮。'),
  inspect('现在轮到美国。继续后，模拟对手将执行《遏制政策》。','.ts-turn-info',reply('event:25')),
  ack('本回合美国行动点加 1，最高 4。例如 3 + 1 = 4，原来有 4 点的牌仍算 4。轮到苏联。'),
  card(22,'蓝色牌属于美国。苏联用它做普通行动时，符合条件的美国事件仍会执行。你选先后，美国做事件里的选择。'),
  send('before:22','美国可在指定国家追平苏联。若先让美国追平，你再投入就能重新领先。','选「先结算对方事件」。'),
  inspect('美国有权选择国家。罗马尼亚原来是苏联 3、美国 0。继续后，美国将选择这里。','.ts-turn-info',reply('romania')),
  ack('美国补到与苏联相同，增加 3 − 0 = 3 点。执行对方事件不消耗牌上的 2 个行动点。','点「知道了，继续行动」。'),
  send('influence','如果刚才先投入，随后美国就能追平新数值。现在可以放心投入。','选「放置影响力」。'),
  ...place('romania',2,'罗马尼亚已有苏联影响力，可以直接追加。','双方持平时每点费用为 1。把苏联从 3 增至 5。',3),
  ack('罗马尼亚苏联 5 − 美国 3 = 2，小于稳定度 3，还差 1 点才能控制。过程可在行动记录回看。')
]),
chapter(5,'尝试政变，避开核战',()=>position(round({hands:[[7],[20]]}),0,[4,1]),[
  math(concept('政变有风险','政变能移除对方影响力，甚至换成自己的。目标须有对方影响力，不要求相邻。投入整张牌的行动点，掷一枚六面骰。'),'政变值 = 骰点 + 投入行动点 + 事件修正 − 2 × 该国稳定度\n值 ≤ 0，影响力不变。值 > 0，先扣对方，多余的再加给自己。','骰点从 1 到 6。事件修正是其他生效卡牌给的加减值，没有就是 0。教学固定骰点，实战随机。普通政变另记军事行动，在战场国还要检查核危机等级。'),
  card(7,'你执苏联。伊朗有美国 1 点，符合条件。这张牌有 3 行动点，本例没有事件修正，按 0 算。'),
  ops(7,'伊朗稳定度为 2，先把固定数代入。骰点 + 3 + 0 − 2 × 2 = 骰点 − 1。','coup'),
  ...coup('iran','伊朗是红底的战场国。无论成败，在战场国政变通常都会让核危机等级 DEFCON 降 1。','要让骰点 − 1 > 0，最低要掷出 2。1 没效果，2 到 6 都有效。'),
  math(ack('掷出 4。先移除美国仅有的 1 点，余下 3 − 1 = 2 点归苏联。'),'政变值 = 4 + 3 + 0 − 2 × 2 = 3\n苏联 2 − 美国 0 = 2，达到伊朗稳定度，苏联控制。'),
  inspect('战场国使 DEFCON 从 5 降到 4，欧洲禁止政变和调整阵营。普通政变按投入的 3 点记军事行动。换到美国。','.ts-def',changeSide(1)),
  card(20,'美国想夺回伊朗。这张双色中立牌只有 2 行动点。稳定度仍是 2，修正仍为 0。'),
  ops(20,'政变失败也记军事行动，上限 5。回合末每方缺口 = DEFCON − 军事行动，少几点扣几分，多了不加分。','coup'),
  ...coup('iran','伊朗位于中东，DEFCON 为 4 时仍可政变。','骰点 + 2 + 0 − 2 × 2 = 骰点 − 2。要大于 0，最低掷出 3。'),
  math(ack('掷出 1，影响力不变。美国军事行动仍加 2，DEFCON 从 4 降到 3，亚洲也禁止政变和调整。'),'1 + 2 + 0 − 2 × 2 = −1，按 0 算。若现在结算，美国缺 3 − 2 = 1 点，苏联缺 3 − 3 = 0 点。'),
  inspect('新回合开始时 DEFCON 通常回升 1 级，最高 5。现在切换到另一个局面，等级为 2，欧洲、亚洲、中东都已受限。',null,()=>position(round({head:[8,18],defcon:2,hands:[[10],[20]]}),0,[2])),
  card(10,'换回苏联。接下来故意尝试一次会导致自己落败的行动，学会辨认危险。'),
  ops(10,'在你的行动中爆发核战，即使是对手的事件引发，你也会落败。','coup'),
  ...coup('panama','巴拿马位于中美洲，没有被禁止。它是有美国影响力的战场国。','留意落败警告。在这里政变，哪怕失败也会触发核战。'),
  math(ack('政变没改变影响力，战场国仍使 DEFCON 从 2 降至 1。当前是苏联行动，苏联立即落败。','点「查看终局」。'),'巴拿马稳定度 2，掷出 2，牌值 1。\n2 + 1 + 0 − 2 × 2 = −1，效果为 0。')
]),
chapter(6,'调整阵营，削弱对手',()=>position(round({hands:[[11],[20]],inf:{mexico:[1,2],guatemala:[0,1]}}),0,[6,2,1,5]),[
  math(concept('双方都可能失去影响力','调整阵营只会移除影响力，不降 DEFCON，不记军事行动。对方在目标有点数就可考虑，无须相邻，但要避开禁区。'),'双方各掷一枚骰。各自总值 = 骰点 + 自己控制的邻国数 + 本土相邻奖励 + 当地领先奖励 + 事件修正。\n低的一方移除差额，最多清零。平手不变。'),
  card(11,'你执苏联。墨西哥有苏联 1 点、美国 2 点。每次调整花 1 点，这张牌可以试两次。'),
  ops(11,'每控制一个邻国加 1。与己方本土直接相连再加 1。当地影响力比对手多也加 1，不用达到控制门槛。','realign'),
  country('mexico','美国控制邻国危地马拉，且墨西哥与美国本土相连。当地美国 2 点比苏联 1 点多。'),
  send('mexico','美国加成 = 邻国 1 + 本土 1 + 当地领先 1 = 3。苏联三项都是 0。','点下方按钮，进行第一次调整。'),
  country('mexico','苏联 6 + 0 = 6，美国 2 + 3 = 5。美国减 6 − 5 = 1，双方各剩 1。'),
  send('mexico','每次重算。美国不再领先，只加邻国 1 + 本土 1 = 2。还剩 2 − 1 = 1 行动点。','点下方按钮，再调整一次。'),
  math(ack('苏联这次落后，只有 1 点可扣，扣到 0 为止。美国仍有 1 点，不能把差额变成自己的点数。'),'苏联 1 + 0 = 1，美国 5 + 2 = 7。\n差额 7 − 1 = 6，实际移除 1 点。')
]),
chapter(7,'用太空竞赛避开对方事件',()=>position(round({hands:[[22,20,11],[25,19]],space:[1,0]}),0,[4,2]),[
  math(concept('不触发事件的出牌方法','太空竞赛能避开牌上事件，通常每回合可试一次。先看下一格的行动点门槛，再掷一枚六面骰。这里小点数才有利。'),'牌的有效行动点 ≥ 门槛，才能尝试。\n骰点 ≤ 该格上限，前进 1 格。行动点不加到骰点上。'),
  tap('[data-fold="race"]','你执苏联，太空标记已到第 1 格，美国仍在起点。先看下一格。','点顶部「太空」。'),
  inspect('第 2 格要至少 2 点，掷出 1 至 4 成功。先到者可在同一回合尝试两次，直到对手也到达这格。','.tst-space li:nth-child(2)'),
  tap('[data-fold="race"]','先到第 4、6、8 格，还能分别后选头条、弃一张非计分留牌、多行动一次。','再点「太空」收起轨道。'),
  card(22,'这张美国牌有 2 点，符合要求。把它用于太空竞赛，就能避开美国追平影响力的事件。'),
  send('space:22','成功或失败都会消耗本次机会，这张牌随后进入弃牌堆。','选「太空竞赛」。'),
  math(ack('牌值 2 达到门槛，掷出 4 恰好等于上限。苏联先到第 2 格，获得特权，这格没有胜利点。'),'本回合上限变成 2 次。2 − 已试 1 次 = 还可试 1 次。'),
  inspect('仍需等到下一次轮到你才能再出牌。继续后，美国执行《遏制政策》。','.ts-turn-info',reply('event:25')),
  ack('本回合美国的行动牌加 1 点，上限 4。苏联不受影响。现在是同一回合的下一轮。'),
  card(20,'第 3 格也只需 2 个行动点，可以用这张中立牌。'),
  send('space:20','第 3 格要求掷出 1 到 3。先到的一方能获得 2 分。','第二次选「太空竞赛」。'),
  ack('掷出 2 ≤ 3，苏联前进。第 3 格先到得 2 分，后到得 0 分。奖励按格子查，和掷出几点无关。')
]),
chapter(8,'先试算，再打出计分牌',()=>position(round({turn:4,head:[8,27],hands:[[10,37],[25,19]],inf:{mexico:[2,0],panama:[0,2]}})),[
  math(concept('为什么要挑计分时机','计分牌按打出时的地图算分，不能做普通行动或留到回合结束。先按控制情况查本区最高一档基础分，再加两类奖励。'),'每方得分 = 基础分 + 所控战场国数 + 所控且与对方本土相邻的国家数。\n得分高的一方净得两方差值，同分则抵消。','基础分只取一档，不累加。中美洲无存在 0 分，存在 1 分，支配 3 分，控制 5 分。其他地区的分值不同，可查下方计分表。'),
  tap('[data-area="ca"]','你执苏联，已控制古巴和墨西哥。美国控制巴拿马。三国都是战场国。','点地区栏的「中美洲」。'),
  tap('[data-scores]','控制至少一国就有「存在」。中美洲基础分依次是存在 1、支配 3、控制 5。两方目前都只达存在。','点「计分」试算。'),
  math(inspect('古巴、墨西哥各算一个战场国，又都与美国本土相邻，能拿两种奖励。美国只控制巴拿马，只有战场奖励。','.tst-selected'),'苏联 1 + 2 + 2 = 5，美国 1 + 1 + 0 = 2。\n现在打出计分牌，苏联就净得 5 − 2 = 3 分。'),
  tap('dialog[open] [data-dismiss]','「支配」要控制的国家总数、战场国数都更多，还要有普通国家。苏联两项都 2 比 1，缺普通国家。','点关闭按钮，先改善局面。'),
  card(10,'苏联现在只缺一个普通国家。墨西哥的邻国危地马拉稳定度只有 1。'),
  ops(10,'只需 1 个行动点就能控制危地马拉。先用这张牌，留下计分牌。'),
  ...place('guatemala',1,'危地马拉没有红底数字，是普通国家。','危地马拉 1 − 0 = 1，刚好控制。苏联多了一个普通国家。'),
  ack('国家总数 3 比 1，战场国 2 比 1，还有 1 个普通国家。苏联取得支配，打出计分牌才得分。'),
  inspect('继续后，美国执行《遏制政策》。它不会改变中美洲各国的控制权。',null,reply('event:25')),
  ack('苏联仍然支配中美洲，现在适合打出计分牌。'),
  card(37,'苏联的基础分从 1 升到 3，多 3 − 1 = 2 分。两类奖励没变，净分从 3 升到 5。'),
  send('score:37','地区「控制」要求拿下全部战场国且控制国家总数更多。巴拿马仍属美国，所以苏联只拿支配分。','点「立即计分」。'),
  math(ack('按基础分、战场国、邻接依次相加。美国仍是存在。'),'苏联 3 + 2 + 2 = 7，美国 1 + 1 + 0 = 2。\n苏联净得 7 − 2 = 5 分。')
]),
chapter(9,'取得和使用中国牌',()=>position(round({civilWar:true,hands:[[7,11],[25,19]]})),[
  concept('一张会换手的特殊牌','标准局苏联开局持有中国牌。本章改用中国内战规则，苏联先在专用格累计投入 3 点才能取牌。它不占手牌上限，不能作头条。'),
  card(7,'你执苏联，目前还没有中国牌。这张牌的 3 点刚好能一次完成投入。'),
  ops(7,'只有苏联可以向中国内战格投入影响力。'),
  ...place('china',3,'内战格只与苏联相邻，不作为国家参加亚洲计分。','达到 3 点后，苏联会取得正面朝上的中国牌。'),
  ack('内战结束。中国牌已加入你的手牌区，下一次轮到你就能使用。'),
  inspect('继续后，美国先执行《遏制政策》。','.ts-turn-info',reply('event:25')),
  ack('美国行动结束。苏联这一轮可以使用中国牌。'),
  card(6,'中国牌有 4 个行动点。若全部花在亚洲，就能再得 1 点。'),
  ops(6,'计划把 4 点全放在亚洲，再把额外 1 点用到另一个亚洲国家。'),
  ...place('afghanistan',4,'阿富汗属于亚洲，又与苏联本土相邻。','4 − 0 = 4，超过稳定度 2。全用在亚洲，4 点用完后再奖 1 点。'),
  ...place('northkorea',1,'现在只剩奖励的 1 点，只能用于亚洲。朝鲜已有 3 点苏联影响力。','放完后朝鲜就有 4 点苏联影响力。这张牌合计提供了 5 点。'),
  ack('中国牌背面朝上交给美国。回合末翻到正面，美国下一回合才能用。终局时持有者另得 1 分。')
]),
chapter(10,'提前获胜与最终计分',()=>finalAction(false),[
  concept('先看提前获胜','常规对局领先 20 分就赢。欧洲计分时若控制全部 5 个战场国，而且控制国家总数更多，也会直接获胜。先体验第一种情况。'),
  card(4,'现在你执美国，领先 18 分，还差 2 分。DEFCON 为 4，这张事件能再得 2 分。'),
  math(send('event:4','《低头与掩护》先降 1 级，再算美国得分。这里用的是降低后的等级。','选「执行事件」。'),'新等级 = 4 − 1 = 3。\n美国得分 = 5 − 新等级 = 5 − 3 = 2。'),
  ack('原来领先 18 分，再得 2 分。18 + 2 = 20，达到提前获胜条件。','点「查看终局」。'),
  inspect('若无人提前取胜，游戏会持续到第 10 回合。接下来换到最后一次美国行动。',null,()=>finalAction(true)),
  math(inspect('回合末，每方扣分 = 当时 DEFCON − 本方军事行动，负数按 0。两方扣分相互抵消。','.ts-def'),'目前 DEFCON 为 3。苏联缺 3 − 1 = 2，美国缺 3 − 3 = 0。结算时美国净得 2 − 0 = 2 分。'),
  card(38,'手里还有计分牌。回合结束仍持有计分牌会落败，最后一手必须把它打出。'),
  send('score:38','东南亚单独计分不看等级，不加其他奖励。泰国 2 分，其他每国 1 分。苏联控制泰国，美国控制菲律宾。','点「立即计分」。'),
  inspect('从平局先算东南亚，苏联净得 2 − 1 = 1 分。军事行动扣苏联 2 分，美国反超 2 − 1 = 1 分。','dialog[open] .ts-receipt:last-child .ts-result-stats'),
  ack('最后结算六大区。东南亚只计入亚洲。除控制欧洲外，中途领先 20 分也要算完。','点「查看终局」。'),
  math(inspect('欧洲双方各 5 分，另外四区都没有受控国家。亚洲让苏联追回 1 分，回到平局。最后苏联持中国牌加 1 分获胜。','.ts-turn-info'),'亚洲双方都是存在。苏联 3 + 2 + 0 = 5，美国 3 + 1 + 0 = 4。\n苏联净得 5 − 4 = 1 分。若加完中国牌仍同分就是和局。','欧洲双方各有两个战场国。苏联控制东德和波兰，美国控制西德和意大利。战场国数相同，双方都只得存在分，各为 3 + 2 + 0 = 5。\n亚洲苏联控制朝鲜和泰国，美国控制日本、澳大利亚和菲律宾。苏联虽有两个战场国，却只控制两个国家，少于美国的三个。美国的战场国只有日本。双方都只达存在，也都没有邻接奖励。\n中东、非洲、中美洲、南美洲都是 0 比 0。按苏联视角合计，东南亚 +1，军事行动 −2，亚洲 +1，中国牌 +1，最终 1 − 2 + 1 + 1 = 1。')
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
