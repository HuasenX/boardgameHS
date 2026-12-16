import {create,play,view,logs} from '../games/twilight.mjs'
import {countries} from '../games/ts-map.mjs'
import {cards} from '../games/ts-cards.mjs'

// Start in an actual action round with just the cards needed for this example.
// Random discards have a single candidate. The same sample rolls are reused
// on rewind. Only the client-side exercise supplies these rolls.
function move(s,p,action){
  let i=0
  return play(s,p,{serial:s.serial,...action},()=>[5,2,4,3][(i++)%4])
}
const pick=(s,p,value,count=1)=>move(s,p,{value,count})
function deal(id,p){
  let s=create()
  for(const [side,place,count] of [[0,'poland',3],[0,'finland',3],[1,'westgermany',4],[1,'italy',2],[1,'greece',1]])
    s=pick(s,side,place,count)
  const red=id===18?12:18,blue=[34,100].includes(id)?25:34
  s.turn=[0,1,4,8][cards[id].era]
  s.deck=[9,7,27,29,10,4,13,19].filter(k=>k!==id)
  s.hands=[[red],[blue]]
  if(id===103){s.hands=[[8],[103,27]];return pick(s,0,8)}
  if(p===1)s.hands[0].push(id===8?12:8)
  if(id!==6)s.hands[p].push(id)
  if(id===32)s.hands[p].push(4)
  if(id===77)s.hands[p].push(15,16)
  s.hands[1-p].push(id===104?2:id===67?12:id===92?20:31)
  if(s.hands[1-p].at(-1)===id)s.hands[1-p].splice(-1,1,20)
  s.inf.france=[1,3];s.inf.romania=[2,0];s.inf.egypt=[2,2]
  s.inf.libya=[4,0];s.inf.israel=[0,4];s.inf.canada=[0,4]
  s.inf.japan=[0,4];s.inf.brazil=[0,2];s.inf.mexico=[0,2]
  s.inf.vietnam=[1,0];s.inf.thailand=[0,2];s.inf.panama=[0,2]
  s.inf.nicaragua=[0,1];s.inf.haiti=[0,1];s.inf.angola=[1,0]
  if(id===21)s.flags[23]=true
  if(id===101)s.flags[68]=true
  if(id===39)s.mil=[5,1]
  if(id===80)s.space=[0,3]
  if(id===100){s.defcon=2;s.vp=-8}
  s=pick(pick(s,0,red),1,blue)

  if(id===85)s.space=[1,3]

  if(p===1)s=pick(s,0,'event:8')
  return s
}
const valueFor=c=>c.id===103?103:(c.id===6?'ops':c.scoring?'score':'event')+':'+c.id
const actionFor=c=>({value:valueFor(c),...c.id===6?{operation:'influence'}:{}})
function scripted(s,id){
  const opts=s.wait.options
  const wanted=({6:'afghanistan',10:'discard',16:'add',20:'enter',46:4,100:'end'})[id]
  const preferred=opts.find(o=>o.value===wanted)||opts.find(o=>o.value==='influence')||
    opts.find(o=>!['stop','done','back','pass','undo','end','realign'].includes(o.value))||opts[0]
  return preferred
}
function settle(s,id,read){
  for(let i=0;(s.receiptNumber||0)===read&&!s.result;i++){
    if(i>=30||s.wait?.seat<0)throw Error('无法完成预设事件 #'+id)
    s=pick(s,s.wait.seat,scripted(s,id).value)
  }
  return s
}
// Short explanations come before the control. Full card text stays readable
// on the real card. Highlight the prerequisite that matters to this deal.
const concepts={
  6:'中国牌提供 4 点行动力。全部用在亚洲，就能再用 1 点。',
  11:'朝鲜战争掷骰要减去美国控制的韩国邻国数。修正后至少 4 点才获胜。',
  13:'这场战争里，以色列本身和每个美国控制的邻国都可能让骰点减 1。',
  20:'对方可以抵制或参赛。陪练会参赛，主办方掷骰加 2，较高者得 2 分。',
  21:'《马歇尔计划》已触发，满足北约的前提。美国控制的欧洲国家会受到保护。',
  24:'这场战争的目标可以是印度或巴基斯坦。对方每控制一个邻国，骰点减 1。',
  36:'局部战争只能针对稳定度 1 或 2 的国家。修正后掷出 3 点就能获胜。',
  40:'核危机降到 2。限制解除前，对方本回合只要尝试政变就输。',
  41:'美国本回合可用行动点在战场国政变而不降低核危机等级，事件直接送的免费政变除外。',
  42:'美国下轮要弃至少 2 点的牌并掷骰，掷出 1 至 4 才能脱困。这也会取消北美防空司令部。',
  44:'苏联下轮要弃至少 2 点的牌并掷骰，掷出 1 至 4 才能脱困。',
  45:'双方各掷一枚骰子。每支配或控制一个大区就加 1，较高者得 2 分。',
  49:'用此牌换对方点数最高的非计分牌。换来己方或中立事件要立即执行。',
  56:'选牌面列出的两个国家，清除两国的全部美国影响力。预警机事件会阻止此牌。',
  59:'美国用有效战争牌发动事件或行动时，苏联得 2 分。用于太空竞赛可以避开。',
  73:'下次亚洲或中东计分，美国可指定一个苏控战场国不计入苏联统计。最终计分不适用。',
  80:'苏联在太空竞赛落后，可以前进两格。只领最终落点的胜利点。',
  85:'美国太空领先，可以从弃牌堆选择一张非计分牌，立即执行事件。',
  87:'苏联在欧洲增加影响力，每国最多 2 点。此后苏联也不能在欧洲政变。',
  100:'核危机在 2 级时可以提前结束。先给对手 6 分，再比较双方分数。',
  101:'教皇事件已经生效，现在可以给波兰增加 3 点美国影响力。',
  102:'先选伊朗或伊拉克，再掷骰。对方每控制一个邻国，骰点减 1。',
  103:'美国用它作头条，可以取消苏联的头条，连计分牌也能取消。',
  105:'美国控制英国，且北约还没生效。可以给英国的一个邻国加 1 点美国影响力。',
  106:'核危机在行动轮内降到 2，轮末美国仍控制加拿大，就能加 1 点影响力。之后还可反复触发。',
  108:'美国控制以色列，满足中东控制条件。可以看牌库顶五张，并公开弃掉其中任意张。'
}
const placeRule={
  6:'阿富汗属于亚洲。先在这里放 1 点，陪练会把余下的点数也用在亚洲。',
  7:'加拿大算西欧，已有美国影响力。同一个国家最多移除 2 点。',
  14:'东德位于东欧，且未被美国控制，能成为四个目标之一。',
  19:'法国双方影响力相差 2，低于稳定度 3，双方都未控制，可以清除苏联影响力。',
  22:'罗马尼亚有苏联 2 点、美国 0 点。这个事件能把美国影响力补到双方相等。',
  23:'加拿大没有被苏联控制。七个名额要给七个不同的西欧国家。',
  24:'进攻印度时，要从掷骰结果中扣除对方控制的印度邻国数量。',
  28:'法国有可移除的美国影响力。一个国家至多承担 2 点损失。',
  29:'这次还在冷战早期，先从东德移除 1 点苏联影响力。',
  30:'摩洛哥属于非洲。这次可以跨非洲和东南亚，但四个目标不能重复。',
  33:'先把苏联在法国的点数移出来，才有点数可以分给其他国家。',
  36:'墨西哥的稳定度只有 2，符合这场局部战争的条件。',
  47:'墨西哥属于中美洲。先放 2 点影响力，再演示后续的免费行动。',
  56:'伊朗在牌面名单中，而且有美国影响力可移除。',
  63:'摩洛哥在非洲。每个名额只能给一个不同的目标。',
  66:'危地马拉没有任何一方的影响力，符合建立傀儡政府的条件。',
  70:'两个名额可以用在中美洲或南美洲。先把第一个给墨西哥。',
  74:'古巴在欧洲以外，这里的苏联影响力可以移除，每国最多 2 点。',
  75:'墨西哥属于中美洲。三点不能全部放在一国。',
  87:'加拿大按欧洲计算，可以在这里增加苏联影响力。',
  88:'处理完黎巴嫩后，还有 2 点美国影响力要从中东移除。埃及符合条件。',
  99:'加拿大算西欧，可以移除这里的 1 点美国影响力。',
  102:'这次以伊朗为目标。修正后的骰点达到 4 就能取胜。',
  104:'美国亮出了欧洲计分，苏联能在欧洲增加 1 点。加拿大也算欧洲。',
  105:'挪威同英国有连线，属于英国的邻国。',
  107:'尼加拉瓜有美国影响力，属于中美洲的非战场国，可以在这里政变。'
}
const cardRule={
  32:'搭配美国事件牌，只取行动点，不触发对方事件。',
  43:'这张非计分牌可以公开取回手中，不会立即触发。',
  67:'从苏联手里抽到一张牌。可以打出，也能退还后使用本牌的行动点。',
  77:'换牌时可以弃掉任意数量的手牌，稍后按弃牌张数补抽。',
  85:'从弃牌堆选的事件会立即执行，不能留到以后。',
  98:'本回合美国手牌公开。苏联现在可以指定一张弃掉。',
  108:'选中的牌将公开弃置，牌上事件不会触发。'
}
const responseRule={
  16:'可以清除美国影响力，也可以增加苏联影响力。这次演示后者。',
  26:'苏联展示手牌后，美国还能使用这张牌的 1 点行动力。',
  46:'这张牌允许直接设定危机等级。数字越大，距离核战争越远。',
  53:'这两种放置方式互斥。集中投入可以更快取得南非的控制权。',
  57:'危机等级调整后，还能免费执行一次 4 点行动。',
  62:'美国展示手牌后，苏联还可执行一次 1 点行动。',
  94:'禁令只限制用行动点放置影响力，不能阻止事件直接加点。',
  96:'这次免费行动只允许政变或调整阵营，目标限欧洲。',
  100:'苏联当前领先，送出 6 分仍能获胜。提前结束可跳过最终计分。'
}
const startGuide=[
  {kind:'intro',title:'看懂一张牌如何改变局势',
    text:'你会在预设局面中扮演一方，先选手牌，再看事件或计分的结果。每张牌都从独立局面开始。',
    win:'实战中，领先 20 分或在欧洲计分时控制欧洲就能赢。引发核战会输。若未提前结束，第 10 回合后比较最终分数。',
    goal:'先用亚洲计分牌看一次得分变化。顶部可按牌号跳转，陪练会示范后续选择，掷骰结果固定。'},
  {kind:'tour',title:'阵营和分数',focus:'.ts-track',text:'红方是苏联，蓝方是美国。「我」标出你的座位。胜利点也叫 VP，双方得分相互抵消。'},
  {kind:'tour',title:'得分从哪里来',focus:'.ts-areas',text:'各国分属不同地区。控制更多国家和重要的战场国，有助于在地区计分时领先。'},
  {kind:'tour',title:'行动提示',focus:'.ts-turn-info',text:'这里显示谁在行动，遇到事件选择时还会提示需要做什么。'},
  {kind:'tour',title:'自己的手牌',focus:'.ts-fan',text:'牌角的数字是行动点。标「计」的牌需要打出来结算，不能留到回合结束。'}
]
// Direct the first decision of multi-part events on the same board and
// menus used in play. The rest of the example follows a reproducible line.
const places={
  6:'afghanistan',7:'canada',14:'eastgermany',19:'france',22:'romania',23:'canada',24:'india',
  28:'france',29:'eastgermany',30:'morocco',33:'france',36:'mexico',47:'mexico',56:'iran',
  63:'morocco',66:'guatemala',70:'mexico',74:'cuba',75:'mexico',87:'canada',88:'egypt',
  99:'canada',102:'iran',104:'canada',105:'norway',107:'nicaragua'
}
const responses={
  16:['add','选择增加影响力，留意每个国家的上限。'],
  26:['influence','选择放置影响力，陪练将示范使用这 1 点。'],
  46:[4,'点 4 调整核危机等级，注意同时获得的军事行动点。'],
  53:['all','选「南非增加 2 点」，把影响力集中在南非。'],
  57:['influence','选择放置影响力，陪练会用完这次免费行动点。'],
  62:['influence','选择放置影响力，陪练会使用事件给予的行动点。'],
  94:['eu','点欧洲，限制苏联本回合在欧洲用行动点增加影响力。'],
  96:['coup','选择政变，观察陪练在欧洲进行一次政变。'],
  100:['end','点「送出 6 分，立即结算」，确认前先看当前领先幅度。']
}
const otherCards={32:4,43:34,67:12,77:15,85:34,98:31,108:19}
function decision(id){
  const place=places[id],card=otherCards[id]
  const [value,text]=responses[id]||[place||card]
  if(value==null)return []
  const choose=(doc,r)=>r.view.options.findIndex(o=>o.value===value)
  const send={submit:true,command:{value},target:(doc,r)=>doc.querySelector('dialog[open] [data-commit="'+choose(doc,r)+'"]')}
  if(place){
    const target='[data-place="'+place+'"]'
    return [{target,enter(doc){doc.querySelector(target).focus({preventScroll:true})},
      rule:placeRule[id],text:'在地图上点「'+countries[place].name+'」。'},
      {...send,rule:'国家面板列出双方当前点数。确认后，陪练会演示剩余选择。',text:'核对国家名，点高亮按钮确认。'}]
  }
  if(card){
    const sel='[data-card="'+card+'"]'
    return [{target:'.ts-commands '+sel+', .ts-fan '+sel,rule:cardRule[id],text:'选择《'+cards[card].name+'》。'},
      {...send,rule:'现在按前一张牌的事件处理所选牌，后续选择会由陪练示范。',text:'点高亮按钮确认用牌。'}]
  }
  const option=(doc,r)=>doc.querySelector('.ts-commands [data-select="'+choose(doc,r)+'"]')
  if(value==='end')return [{target:option,rule:responseRule[id],text},{...send,rule:'确认后直接比较分数，不再结算六大地区。',text:'确认提前结束。'}]
  return [{...send,rule:responseRule[id],text,target:option}]
}
function chapter(c){
  const id=c.id,p=c.side??0
  const extra=decision(id)
  return {
    title:'#'+id+'　'+c.name,
    start(){
      const s=deal(id,p)
      return {s,read:s.receiptNumber||0}
    },
    room({s,read}){
      return {game:'twilight',id:'CARD'+id,createdAt:1,players:['苏联','美国'],seat:p,
        status:s.result?'finished':'playing',result:s.result,view:view(s,p),logs:logs(s,p),tutorialRead:read}
    },
    play({s,read},action){
      const next=move(s,p,action)
      if(extra.length&&action.value===valueFor(c))return {s:next,read}
      return {s:settle(next,id,read),read}
    },
    steps:[
      ...id===1?startGuide:[],
      {rule:'你代表'+(p?'美国':'苏联')+'。'+(c.scoring?'计分牌看当前地区的控制情况，打出后立即算分。':
          id===6?'中国牌由一方持有，用完后转交对方。':id===103?'双方在行动轮前各选一张头条，随后揭晓并处理事件。':
          c.side==null?'红蓝各半的牌是中立事件，双方都能发动。':'这是己方事件。选中手牌可以先看效果，再决定怎么使用。'),
        text:'点手牌《'+c.name+'》。',target:'.ts-fan [data-card="'+id+'"]'},
      {rule:concepts[id]||(c.scoring?(id===38?'东南亚单独计分。泰国值 2 分，其他东南亚国家各值 1 分。':'先看双方达到的计分等级，再加战场国和邻接奖励。双方分数之差就是净得分。'):c.text),
        text:id===6?'点「放置影响力」。':id===103?'点「作为头条公开」。':c.scoring?'看牌面预估，点「立即计分」。':'点「执行事件」。',
        context:c.scoring?'.ts-outlook':'.ts-detailcard p:last-of-type',
        target:(doc,room)=>doc.querySelector(id===6?'[data-operation=influence]':
          'dialog [data-commit="'+room.view.options.findIndex(o=>o.value===valueFor(c))+'"]'),submit:true},
      ...extra,
      {rule:c.scoring?'结算列出了双方的地区得分和净变化，分数相同时抵消。':
        id===106?'牌已移出。若危机等级一直停在 2，不会重复触发；再次降到 2 才可能触发。':
        id===6?'行动点全用在亚洲，本次实际放了 5 点。':'结算列出本次实际变化。持续效果也可能要等后续行动满足条件才触发。',
        text:'读完结算，点下方确认按钮。',target:'[data-ack]',context:'.ts-report-lines'},
      {text:id===103?'苏联头条被取消。此牌用于行动轮时，效果有所不同。':id===6?'中国牌背面朝上转交对方，下回合翻回正面。':c.star?'本次事件已执行，带星号的牌移出游戏。已生效的持续效果按牌面条件结束。':c.scoring?'计分已结算。计分牌必须在本回合打出，不能留到下一回合。':'本次演练已结束。普通事件牌通常进入弃牌堆，洗回牌库后可能再次抽到。',focus:'.ts-prompt'}
    ],
    example:[actionFor(c),...extra.filter(s=>s.submit).map(s=>s.command)]
  }
}
export const chapters=Object.values(cards).map(chapter)
