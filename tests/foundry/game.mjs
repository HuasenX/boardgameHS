// Independent economic game for local multiplayer integration tests.
export const maxPlayers=4
const rounds=6
export const rules=[
  '目标｜每位船主带着 1 份木料和 1 份陶土出发，六轮后声望最高者获胜。最高分相同则并列。',
  '轮序｜每轮每人行动一次，从起点泊位按编号顺序轮流行动。第一轮从 1 号开始，此后每轮起点顺移一席。',
  '采集｜单数轮涨潮可取 3 木或 2 土，双数轮退潮可取 2 木或 3 土。也可随时换取 1 木和 1 土。',
  '交货｜向栈桥交 2 木或向陶窑交 2 土，可得 4 分。向船队各交 2 份，可得 10 分。另加订单上标明的急需奖励。',
  '急需｜每份订单起始奖励 1 分，交货后立即归零，当轮仍可再次交货。整轮无人交货的订单下轮奖励加 1，最多 3 分。',
  '结算｜第六轮结束，每 2 份剩余材料再得 1 分，木料和陶土可以合计。'
].join('\n')

export function create({playerCount=2}={}){
  if(!Number.isInteger(playerCount)||playerCount<2||playerCount>maxPlayers)throw Error('需要 2 至 4 位船主')
  return {
    serial:0,round:1,turn:0,logs:[],result:null,
    crews:Array.from({length:playerCount},()=>({wood:1,clay:1,score:0})),
    bonus:[1,1,1],visited:[false,false,false]
  }
}
export const result=s=>s.result
export const logs=s=>s.logs.slice()

function choices(s){
  const rising=s.round%2===1
  return [
    ['timber','漂木滩',rising?3:2,0,0],
    ['clay','红泥湾',0,rising?2:3,0],
    ['both','浮市',1,1,0],
    ['pier','修缮栈桥',-2,0,4],
    ['kiln','陶窑开工',0,-2,4],
    ['fleet','船队补给',-2,-2,10]
  ].map(([value,name,wood,clay,base],i)=>{
    const dock=i-3
    const bonus=s.bonus[dock]??0
    return {value,name,wood,clay,dock,base,bonus,points:base+bonus}
  })
}
const allowed=(crew,item)=>crew.wood+item.wood>=0&&crew.clay+item.clay>=0
export function view(s,seat){
  if(!Number.isInteger(seat)||!s.crews[seat])throw Error('座位无效')
  const offers=choices(s)
  const legal=!s.result&&s.turn===seat?offers.filter(item=>allowed(s.crews[seat],item)).map(item=>item.value):[]
  return {turn:s.turn,serial:s.serial,round:s.round,rounds,crews:structuredClone(s.crews),offers,legal}
}
function logEntry(s,item){
  const sign=n=>n>0?'+'+n:String(n)
  const changes=[item.wood&&'木料 '+sign(item.wood),item.clay&&'陶土 '+sign(item.clay),
    item.points&&'声望 +'+item.points].filter(Boolean)
  return '第 '+s.round+' 轮 · '+(s.turn+1)+' 号 · '+item.name+'　'+changes.join('，')
}
const salvage=crew=>Math.floor((crew.wood+crew.clay)/2)
function finish(s){
  s.turn=null
  s.crews.forEach((crew,i)=>{
    const extra=salvage(crew)
    crew.score+=extra
    s.logs.push('结算 · '+(i+1)+' 号余料 +'+extra+'，共 '+crew.score+' 分')
  })
  const high=Math.max(...s.crews.map(c=>c.score))
  const winners=s.crews.flatMap((c,i)=>c.score===high?[i]:[])
  const reason=winners.map(i=>(i+1)+' 号').join('、')+'以 '+high+' 分'+(winners.length>1?'并列第一':'获胜')
  s.result={winner:winners.length===1?winners[0]:null,winners,reason}
  s.logs.push(reason)
}

export function play(state,seat,action){
  if(state.result)throw Error('航季已结束')
  if(seat!==state.turn)throw Error('还没有轮到你')
  if(action?.serial!==state.serial)throw Error('港口状态已更新，请重新选择')
  const item=choices(state).find(o=>o.value===action.value)
  if(!item||!allowed(state.crews[seat],item))throw Error('请选择可用行动')
  const s=structuredClone(state)
  s.logs.push(logEntry(state,item))
  const crew=s.crews[seat]
  crew.wood+=item.wood
  crew.clay+=item.clay
  crew.score+=item.points
  if(item.dock>=0){
    s.bonus[item.dock]=0
    s.visited[item.dock]=true
  }
  s.serial++
  const count=s.crews.length
  if(s.serial%count!==0){
    s.turn=(seat+1)%count
  }else if(s.round===rounds){
    finish(s)
  }else{
    s.bonus=s.bonus.map((value,i)=>s.visited[i]?0:Math.min(3,value+1))
    s.visited.fill(false)
    s.turn=s.round%count
    s.round++
  }
  return s
}

// Forecast a single follow-up delivery at today's quoted prices. A sale
// depletes its own bonus; other crews can still change prices before then.
export function bot(s,seat){
  if(s.result||s.turn!==seat)return null
  const crew=s.crews[seat],offers=choices(s)
  let best=-Infinity,choice
  for(const item of offers){
    if(!allowed(crew,item))continue
    const next={wood:crew.wood+item.wood,clay:crew.clay+item.clay}
    let value=item.points+salvage(next)
    if(s.round<rounds){
      const follow=Math.max(0,...offers.filter(o=>o.dock>=0&&allowed(next,o))
        .map(o=>o.base+(item.dock===o.dock?0:o.bonus)))
      value=item.points+.84*follow+.4*(next.wood+next.clay)
    }
    if(value>best){best=value;choice=item.value}
  }
  return {serial:s.serial,value:choice}
}
