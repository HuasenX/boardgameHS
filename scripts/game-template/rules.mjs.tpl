// __TITLE__ · 替换此示范玩法，保留与房间服务约定的接口。
export const maxPlayers=4
export const rules=[
  '目标｜四轮后星标最多的玩家获胜，平分并列。',
  '发牌｜每人从自己的 1–6 点牌中随机抽取四张。手牌只有自己可见。',
  '行动｜每轮每人公开打出一张牌。点数最高的玩家各得等于轮数的星标。',
  '轮序｜第一轮从 1 号位开始，以后每轮的起始玩家顺移一席。'
].join('\n')
const rounds=4
const seatName=i=>(i+1)+' 号位'
const leaders=values=>values.flatMap((v,i)=>v===Math.max(...values)?[i]:[])
const together=seats=>seats.map(seatName).join('、')

function deal(){
  const pool=[1,2,3,4,5,6],hand=[]
  while(hand.length<rounds)hand.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0])
  return hand.sort((a,b)=>a-b)
}
export function create({playerCount=2}={}){
  if(!Number.isInteger(playerCount)||playerCount<2||playerCount>maxPlayers)throw Error('需要 2–4 人')
  return {
    turn:0,round:1,serial:0,result:null,logs:[],receipts:[],
    players:Array.from({length:playerCount},()=>({hand:deal(),score:0,played:null}))
  }
}
export const result=s=>s.result
export const logs=s=>s.logs.slice()

// Explicit projection keeps new private fields server-side by default.
export function view(s,seat){
  const hand=s.players[seat].hand.slice()
  return {
    serial:s.serial,turn:s.turn,round:s.round,rounds,hand,
    legal:s.turn===seat?hand.slice():[],
    players:s.players.map(p=>({score:p.score,played:p.played,count:p.hand.length})),
    receipts:s.receipts.map(item=>({...item}))
  }
}

export function play(state,seat,action){
  if(state.result||seat!==state.turn)throw Error('现在不能行动')
  if(action?.serial!==state.serial)throw Error('局面已变化，请重新选择')
  const index=state.players[seat].hand.indexOf(action.card)
  if(index<0)throw Error('请选择自己手中的牌')
  const s=structuredClone(state)
  const player=s.players[seat],count=s.players.length
  const receipt={number:++s.serial,actor:seat,kind:'signal',round:s.round,from:s.logs.length}
  player.played=player.hand.splice(index,1)[0]
  receipt.card=player.played
  s.logs.push(seatName(seat)+' 打出 '+player.played+' 点')
  if(s.serial%count){
    s.turn=(seat+1)%count
  }else{
    const best=leaders(s.players.map(p=>p.played))
    for(const i of best)s.players[i].score+=s.round
    s.logs.push('第 '+s.round+' 轮结算 · '+together(best)+' 获得 '+s.round+' 枚星标')
    if(s.round===rounds){
      const winners=leaders(s.players.map(p=>p.score))
      const reason=together(winners)+' 以 '+s.players[winners[0]].score+' 枚星标'+(winners.length>1?'并列获胜':'获胜')
      s.result={winner:winners.length===1?winners[0]:null,winners,reason}
      s.logs.push(reason)
      s.turn=null
    }else{
      for(const p of s.players)p.played=null
      s.turn=s.round%count
      s.round++
    }
  }
  receipt.until=s.logs.length
  s.receipts.push(receipt)
  return s
}

export function bot(s,seat){
  if(s.turn!==seat||s.result)return null
  const v=view(s,seat)
  const highest=Math.max(0,...v.players.map(p=>p.played??0))
  // Save high cards for later unless this is the last round.
  const card=v.round===rounds?v.hand.at(-1):v.hand.find(n=>n>=highest)??v.hand[0]
  return {serial:v.serial,card}
}
