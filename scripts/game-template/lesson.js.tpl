// __TITLE__ · Same table, same rules. The teacher supplies only the deal,
// highlighted controls and scripted opponent moves.
import {create,play,view,logs} from '../games/__ID__.mjs'
const playCard=(card,rule,text)=>({rule,target:'[data-card="'+card+'"]',text,submit:true})
const watch=(text,...cards)=>({text,focus:'.crew',advance:cards.length?s=>
  cards.reduce((t,card)=>play(t,1,{serial:t.serial,card}),s):undefined})
export const chapters=[{
  title:'四轮出牌，争夺星标',
  start(){
    const s=create()
    s.players[0].hand=[1,3,5,6]
    s.players[1].hand=[2,3,4,6]
    return s
  },
  room(s){
    return {game:'__ID__',id:'GUIDE',createdAt:1,seat:0,players:['学员','陪练'],
      view:view(s,0),result:s.result,status:s.result?'finished':'playing',logs:logs(s)}
  },
  play:(s,action)=>play(s,0,action),
  steps:[
    {kind:'intro',title:'用四张牌赢得星标',text:'你是 1 号位。每轮每人出一张牌，比大小。四轮的奖励依次为 1、2、3、4 枚星标。',
      win:'每轮最大的牌拿走奖励，并列时各得全额。四轮后星标最多的人获胜，同分并列。',
      goal:'前两轮保留大牌，试试在后两轮反超。'},
    {kind:'tour',title:'轮次与行动',focus:'h2',text:'这里显示当前轮次和轮到谁出牌。每轮先手轮换。'},
    {kind:'tour',title:'双方的比分',focus:'.crew',text:'看每人手上的星标和本轮打出的牌。这里可以比较领先差距。'},
    {kind:'tour',title:'我的手牌',focus:'.hand',text:'点一张牌就会打出。每张牌只能用一次。'},
    {kind:'tour',title:'行动记录',focus:'details summary',text:'对局时可展开查看出牌顺序和分数变化。'},
    playCard(1,'首轮只值 1 枚星标。用最小的牌可以留住大牌。','点手牌中的 1。'),
    watch('上方显示你刚打出的牌。陪练将跟出 2 拿下首轮，然后换他先手，打出 3。',2,3),
    playCard(3,'对方已有 1 枚星标。这轮值 2 枚，并列也能拿到全部奖励。','点 3，追平对方的牌面。'),
    watch('你们各得 2 枚星标。现在比分为 2 比 3，换你先手。'),
    playCard(5,'第三轮值 3 枚星标。用第二大的牌争取反超，还能把 6 留到末轮。','点 5。'),
    watch('对手会跟出 4，本轮的 3 枚星标归你。随后对手在末轮先打出 6。',4,6),
    playCard(6,'你以 5 比 3 领先。只要并列拿到 4 枚星标，就能守住优势。','点最后的 6。'),
    watch('你以 9 比 7 获胜。后两轮拿到 7 枚星标，弥补了首轮的失分。')
  ]
}]
