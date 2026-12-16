// __TITLE__ · Same table, same rules. The teacher supplies only the deal,
// highlighted controls and scripted opponent moves.
import {create,play,view,logs} from '../games/__ID__.mjs'
const playCard=(card,text)=>({target:'[data-card="'+card+'"]',text,submit:true})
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
    playCard(1,'你是 1 号位。首轮只值 1 枚星标，点手牌中的 1，留住大牌。'),
    watch('上方显示你刚打出的牌。对手跟出 2 拿下首轮，然后换他先手，打出 3。',2,3),
    playCard(3,'对方已有 1 枚星标。这轮值 2 枚，点 3 追平对方牌面。'),
    watch('并列最高时两人都得全额奖励。现在比分为 2 比 3，换你先手。'),
    playCard(5,'现在点 5，把 6 留到最后一轮。每张牌只能用一次。'),
    watch('对手会跟出 4，本轮的 3 枚星标归你。随后对手在末轮先打出 6。',4,6),
    playCard(6,'比分变成 5 比 3。点最后的 6，与对手并列拿到 4 枚星标。'),
    watch('你以 9 比 7 获胜。总分相同则并列获胜。')
  ]
}]
