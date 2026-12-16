import {cards} from '../games/ts-cards.mjs'

const names=['苏联','美国']
const escape=text=>String(text??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const titles=Object.fromEntries(Object.values(cards).map(c=>[c.name,c.id]))
const labels=Object.keys(titles).sort((a,b)=>b.length-a.length)
const pattern=new RegExp('('+labels.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','g')
export function linkCards(text,previewOnly=false){
  return String(text??'').split(pattern).map((part,i)=>{
    if(i%2===0)return escape(part)
    const id=titles[part]
    if(previewOnly)return `<span data-preview-card="${id}" tabindex="0">${escape(part)}</span>`
    return `<button type="button" class="ts-cardlink" data-read-card="${id}">${escape(part)}</button>`
  }).join('')
}

function standing(score){
  return score?names[Number(score>0)]+' '+Math.abs(score)+' VP':'平分'
}
function cardFace(c,live=false){
  if(!c)return ''
  return `<section class="ts-play-face ts-f${c.side}">
    ${c.id<=103?`<img alt="" src="/art/ts/${c.id}.webp">`:''}
    <div><b><span class="ts-ops">${c.scoring?'计':c.ops}</span>${escape(c.name)}${c.star?'*':''}</b>
      <small>#${c.id} · ${c.scoring?'区域计分':names[c.side]||'双方'}${c.scoring?'':'事件'}</small></div>
    <p>${live?escape(c.text):linkCards(c.text,true)}</p></section>`
}

function eventChoices(choices=[]){
  const groups=[]
  for(const {seat,name,branch} of choices){
    if(branch||groups.at(-1)?.branch||groups.at(-1)?.seat!==seat)groups.push({seat,branch,places:new Set()})
    groups.at(-1).places.add(name)
  }
  return groups.map(({seat,places})=>
    `<div class="ts-stage-choice ts-f${seat}">${names[seat]}选择了 <b>${escape([...places].join('、'))}</b></div>`
  ).join('')
}

function reportHTML(room,r,actionOnly=false){
  const turn=r.kind==='turn',event=r.kind==='event'
  const title=event?names[r.actor]+'事件结算':turn?'第 '+r.turn+' 回合结算':
    names[r.actor]+(r.kind==='headline'?' · 头条结算':' · 行动 '+r.ar+' 结算')
  const mode=actionOnly?'《'+cards[r.card].name+'》 · 行动点结算':
    ({score:'区域计分',event:'执行事件',before:'对方事件先行',after:'行动点先行',ops:'使用行动点，未执行牌面事件',space:'太空竞赛，未执行牌面事件',trap:'弃牌脱困'})[r.mode]
  // Only the automatic end-of-action display can omit an acknowledged
  // event. Replaying the original receipt always shows the entire action.
  const start=actionOnly?{from:r.eventResult.until,vp:r.eventResult.afterVP,defcon:r.eventResult.afterDefcon}:r
  const changes=[]
  if(turn||start.vp!==r.afterVP)changes.push(standing(start.vp)+' → '+standing(r.afterVP))
  if(start.defcon!==r.afterDefcon)changes.push('DEFCON '+start.defcon+' → '+r.afterDefcon)
  if(turn)changes.push(...names.map((name,p)=>name+'军事行动 '+r.mil[p]+' / '+r.defcon+
    (r.mil[p]<r.defcon?'　−'+(r.defcon-r.mil[p])+' VP':'　达标')))
  const entries=room.logs.slice(start.from,r.until).filter(line=>!/^结算《/.test(line))
  if(event&&!entries.length&&!changes.length)entries.push('事件已处理，当前没有数值变化。')
  const dice=/(政变结果|掷骰|掷出|调整阵营|政变 ·|战争 ·|掷出|峰会 ·|奥运会 ·)/
  const effect=/^触发《|穿梭外交排除|台湾计作战场|成功摆脱《|未能摆脱《/
  const final=!event&&room.result&&r.number===room.view.receipts.at(-1)?.number
  return `<div class="ts-receipt${event?' ts-event-receipt':''}">
    <h2>${title}</h2>
    ${mode?'<p class="ts-how">'+linkCards(mode,true)+'</p>':''}
    ${event&&room.view.retract?'<small>仅你可见，仍可收回手牌</small>':''}
    ${actionOnly?'':cardFace(cards[r.card])+eventChoices(event?r.choices:r.eventResult?.choices)}
    ${changes.length?`<div class="ts-result-stats">${changes.map(str=>`<b>${escape(str)}</b>`).join('')}</div>`:''}
    <div class="ts-report-lines">${entries.map(line=>`<div class="${effect.test(line)?'ts-effect-line':dice.test(line)?'ts-roll-line':''}">${linkCards(line,true)}</div>`).join('')}</div>
    ${final?`<h3>${room.result.winner==null?'平局':room.result.winner===room.seat?'你赢了':'对手获胜'} · ${escape(room.result.reason)}</h3>`:''}
    ${turn&&!final?'<p>回合结束，军事行动与太空尝试次数重置。双方补牌并选择下一回合的头条。</p>':''}
    </div>`
}

// Confirmations are private to this seat and device. They do not hold the
// other player hostage if someone leaves a tab open or closes the browser.
export function feedback(room,local,shell,dialog,modal,onReady){
  const v=room.view,all=v.receipts||[]
  const key='ts-read:'+local.key+':'+(room.createdAt||'')
  const eventKey=key+':event'
  // The card may be withdrawn and played again with identical public logs.
  // Its original play serial, not the current decision serial, identifies it.
  const eventId=r=>String(r.serial??r.from)
  const stage=v.resolving?.eventResult
  if(local.read==null){
    try{local.read=Number(localStorage.getItem(key))||0}catch{local.read=0}
    try{local.eventRead=localStorage.getItem(eventKey)}catch{}
    if(!local.read && all.length>3)local.read=all.at(-1).number-1
  }
  function confirm(r){
    local.read=Math.max(local.read,r.number)
    try{localStorage.setItem(key,String(local.read))}catch{}
  }
  function live(){
    const r=v.resolving
    if(!r||!r.card||v.retract||room.status!=='playing'||dialog.open)return
    const latest=room.logs.slice(stage?.until??r.from)
    const roll=latest.findLastIndex(line=>/调整阵营 ·|政变 · |掷骰|掷出/.test(line))
    if(stage&&roll<0)return
    const token=(stage?.until??r.from)+'-'+r.card+'-'+roll
    if(local.flash===token)return
    local.flash=token
    const notice=document.createElement('div')
    notice.className='ts-flash'
    notice.setAttribute('role','status')
    notice.innerHTML=`<small>${names[r.actor]} · ${r.kind==='headline'?'头条':'出牌'} · 结算中</small>`+cardFace(cards[r.card],true)+
      (roll>=0?`<div class="ts-flash-roll">${latest.slice(roll,roll+5).map(escape).join('<br>')}</div>`:'')
    shell.append(notice)
    local.flashTimer=setTimeout(()=>notice.remove(),4200)
  }
  function review(html,label,done,event=false){
    modal(html+`<button class="ts-ack" type="button" data-ack${event?' data-event-ack':''}>${label}</button>`)
    const accept=()=>{
      if(!dialog.open)return
      dialog.close()
      dialog.oncancel=null
      done()
    }
    const ack=dialog.querySelector('[data-ack]')
    ack.onclick=accept
    dialog.querySelector('[data-dismiss]').onclick=e=>{e.stopPropagation();accept()}
    dialog.oncancel=e=>{e.preventDefault();accept()}
    dialog.scrollTop=0
  }
  function next(){
    const pending=all.filter(r=>r.number>local.read)
    const r=pending[0]
    if(r){
      const label=pending.length>1?'确认，查看下一项（剩余 '+(pending.length-1)+'）':r.kind==='turn'&&!room.result?'确认，进入下一回合':'确认'
      const actionOnly=r.eventResult&&local.eventRead===eventId(r.eventResult)
      return review(reportHTML(room,r,actionOnly),label,()=>{confirm(r);next()})
    }
    if(stage&&room.status==='playing'&&v.resolving.actor===room.seat&&local.eventRead!==eventId(stage)){
      shell.classList.add('ts-reviewing-event')
      return review(reportHTML(room,{...stage,kind:'event'}),'知道了，继续行动',()=>{
        local.eventRead=eventId(stage)
        try{localStorage.setItem(eventKey,local.eventRead)}catch{}
        shell.classList.remove('ts-reviewing-event')
        onReady?.()
      },true)
    }
    live()
  }
  next()
  return n=>{
    if(n==='event'&&stage)return modal(reportHTML(room,{...stage,kind:'event'}))
    const r=all.find(r=>r.number===n)
    if(r)modal(reportHTML(room,r))
  }
}

// Dialogs are in the browser's top layer. Their previews must live inside
// the dialog, even when the card list itself is a scrolling element.
function positionPreview(tip,el){
  const box=el.getBoundingClientRect(),w=window.innerWidth,h=window.innerHeight
  const gap=10,edge=8
  const width=tip.offsetWidth
  const clamp=(x,max)=>Math.max(edge,Math.min(x,max-edge))
  const panel=el.closest('.ts-sidebar,dialog')?.getBoundingClientRect()
  const side=panel&&Math.max(panel.left,w-panel.right)>=width+gap+edge?panel:box
  const left=side.left-gap-width,right=side.right+gap
  const beside=left>=edge||right+width<=w-edge
  const above=box.top-gap,below=box.bottom+gap
  const vertical=Math.max(above,h-below)-edge
  const prompt=el.closest('.ts-prompt')?.getBoundingClientRect()
  const roomAbove=(prompt?.top??box.top)-gap
  if(tip.scrollHeight>tip.clientHeight||(!beside&&tip.offsetHeight>vertical)||
    (prompt&&tip.offsetHeight>roomAbove-edge))
    tip.classList.add('ts-text-preview')
  const height=tip.offsetHeight
  let x=box.left+(box.width-width)/2,y=above-height
  if(prompt&&roomAbove-height>=edge)y=roomAbove-height
  else if(beside&&(panel||height>vertical)){
    x=left>=edge?left:right
    y=box.top+(box.height-height)/2
    if(el.closest('.ts-sidebar')&&el.hasAttribute('data-effect'))y=Math.max(panel.top,y)
  }else if(y<edge&&h-below>above)y=below
  tip.style.left=clamp(x,w-width)+'px'
  tip.style.top=clamp(y,h-height)+'px'
}

export function cardPreview(shell,dialog,render){
  const selector='[data-card],[data-read-card],[data-preview-card]'
  let active,tip,press,blocked
  function hide(){
    clearTimeout(press?.timer)
    press=null
    tip?.remove()
    tip=active=null
  }
  function show(el){
    if(!el||el===active||!el.isConnected||el.matches(':disabled,.ts-picked'))return
    if(dialog.open&&!dialog.contains(el)&&!dialog.classList.contains('ts-hand-menu'))return
    const id=Number(el.dataset.card||el.dataset.readCard||el.dataset.previewCard)
    if(!cards[id])return
    tip?.remove()
    active=el
    tip=document.createElement('aside')
    const effect=el.hasAttribute('data-effect')
    tip.className='ts-hover-card'+(effect?' ts-effect-preview':'')
    tip.setAttribute('role','tooltip')
    tip.innerHTML=render(id,effect)
    const layer=dialog.contains(el)?dialog:shell
    layer.append(tip)
    positionPreview(tip,el)
  }
  shell.addEventListener('pointerover',e=>{
    if(e.pointerType!=='touch'&&!e.buttons)show(e.target.closest(selector))
  })
  shell.addEventListener('pointerout',e=>{
    if(e.pointerType!=='touch'&&active&&!active.contains(e.relatedTarget))hide()
  })
  shell.addEventListener('focusin',e=>{
    if(!press&&e.target.matches(':focus-visible'))show(e.target.closest(selector))
  })
  // Keep taps immediate. Only a stationary hold consumes its own release;
  // scrolling or the next physical tap must never activate a stale choice.
  shell.addEventListener('pointerdown',e=>{
    hide()
    blocked=null
    const el=e.target.closest(selector)
    if(!el||e.pointerType!=='touch'||!e.isPrimary)return
    press={id:e.pointerId,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
      show(el)
      if(active===el)blocked=el
    },400)}
  },true)
  shell.addEventListener('pointermove',e=>{
    if(press&&press.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>10)hide()
  })
  shell.addEventListener('pointerup',()=>{if(press)hide()})
  shell.addEventListener('contextmenu',e=>{
    if(press||blocked?.contains(e.target))e.preventDefault()
  })
  shell.addEventListener('click',e=>{
    hide()
    if(blocked?.contains(e.target)&&e.detail!==0){
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    blocked=null
  },true)
  shell.addEventListener('focusout',()=>{if(!press)hide()})
  for(const name of ['pointercancel','scroll','keydown'])shell.addEventListener(name,hide,true)
  dialog.addEventListener('close',hide)
  return hide
}
