import {updateFeed,replayFeed} from './action-feed.js'

function describe(receipt,room){
  return {
    title:'打出 '+receipt.card+' 点',
    context:'第 '+receipt.round+' 轮',
    effects:room.logs.slice(receipt.from+1,receipt.until),
    steps:[] // The title already describes the first log entry.
  }
}
export function renderTable(root,room,send){
  const {view:v,seat,result}=room
  const canPlay=!result&&v.turn===seat
  const status=result?result.reason:canPlay?'轮到你了，选择一张牌':'等待 '+room.players[v.turn]+' 出牌'
  root.innerHTML=`
    <section class="signal-__ID__">
      <style>
        .signal-__ID__{width:min(94%,780px);margin:4vh auto;padding:18px;border-radius:18px;background:#182939;color:#f7eecd}
        .signal-__ID__ .crew{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
        .signal-__ID__ article{display:grid;gap:5px;overflow-wrap:anywhere;background:#0f1e2a;padding:12px;border-radius:10px}
        .signal-__ID__ article.active{box-shadow:inset 0 0 0 2px #fad374}
        .signal-__ID__ strong{font-size:1.35rem;color:#ffda78}
        .signal-__ID__ .hand{display:flex;gap:8px;margin:14px 0}
        .signal-__ID__ .hand button{width:min(21%,90px);aspect-ratio:3/4;background:#fdf1cd;font:bold 2rem Georgia;color:#1e3448;border-radius:8px}
        .signal-__ID__ .hand button:disabled{opacity:.6}
        .signal-__ID__ .hand button:enabled:hover{background:#ffd66c}
        .signal-__ID__ summary{cursor:pointer;padding:12px 0}
      </style>
      <p>第 ${v.round} / ${v.rounds} 轮　·　本轮最高牌得 ${v.round} 枚星标</p>
      <h2 role="status"></h2>
      <div class="crew"></div>
      <h3>我的手牌</h3><div class="hand"></div>
      <p role="alert"></p>
      <button type="button" class="btn outline replay">回看行动</button>
      <details><summary>行动记录（${room.logs.length}）</summary><ol></ol></details>
    </section>`
  const one=selector=>root.querySelector(selector)
  const heading=one('h2'),hand=one('.hand'),error=one('[role=alert]')
  const enable=()=>{for(const b of hand.children)b.disabled=!canPlay}
  v.players.forEach((p,i)=>{
    const panel=root.ownerDocument.createElement('article')
    if(!result&&v.turn===i)panel.className='active'
    panel.innerHTML='<b></b><strong>★ '+p.score+'</strong><span>出牌 '+(p.played??'—')+'　余 '+p.count+'</span>'
    panel.querySelector('b').textContent=(i+1)+' · '+room.players[i]+(i===seat?'（我）':'')
    one('.crew').append(panel)
  })
  for(const card of v.hand){
    const b=root.ownerDocument.createElement('button')
    b.type='button'
    b.dataset.card=card
    b.textContent=card
    b.disabled=true
    b.onclick=async()=>{
      for(const item of hand.children)item.disabled=true
      error.textContent=''
      try{await send({serial:v.serial,card})}
      catch(e){error.textContent=e.message;enable()}
    }
    hand.append(b)
  }
  for(const line of room.logs){
    const li=root.ownerDocument.createElement('li')
    li.textContent=line
    one('ol').append(li)
  }
  const replay=one('.replay')
  replay.disabled=!v.receipts.length
  replay.onclick=()=>replayFeed(room,describe)
  heading.textContent='正在结算…'
  updateFeed({room,describe,onReady(){
    heading.textContent=status
    enable()
  }})
}
