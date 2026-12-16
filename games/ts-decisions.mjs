import {countries} from './ts-map.mjs'

// Public receipts index only already-public log lines. Never put a hand,
// an unchosen headline or a random card awaiting a decision in a receipt.
export function beginReceipt(s,kind,card,actor) {
  endReceipt(s)
  s.resolving={kind,card,actor,turn:s.turn,ar:s.ar,from:s.log.length,
    vp:s.vp,defcon:s.defcon,mil:[...s.mil],space:[...s.space]}
}
export function endReceipt(s) {
  if(!s.resolving)return
  const record={...s.resolving,until:s.log.length,afterVP:s.vp,afterDefcon:s.defcon,
    afterMil:[...s.mil],afterSpace:[...s.space],number:s.receiptNumber=(s.receiptNumber||0)+1}
  ;(s.receipts??=[]).push(record)
  if(s.receipts.length>32)s.receipts.shift()
  delete s.resolving
}

// Price each successive point on the new balance. Breaking control may make
// subsequent points cheaper. A multi-point action is still rechecked step by step.
export function influenceOffer(s,e,id,budget) {
  const seat=e.p, china=id==='china'
  const start=china?s.chinaPoints:s.inf[id][seat]
  const costs=[]
  let spent=0
  for(let n=0;n<budget;n++){
    if(china&&n+start>=3)break
    const doubled=!china&&s.inf[id][1-seat]-start-n>=countries[id].stability
    spent+=doubled?2:1
    if(spent>budget)break
    costs.push(spent)
  }
  return {seat,start,delta:1,max:costs.length,costs}
}

export function offer(s,e,o) {
  if(!o?.country)return
  const id=o.country
  if(o.allocation)return o.allocation
  if(e.type==='setup')return {seat:e.p,start:s.inf[id][e.p],delta:1,max:e.left}
  if(e.type!=='event')return
  if(e.id===33&&!e.placing)return {seat:0,start:s.inf[id][0],delta:-1,max:Math.min(4-e.taken,s.inf[id][0])}
  if(!e.allocation)return
  const {seat,delta,left,cap}=e.allocation
  const start=s.inf[id][seat]
  const used=e.used?.[id]??(e.picks??e.latePicks??[]).filter(k=>k===id).length
  const max=Math.min(left,cap-used,delta<0?Math.ceil(start/-delta):Infinity)
  return {seat,start,delta,max}
}

// Undo only a deterministic batch inside the same unresolved choice. Crossing
// a card boundary, a roll, hidden information or a player handoff is irreversible.
export function rememberPlacement(prev,s,p,o,count){
  delete s.undo
  const e=prev.queue[0],next=s.queue[0]
  if(!o?.country||!offer(prev,e,o)||!next||s.wait?.seat!==p||next.type!==e.type||
    next.id!==e.id||s.active!==prev.active||s.ar!==prev.ar||s.turn!==prev.turn||
    !!next.placing!==!!e.placing||e.type==='ops'&&next.mode!=='influence')return
  const name=o.country==='china'?'中国内战':countries[o.country].name
  s.undo={p,label:'撤回上次分配 · '+name+' × '+count,step:e,wait:prev.wait,
    length:prev.log.length,inf:prev.inf,china:prev.china,chinaPoints:prev.chinaPoints,chinaUp:prev.chinaUp}
}
export function restorePlacement(s,p) {
  const u=s.undo
  if(!u||u.p!==p||s.wait?.seat!==p)throw Error('当前不能撤回')
  s.queue[0]=u.step
  s.wait=u.wait
  s.log.length=u.length
  for(const key of ['inf','china','chinaPoints','chinaUp'])s[key]=u[key]
  delete s.undo
}
