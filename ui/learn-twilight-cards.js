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
const note={6:'中国牌没有事件。点「放置影响力」，示范将全部行动点投入亚洲并使用额外一点。',
  21:'马歇尔计划已触发。点「执行事件」，北约的前置条件已满足。',
  80:'本局苏联在太空竞赛落后。点「执行事件」，观察两次前进的奖励差异。',
  85:'美国在太空竞赛领先。执行事件，从弃牌堆再次触发一张牌。',
  100:'核危机已到 2 级。执行事件，观察在让出 6 分后结束游戏的结果。',
  101:'教皇事件已经生效。点「执行事件」，观察波兰的变化。',
  103:'这次是头条阶段。点「作为头条公开」，查看苏联头条怎样被取消。',
  106:'美国已控制加拿大。执行事件后本牌移出牌库，触发条件和持续效果仍然保留。'}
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
      text:'按行动区的要求，在地图上点「'+countries[place].name+'」。'},
      {...send,text:'查看当前影响力，点高亮按钮确认。剩余选择由陪练示范。'}]
  }
  if(card){
    const sel='[data-card="'+card+'"]'
    return [{target:'.ts-commands '+sel+', .ts-fan '+sel,text:'选择《'+cards[card].name+'》，查看它在这次事件中的用途。'},
      {...send,text:'点高亮按钮确认用牌。若有后续选择，陪练会完成示范。'}]
  }
  const option=(doc,r)=>doc.querySelector('.ts-commands [data-select="'+choose(doc,r)+'"]')
  if(value==='end')return [{target:option,text},{...send,text:'确认提前结束，跳过最终计分。'}]
  return [{...send,text,target:option}]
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
      {text:'你执'+(p?'美国':'苏联')+'。点手牌《'+c.name+'》，查看牌面和当前可用方式。',target:'.ts-fan [data-card="'+id+'"]'},
      {text:note[id]||(extra.length?'读完牌面后点「执行事件」，再按提示完成事件中的选择。':c.scoring?'对照牌面上的当前局面，点「立即计分」，查看实际净得分。':
        '读完牌面后点「执行事件」。后续选择由陪练示范，骰点采用固定示例。'),
        target:(doc,room)=>doc.querySelector(id===6?'[data-operation=influence]':
          'dialog [data-commit="'+room.view.options.findIndex(o=>o.value===valueFor(c))+'"]'),submit:true},
      ...extra,
      {text:'查看实际结算。除了即时变化，还要留意牌面上的生效条件和持续时间。读完后点击结算下方的确认按钮。',target:'[data-ack]'},
      {text:id===103?'苏联头条被取消。此牌用于行动轮时，效果有所不同。':id===6?'中国牌背面朝上转交对方，下回合翻回正面。':c.star?'本次事件已执行，带星号的牌移出游戏。已生效的持续效果按牌面条件结束。':c.scoring?'计分已结算。计分牌必须在本回合打出，不能留到下一回合。':'本次演练已结束。普通事件牌通常进入弃牌堆，洗回牌库后可能再次抽到。',focus:'.ts-prompt'}
    ],
    example:[actionFor(c),...extra.filter(s=>s.submit).map(s=>s.command)]
  }
}
export const chapters=Object.values(cards).map(chapter)
