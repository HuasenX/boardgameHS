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

const tour=(title,focus,text)=>({kind:'tour',title,focus,text})
const concept=(title,text)=>({kind:'concept',title,text})
const inspect=(text,focus,advance)=>({text,focus,advance})
const tap=(target,rule,text,context)=>({target,rule,text,context})
const ack=(rule,text='点结算下方的确认按钮。')=>tap('dialog[open] [data-ack]',rule,text)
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
    text:'你和对手分别代表苏联、美国，轮流出牌改变各国的影响力。控制关键国家，就能在地区计分时占优。',
    win:'领先 20 分或在欧洲计分时控制欧洲即可获胜。若你的行动引发核战，你会落败。打满 10 回合则看最终得分。',
    goal:'先帮苏联控制波兰，再换到美国一侧完成部署。'},
  tour('我是哪一方','.ts-player.ts-f0','红色代表苏联，蓝色代表美国。「我」标出你的阵营。双方的手牌张数和本回合军事行动点数都公开。'),
  tour('一回合怎么走','.tst-turn','开局先分配影响力。此后每回合先各选一张牌作头条，再轮流出牌，最后结算。这里显示当前阶段。'),
  tour('谁在领先','.ts-vp','胜利点也叫 VP。双方得分会相互抵消。现在平局，一方得 2 分，标记就向那一方移动 2 格。'),
  tour('核危机等级','.ts-def','DEFCON 从 5 开始，越低越危险。这里会列出行动受限的地区。降到 1 就爆发核战。'),
  tour('太空竞赛','[data-fold="race"]','红蓝数字是双方在太空轨道上的位置。出牌可以尝试前进，争取胜利点和特殊能力。'),
  tour('查地区和分数','.ts-areas','点地区可以放大地图，多选能同时查看几处。计分按钮可预览双方得分，不会真的结算。'),
  {...tour('读世界地图','[data-place=eastgermany]','看东德下方。左红右蓝，苏联已有 3 点，美国的圆点表示 0。连线表示相邻，金框表示现在可选。'),enter:center('[data-place=eastgermany]')},
  tour('轮到谁行动','.ts-turn-info','这里说明该谁做什么。现在轮到苏联部署，剩余点数会随你的操作减少。'),
  tour('从哪里出牌','[data-fold="hand"]','「手牌」可以展开或收起自己的牌。下方操作区会随选牌变化，进入地图操作时手牌会自动收起。'),
  tour('查看记录与牌局',visible('[data-info="logs"]'),'记录里能回看双方已公开的行动和结算。旁边的牌库按钮能查弃牌、持续生效的事件和双方进度。'),
  concept('控制波兰要多少点','国家右上角的数字叫稳定度。你的影响力比对方多出的点数达到稳定度，就控制该国。波兰稳定度为 3，双方现在都是 0。'),
  tap('[data-area="east"]','地图已放好固定点数。你还可在东欧自由分配 6 点。','点地区栏的「东欧」。'),
  ...place('poland',3,'红底数字表示战场国，地区计分时有额外奖励。','波兰稳定度为 3。投入 3 点，刚好能控制它。'),
  inspect('波兰变成红色实心，表示苏联以 3 比 0 控制这里。开局还剩 3 点。','[data-place="poland"]'),
  ...place('finland',3,'芬兰稳定度为 4，苏联已有 1 点，还差 3 点。','加完后苏联将以 4 比 0 控制芬兰，东欧部署完成。',1),
  inspect('波兰和芬兰都已由苏联控制。下面换到美国视角练另一半部署。实战中双方只能操作自己的席位。','.ts-turn-info',changeSide(1)),
  tap('[data-area="west"]','美国在西欧分配 7 点。芬兰和奥地利同时属于东西欧。','点「西欧」。'),
  ...place('westgermany',4,'先争取战场国。西德与东德相邻，稳定度为 4。','4 点足以控制西德，另有 3 点可放在其他国家。'),
  ...place('italy',2,'西德已归美国。意大利也是战场国，稳定度只有 2。','放满 2 点就能控制意大利，最后 1 点可以留给邻国。'),
  ...place('greece',1,'美国已有两个战场国。希腊是与意大利相邻的普通国家。','希腊稳定度为 2。先建立据点，以后还能继续投入。'),
  inspect('部署完成。希腊的蓝色数字是 1，美国有影响力但还没控制它。下一章回到苏联一侧选牌。','.tst-turn')
]),
chapter(2,'把第一张牌放上头条',atStart,[
  concept('头条会发生什么','每回合开始时，双方通常各自秘密选一张牌，一起揭晓。牌上的文字叫事件。头条阶段只执行事件，不能把牌上的数字拿去行动。'),
  inspect('早期双方补至 8 张。第 4 回合加入中期牌并改为补至 9 张，第 8 回合再加入后期牌。标准局苏联另有中国牌。','[data-fold="hand"]'),
  card(8,'你执苏联。红色是苏联事件，这张能帮你进入古巴。'),
  send(8,'《菲德尔》能直接控制古巴。中国牌和《联合国干预》不能作头条。','点「作为头条公开」。'),
  inspect('美国还没选，所以你能收回重选。继续后，美国选《俘获纳粹科学家》，双方的牌才会公开。','[data-retract]',reply(18)),
  inspect('按牌面印的行动点从高到低执行，同点美国先。苏联的 2 点先于美国的 1 点，先取得古巴。','dialog[open] .ts-summary'),
  ack('美国随后进入太空第 1 格，先得 2 分。两张头条都已生效。','点确认，进入行动轮。'),
  inspect('接下来从苏联开始，双方轮流各出一张牌。前 3 回合通常各行动 6 次，从第 4 回合起各 7 次。','.tst-turn')
]),
chapter(3,'从古巴扩展到邻国',afterHeadlines,[
  concept('把一张牌用作行动','普通牌左上角的数字是行动点。打出己方牌时，可以执行文字事件，也可以只花行动点。一次只选一种行动方式。先试试增加影响力。'),
  card(7,'现在轮到苏联。这张牌有 3 点，足够在古巴附近建立新据点。'),
  ops(7,'选行动点就不会执行这张己方牌的事件。通常每增加 1 点影响力花 1 点。'),
  ...place('haiti',1,'可以投在己方已有影响力的国家、其邻国或本土邻国。海地与古巴相连。','海地稳定度为 1，先放 1 点就能控制。'),
  ...place('haiti',2,'海地已归苏联。可达范围按行动轮开始时计算，本轮还不能经海地进入多米尼加。','同一国家可以追加投入。花完余下 2 点，让对方更难夺走控制权。',1),
  ack('海地现在有苏联 3 点。牌进入弃牌堆，以后洗牌时可能再次抽到。'),
  inspect('下面换到美国一侧。另一个局面中，苏联在法国以 3 比 0 领先，刚好控制法国。',null,frenchFront),
  card(25,'对方控制的国家，每放 1 点要花 2 点。美国可以从西德进入法国。'),
  ops(25,'这张牌有 3 点。只要先打破苏联控制，后续投入就会便宜。'),
  ...place('france',2,'法国稳定度为 3。美国投入 1 点后苏联只领先 2 点，就失去控制。','先花 2 点，再花 1 点。核对按钮上的总费用为 3 点。'),
  ack('法国变为苏联 3、美国 2。苏联仍领先，但没有任何一方控制法国。')
]),
chapter(4,'执行事件，处理对方的牌',()=>position(round({hands:[[9,22,7],[25,19]]})),[
  concept('事件由谁执行','看牌面颜色。红色事件属于苏联，蓝色属于美国，红蓝各半的事件双方都能执行。你是苏联，先执行自己的红色事件。'),
  card(9,'有些事件立即改变地图，还会留下持续效果。牌名后的星号关系到这张牌的去向。'),
  send('event:9','越南将增加 2 点。本回合余下时间，行动点全用在东南亚可加 1 点。','选「执行事件」。'),
  ack('苏联已控制越南。星号表示事件发生后移出这张牌，额外行动点的奖励仍持续到回合末。'),
  tap(visible('[data-info="piles"]'),'牌已移出，还可以查看持续生效的事件。','打开「牌库与进度」或「牌局」。'),
  inspect('在「生效中」找到《越南起义》。实战时可以查看效果和持续时间。','dialog[open] [data-effect][data-card="9"]'),
  tap('dialog[open] [data-dismiss]','牌库还会分别列出弃牌和已移出游戏的牌。','点右上角的关闭按钮。'),
  inspect('现在轮到美国。继续后，模拟对手将执行《遏制政策》。','.ts-turn-info',reply('event:25')),
  ack('本回合美国打出的行动牌都加 1 点，每张最高 4 点。轮到苏联了。'),
  card(22,'苏联也会抽到蓝色牌。拿它的行动点做普通行动，美国事件也会触发。'),
  send('before:22','美国可在指定国家追平苏联。若先让美国追平，你再投入就能重新领先。','选「先结算对方事件」。'),
  inspect('美国有权选择国家。罗马尼亚原来是苏联 3、美国 0。继续后，美国将选择这里。','.ts-turn-info',reply('romania')),
  ack('美国在罗马尼亚从 0 增至 3，双方持平。现在轮到你用剩下的 2 个行动点。','点「知道了，继续行动」。'),
  send('influence','如果刚才先投入，随后美国就能追平新数值。现在可以放心投入。','选「放置影响力」。'),
  ...place('romania',2,'罗马尼亚已有苏联影响力，可以直接追加。','双方持平时每点费用为 1。把苏联从 3 增至 5。',3),
  ack('苏联以 5 比 3 领先，仍未达到 3 点的控制门槛。完整过程可在行动记录里回放。')
]),
chapter(5,'尝试政变，避开核战',()=>position(round({hands:[[7],[20]]}),0,[4,1]),[
  concept('政变有风险','政变用整张牌的行动点掷一次骰，可能一举夺走对手的据点。目标须有对方影响力，不要求与你相邻。教学骰点固定，实战随机。'),
  card(7,'你执苏联。美国在伊朗有 1 点。用行动点多的牌，政变更容易成功。'),
  ops(7,'掷骰点数加行动点，再减去两倍稳定度。结果大于 0 才能改变影响力。','coup'),
  ...coup('iran','伊朗是战场国。无论成败，在战场国政变通常都会让 DEFCON 降一级。','伊朗稳定度为 2。这张牌有 3 点，所以掷出 2 或更高就有效。'),
  ack('掷出 4，加 3 减 4，效果为 3。先移除美国 1 点，多出的 2 点成为苏联影响力。'),
  inspect('DEFCON 降到 4，欧洲禁止政变和调整阵营。政变还为苏联增加了 3 点军事行动。换到美国视角。','.ts-def',changeSide(1)),
  card(20,'美国想夺回伊朗。这张中立牌可用来行动，不必触发事件。'),
  ops(20,'政变无论成败，都按投入点数增加军事行动。回合末若低于 DEFCON，差几点就扣几分。','coup'),
  ...coup('iran','伊朗位于中东，DEFCON 为 4 时仍可政变。','这次只有 2 个行动点，需要掷出至少 3。'),
  ack('掷出 1，政变失败。苏联仍有 2 点。美国军事行动加 2，DEFCON 降至 3，亚洲也进入禁区。'),
  inspect('新回合开始时 DEFCON 回升一级，最高为 5。下面看降到 2 的局面。中东也进入禁区。',null,()=>position(round({head:[8,18],defcon:2,hands:[[10],[20]]}),0,[2])),
  card(10,'换回苏联。接下来故意尝试一次会导致自己落败的行动，学会辨认危险。'),
  ops(10,'在你的行动中爆发核战，即使是对手的事件引发，你也会落败。','coup'),
  ...coup('panama','巴拿马位于中美洲，没有被禁止。它是有美国影响力的战场国。','留意落败警告。在这里政变，哪怕失败也会触发核战。'),
  ack('DEFCON 降至 1，苏联立即落败。实战遇到这种局面，应改选普通国家或其他行动。','点「查看终局」。')
]),
chapter(6,'调整阵营，削弱对手',()=>position(round({hands:[[11],[20]],inf:{mexico:[1,2],guatemala:[0,1]}}),0,[6,2,1,5]),[
  concept('双方都可能失去影响力','调整阵营只移除影响力，不会降低 DEFCON 或增加军事行动。目标须有对方影响力，仍要遵守禁区限制。双方各掷一次骰。'),
  card(11,'你执苏联。墨西哥有苏联 1 点、美国 2 点。每次调整花 1 点，这张牌可以试两次。'),
  ops(11,'双方比较骰点和加成之和。较低的一方移除差额，平手则不变。','realign'),
  country('mexico','每控制一个邻国加 1，与己方本土相邻再加 1。美国控制危地马拉，本土也与墨西哥相邻。'),
  send('mexico','当地影响力更多再加 1。美国共有 3 点加成，苏联没有加成。','点下方按钮，进行第一次调整。'),
  country('mexico','苏联掷出 6，美国是 2 加 3。美国失去 1 点，双方持平，美国只剩两项加成。'),
  send('mexico','还剩 1 个行动点。即使是你发起调整，也可能损失自己的影响力。','点下方按钮，再调整一次。'),
  ack('苏联掷出 1，美国是 5 加 2。苏联只有 1 点可移除。美国保留原有的 1 点，不会额外增加。')
]),
chapter(7,'用太空竞赛避开对方事件',()=>position(round({hands:[[22,20,11],[25,19]],space:[1,0]}),0,[4,2]),[
  concept('不触发事件的出牌方法','把牌用于太空竞赛，不会触发牌上的事件。行动点必须达到下一格的要求，骰点落在指定范围才能前进。通常每回合只有一次机会。'),
  tap('[data-fold="race"]','你执苏联，太空标记已到第 1 格，美国仍在起点。先看下一格。','点顶部「太空」。'),
  inspect('第 2 格要求至少 2 个行动点，掷出 1 到 4 成功。先到这一格，就能在同一回合尝试两次。','.tst-space li:nth-child(2)'),
  tap('[data-fold="race"]','先到第 4、6、8 格，还能分别后选头条、弃一张非计分留牌、多行动一次。','再点「太空」收起轨道。'),
  card(22,'这张美国牌有 2 点，符合要求。把它用于太空竞赛，就能避开美国追平影响力的事件。'),
  send('space:22','成功或失败都会消耗本次机会，这张牌随后进入弃牌堆。','选「太空竞赛」。'),
  ack('掷出 4，苏联抵达第 2 格，立即获得本回合第二次发射机会。'),
  inspect('仍需等到下一次轮到你才能再出牌。继续后，美国执行《遏制政策》。','.ts-turn-info',reply('event:25')),
  ack('美国获得本回合的行动点加成。现在又轮到苏联，仍在同一回合。'),
  card(20,'第 3 格也只需 2 个行动点，可以用这张中立牌。'),
  send('space:20','第 3 格要求掷出 1 到 3。先到的一方能获得 2 分。','第二次选「太空竞赛」。'),
  ack('掷出 2，苏联前进并获得 2 分。美国追到第 2 格时，苏联就会失去额外尝试的特权。')
]),
chapter(8,'先试算，再打出计分牌',()=>position(round({turn:4,head:[8,27],hands:[[10,37],[25,19]],inf:{mexico:[2,0],panama:[0,2]}})),[
  concept('为什么要挑计分时机','计分牌根据打出时的地图为双方算分，领先方得到差额。它不能当作普通行动，也不能留到回合结束。先试算中美洲。'),
  tap('[data-area="ca"]','你执苏联，已控制古巴和墨西哥。美国控制巴拿马。三国都是战场国。','点地区栏的「中美洲」。'),
  tap('[data-scores]','控制至少一国就有「存在」基础分。每个战场国、每个与对手本土相邻的国家各加 1 分。','点「计分」试算。'),
  inspect('古巴、墨西哥既是战场国又与美国本土相邻。苏联的基础分为 1，加上这 4 分共 5 分，美国共 2 分。','.tst-selected'),
  tap('dialog[open] [data-dismiss]','苏联要升为「支配」，控制的国家和战场国都须比美国多，还要有普通国家。','点关闭按钮，先改善局面。'),
  card(10,'苏联现在只缺一个普通国家。墨西哥的邻国危地马拉稳定度只有 1。'),
  ops(10,'只需 1 个行动点就能控制危地马拉。先用这张牌，留下计分牌。'),
  ...place('guatemala',1,'危地马拉没有红底数字，是普通国家。','放入这一点后，苏联就满足中美洲支配条件。'),
  ack('苏联已取得支配，但胜利点还没移动。要等真正计分时才会获得分数。'),
  inspect('继续后，美国执行《遏制政策》。它不会改变中美洲各国的控制权。',null,reply('event:25')),
  ack('苏联仍然支配中美洲，现在适合打出计分牌。'),
  card(37,'取得支配后，苏联的基础分从 1 变成 3，预计净得 5 分。'),
  send('score:37','若控制地区内全部战场国，且控制国家总数更多，能达到更高的「控制」。本次先拿支配分。','点「立即计分」。'),
  ack('苏联得 3 分基础分、2 分战场、2 分邻接，共 7 分。减去美国的 2 分，苏联净得 5 分。')
]),
chapter(9,'取得和使用中国牌',()=>position(round({civilWar:true,hands:[[7,11],[25,19]]})),[
  concept('一张会换手的特殊牌','标准局苏联开局持有中国牌。中国内战变体中，苏联要先在内战格累计投入 3 点影响力。中国牌不占手牌上限，也不能用作头条。'),
  card(7,'你执苏联，目前还没有中国牌。这张牌的 3 点刚好能一次完成投入。'),
  ops(7,'只有苏联可以向中国内战格投入影响力。'),
  ...place('china',3,'内战格只与苏联相邻，不作为国家参加亚洲计分。','达到 3 点后，苏联会取得正面朝上的中国牌。'),
  ack('内战结束。中国牌已加入你的手牌区，下一次轮到你就能使用。'),
  inspect('继续后，美国先执行《遏制政策》。','.ts-turn-info',reply('event:25')),
  ack('美国行动结束。苏联这一轮可以使用中国牌。'),
  card(6,'中国牌有 4 个行动点。若全部花在亚洲，就能再得 1 点。'),
  ops(6,'计划把 4 点全放在亚洲，再把额外 1 点用到另一个亚洲国家。'),
  ...place('afghanistan',4,'阿富汗属于亚洲，又与苏联本土相邻。','阿富汗稳定度为 2，投 4 点既能巩固控制，也满足奖励条件。'),
  ...place('northkorea',1,'现在只剩奖励的 1 点，只能用于亚洲。朝鲜已有 3 点苏联影响力。','放完后朝鲜就有 4 点苏联影响力。这张牌合计提供了 5 点。'),
  ack('中国牌背面朝上交给美国。回合末翻到正面，美国下一回合才能用。终局时持有者另得 1 分。')
]),
chapter(10,'提前获胜与最终计分',()=>finalAction(false),[
  concept('先看提前获胜','常规对局领先 20 分就赢。欧洲计分时若控制全部 5 个战场国，而且控制国家总数更多，也会直接获胜。先体验第一种情况。'),
  card(4,'现在你执美国，领先 18 分，还差 2 分。DEFCON 为 4，这张事件能再得 2 分。'),
  send('event:4','先把 DEFCON 从 4 降到 3，再用 5 减 3，美国就能得到 2 分。','选「执行事件」。'),
  ack('美国领先达到 20 分，立即获胜，不需要再等其他地区结算。','点「查看终局」。'),
  inspect('若无人提前取胜，游戏会持续到第 10 回合。接下来换到最后一次美国行动。',null,()=>finalAction(true)),
  inspect('先看军事行动。DEFCON 为 3，苏联只有 1 点，美国有 3 点。苏联不足 2 点，将扣 2 分。','.ts-def'),
  card(38,'手里还有计分牌。回合结束仍持有计分牌会落败，最后一手必须把它打出。'),
  send('score:38','东南亚单独计分时，泰国值 2 分，其余每国 1 分。苏联控制泰国，美国控制菲律宾。','点「立即计分」。'),
  inspect('先结算东南亚，苏联净得 1 分。随后苏联军事行动不足，扣 2 分。美国暂时领先 1 分。','dialog[open] .ts-receipt:last-child .ts-result-stats'),
  ack('最后结算六大区。东南亚只计入亚洲。除控制欧洲外，中途领先 20 分也要算完。','点「查看终局」。'),
  inspect('亚洲计分让苏联追回 1 分，六区算完双方平手。苏联持有中国牌，再得 1 分险胜。最终若仍平分则和局。','.ts-turn-info')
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
