import {cards} from '../games/ts-cards.mjs'

const names=['苏联','美国']
const escape=text=>String(text??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const titles=Object.fromEntries(Object.values(cards).map(c=>[c.name,c.id]))
const labels=Object.keys(titles).sort((a,b)=>b.length-a.length)
const pattern=new RegExp('('+labels.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','g')
export function linkCards(text){
  return text.split(pattern).map((part,i)=>i%2
    ?`<button type="button" class="ts-cardlink" data-read-card="${titles[part]}">${escape(part)}</button>`
    :escape(part)).join('')
}

function standing(score){
  return score?names[Number(score>0)]+' '+Math.abs(score)+' VP':'平分'
}
function cardFace(c){
  if(!c)return ''
  return `<section class="ts-play-face ts-f${c.side}">
    ${c.id<=103?`<img alt="" src="/art/ts/${c.id}.webp">`:''}
    <div><b><span class="ts-ops">${c.scoring?'计':c.ops}</span>${escape(c.name)}${c.star?'*':''}</b>
      <small>#${c.id} · ${c.scoring?'区域计分':names[c.side]||'双方'}${c.scoring?'':'事件'}</small></div>
    <p>${escape(c.text)}</p></section>`
}

function reportHTML(room,r){
  const turn=r.kind==='turn'
  const title=turn?'第 '+r.turn+' 回合结算':
    names[r.actor]+(r.kind==='headline'?' · 头条结算':' · 行动 '+r.ar+' 结算')
  const mode=({score:'区域计分',event:'执行事件',before:'对方事件先行',after:'行动点先行',ops:'使用行动点，未执行牌面事件',space:'太空竞赛，未执行牌面事件',trap:'弃牌脱困'})[r.mode]
  const changes=[]
  if(turn||r.vp!==r.afterVP)changes.push(standing(r.vp)+' → '+standing(r.afterVP))
  if(r.defcon!==r.afterDefcon)changes.push('DEFCON '+r.defcon+' → '+r.afterDefcon)
  if(turn)changes.push(...names.map((name,p)=>name+'军事行动 '+r.mil[p]+' / '+r.defcon+
    (r.mil[p]<r.defcon?'　−'+(r.defcon-r.mil[p])+' VP':'　达标')))
  const entries=room.logs.slice(r.from,r.until).filter(line=>!/^结算《/.test(line))
  const dice=/(政变结果|掷骰|掷出|调整阵营|政变 ·|战争 ·|掷出|峰会 ·|奥运会 ·)/
  const final=room.result&&r.number===room.view.receipts.at(-1)?.number
  return `<div class="ts-receipt">
    <h2>${title}</h2>
    ${mode?'<p class="ts-how">'+mode+'</p>':''}
    ${cardFace(cards[r.card])}
    ${changes.length?`<div class="ts-result-stats">${changes.map(str=>`<b>${escape(str)}</b>`).join('')}</div>`:''}
    <div class="ts-report-lines">${entries.map(line=>`<div class="${dice.test(line)?'ts-roll-line':''}">${escape(line)}</div>`).join('')}</div>
    ${final?`<h3>${room.result.winner==null?'平局':room.result.winner===room.seat?'你赢了':'对手获胜'} · ${escape(room.result.reason)}</h3>`:''}
    ${turn&&!final?'<p>回合结束，军事行动与太空尝试次数重置。双方补牌并选择下一回合的头条。</p>':''}
    </div>`
}

// Confirmations are private to this seat and device. They do not hold the
// other player hostage if someone leaves a tab open or closes the browser.
export function feedback(room,local,shell,dialog,modal){
  const v=room.view,all=v.receipts||[]
  const key='ts-read:'+local.key+':'+(room.createdAt||'')
  if(local.read==null){
    try{local.read=Number(localStorage.getItem(key))||0}catch{local.read=0}
    if(!local.read && all.length>3)local.read=all.at(-1).number-1
  }
  function confirm(r){
    local.read=Math.max(local.read,r.number)
    try{localStorage.setItem(key,String(local.read))}catch{}
  }
  function live(){
    const r=v.resolving
    if(!r||!r.card||v.retract||room.status!=='playing'||dialog.open)return
    const latest=room.logs.slice(r.from)
    const roll=latest.findLastIndex(line=>/调整阵营 ·|政变 · |掷骰|掷出/.test(line))
    const token=r.from+'-'+r.card+'-'+roll
    if(local.flash===token)return
    local.flash=token
    const notice=document.createElement('div')
    notice.className='ts-flash'
    notice.setAttribute('role','status')
    notice.innerHTML=`<small>${names[r.actor]} · ${r.kind==='headline'?'头条':'出牌'} · 结算中</small>`+cardFace(cards[r.card])+
      (roll>=0?`<div class="ts-flash-roll">${latest.slice(roll,roll+5).map(escape).join('<br>')}</div>`:'')
    shell.append(notice)
    local.flashTimer=setTimeout(()=>notice.remove(),4200)
  }
  function next(){
    const pending=all.filter(r=>r.number>local.read)
    const r=pending[0]
    if(!r){live();return}
    const label=pending.length>1?'确认，查看下一项（剩余 '+(pending.length-1)+'）':r.kind==='turn'&&!room.result?'确认，进入下一回合':'确认'
    modal(reportHTML(room,r)+`<button class="ts-ack" type="button" data-ack>${label}</button>`)
    const ack=dialog.querySelector('[data-ack]')
    const accept=()=>{
      if(!dialog.open)return
      confirm(r)
      dialog.close()
      dialog.oncancel=null
      next()
    }
    ack.onclick=accept
    dialog.querySelector('[data-dismiss]').onclick=e=>{e.stopPropagation();accept()}
    dialog.oncancel=e=>{e.preventDefault();accept()}
    dialog.scrollTop=0
  }
  next()
  return n=>{
    const r=all.find(r=>r.number===n)
    if(r)modal(reportHTML(room,r))
  }
}

export function handPreview(shell,dialog,render){
  const fan=shell.querySelector('.ts-fan')
  let active,tip
  function hide(){tip?.remove();tip=active=null}
  function show(e){
    const el=e.target.closest?.('.ts-card')
    if(!el||el===active||dialog.open||e.pointerType==='touch')return
    hide()
    active=el
    tip=document.createElement('aside')
    tip.className='ts-hover-card'
    tip.setAttribute('role','tooltip')
    tip.innerHTML=render(Number(el.dataset.card))
    shell.append(tip)
    const box=el.getBoundingClientRect(),width=tip.offsetWidth
    const left=Math.max(8,Math.min(window.innerWidth-width-8,box.left+(box.width-width)/2))
    tip.style.left=left+'px'
    tip.style.top=Math.max(6,box.top-tip.offsetHeight-10)+'px'
  }
  fan.addEventListener('pointerover',show)
  fan.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))show(e)})
  fan.addEventListener('pointerout',e=>{if(!active?.contains(e.relatedTarget))hide()})
  for(const name of ['focusout','scroll','pointerdown','click','keydown'])fan.addEventListener(name,hide)
  return hide
}
