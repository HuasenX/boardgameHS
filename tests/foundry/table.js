const esc=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const harbour=`<svg viewBox="0 0 310 105" aria-hidden="true" class="tf-sea">
  <circle cx="185" cy="50" r="37" fill="#ffcc81"/>
  <path fill="#2d808c" d="M0 94L55 69l40 15 58-22 50 15 43-24 64 20v32H0Z"/>
  <path fill="#104158" d="M0 96Q45 85 79 90T162 86 245 74L310 67V105H0Z"/>
  <path fill="#fcf1d1" d="M231 77l5-45h13l5 41zm5-48V18h13v11z"/>
  <path fill="#e67244" d="M232 67l1-11 19-7 1 10zm3-21 1-10 13-4 1 8zm-4-28 12-10 11 10zm-1 10h25v5h-25z"/>
  <path fill="#1a4b5b" d="M240 20h5v8h-5zm0 47h6v10h-6z"/>
  <path fill="#f2bc71" d="M86 77l26-44v44z"/><path fill="#fff6dc" d="M115 77V28l21 49zM75 81h69l-10 12H88Z"/>
  <g fill="none" stroke="#82c9c6" stroke-linecap="round" stroke-width="2"><path d="M61 94h49m8 0h40m15 0h35m7-7h43M79 101h52m38 0h54M147 89h47"/><path d="M33 37q5-3 10 3 5-8 12-6m3-10q4-4 8 2 5-6 9-5"/></g>
</svg>`

function choice(o,legal,crew){
  const sale=o.dock>=0
  const available=legal.includes(o.value)
  const missing=[o.wood+crew.wood<0&&(-o.wood-crew.wood)+' 木',o.clay+crew.clay<0&&(-o.clay-crew.clay)+' 土'].filter(Boolean)
  const materials=[o.wood&&Math.abs(o.wood)+' 木',o.clay&&Math.abs(o.clay)+' 土'].filter(Boolean)
  return `<button type="button" class="tf-offer ${sale?'tf-sale':''}" ${available?'':'disabled'} data-foundry-action="${o.value}">
    <b>${o.name}</b><strong>${sale?'+'+o.points+' 分':materials.join(' ＋ ')}</strong>
    <span>${sale?'交 '+materials.join('、'):'采集入库'}</span>
    ${sale?`<small>${missing.length?'还缺 '+missing.join('、'):o.bonus?'含急需 +'+o.bonus+' 分':'基础报价'}</small>`:''}
  </button>`
}

export function renderTable(root,room,send){
  const v=room.view,end=room.result,seat=room.seat,crew=v.crews[seat],mine=!end&&v.turn===seat
  const players=room.players.map(esc)
  const status=end?esc(end.reason):mine?'轮到你了，选择一项行动':'等待 '+players[v.turn]+' 行动'
  const ranking=v.crews.map((c,i)=>`<div class="tf-crew ${!end&&i===v.turn?'tf-active':''}">
    <span><b>${i+1} 号</b> ${i===seat?'你':players[i]}</span>
    <div><span>木 ${c.wood}　土 ${c.clay}</span><strong>${c.score} 分</strong></div>
  </div>`).join('')
  const orders=(offers)=>offers.map(o=>choice(o,end?[]:v.legal,crew)).join('')
  const latest=room.logs.at(-1)
  root.innerHTML=`<section class="tf-port" aria-label="潮汐工坊">
    <div class="tf-header">${harbour}
      <div>第 ${v.round} / ${v.rounds} 轮　·　${end?'封港':v.round%2?'涨潮 · 木料丰收':'退潮 · 陶土丰收'}</div>
      <h2 role="status">${status}</h2>
    </div>
    <div class="tf-crews">${ranking}</div>
    ${end?'':`<div class="tf-prompt">我的仓库 <strong>木料 ${crew.wood}　陶土 ${crew.clay}</strong></div>
      <div class="tf-grid">${orders(v.offers.slice(0,3))}</div>
      <div class="tf-prompt">港口订单 <span>交货后急需奖励归零</span></div>
      <div class="tf-grid">${orders(v.offers.slice(3))}</div>`}
    <p class="tf-error" role="alert" hidden></p>
    <details ${end?'open':''}><summary>航海日志　${latest?esc(latest):'等待首次行动'}</summary>
    <ol reversed>${room.logs.slice().reverse().map(line=>'<li>'+esc(line)+'</li>').join('')}</ol></details>
  </section>`
  const table=root.firstElementChild,error=table.querySelector('.tf-error')
  const buttons=[...table.querySelectorAll('button:enabled')]
  for(const button of buttons)button.onclick=async()=>{
    buttons.forEach(b=>b.disabled=true)
    error.hidden=true
    try{await send({serial:v.serial,value:button.dataset.foundryAction})}
    catch(e){
      error.textContent=e.message||'提交失败，请刷新重试'
      error.hidden=false
      buttons.forEach(b=>b.disabled=false)
    }
  }
}
