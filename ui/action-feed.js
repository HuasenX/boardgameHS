// Game-independent presentation. Only use the authenticated seat's projected
// room. Reading, locating and replaying must never send a game command.
const memory=new Map()
let current,toastTimer,deferred
const keyOf=r=>['table-read-v1',r.game,r.id,r.createdAt,r.seat].join(':')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function read(key){
  try{return Math.max(memory.get(key)||0,Number(localStorage.getItem(key))||0)}
  catch{return memory.get(key)||0}
}
function acknowledge(key,n){
  const value=Math.max(read(key),n)
  memory.set(key,value)
  if(memory.size>100)memory.delete(memory.keys().next().value)
  try{localStorage.setItem(key,String(value))}catch{}
}
function removeToast(){
  clearTimeout(toastTimer)
  document.getElementById('action-toast')?.remove()
}
function cancelDeferred(){
  if(deferred)deferred.node.removeEventListener('close',deferred.listener)
  deferred=null
}
export function disposeFeed(){
  cancelDeferred()
  removeToast()
  if(!current)return
  const {dialog,restore}=current
  current=null
  restore?.()
  if(dialog?.open)dialog.close()
  dialog?.remove()
}
function toast(room,item,describe){
  const {title,effects=[]}=describe(item,room)
  const node=document.createElement('div')
  node.id='action-toast'
  node.setAttribute('role','status')
  node.innerHTML='<strong>✓ '+esc(title)+'</strong><span>'+esc(effects.join(' · '))+'</span>'
  document.body.append(node)
  toastTimer=setTimeout(removeToast,4500)
}
function card(item,{room,describe,locate}){
  const {title,context,effects=[],focus=[],target=false,steps,color}=describe(item,room)
  const mine=room.seat===item.actor
  const who=mine?'我':room.players[item.actor]
  const lines=steps??room.logs.slice(item.from,item.end??item.until)
  const tint=/^#[0-9a-f]{6}$/i.test(color)?color:'#23595b'
  return `<article data-receipt="${Number(item.number)}" style="--seat:${tint}">
    <div class="af-meta"><span class="af-seat">${item.actor+1}</span><strong>${esc(who)}</strong>
      <small>${esc(context)} · #${item.number}</small></div>
    <div class="af-title"><b>${esc(title)}</b>${locate&&target?'<button data-feed-map="'+item.number+'">⌖ 定位</button>':''}</div>
    ${focus.map(s=>'<p class="af-focus">'+esc(s)+'</p>').join('')}
    ${effects.map(s=>'<p>'+esc(s)+'</p>').join('')}
    ${lines.length?'<details><summary>行动过程</summary><ol>'+lines.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol></details>':''}
  </article>`
}
function finish(state){
  if(state!==current)return
  const {key,items,history,onReady,pending}=state
  if(!history)acknowledge(key,items.at(-1).number)
  disposeFeed()
  if(pending)updateFeed(pending)
  else if(!history)onReady?.()
}
function present(options,items,history=false){
  const {room}=options,key=keyOf(room)
  // While a player is reading, keep scroll position and opened details when
  // another real player finishes a move. Never treat arrival as acknowledgement.
  const reuse=current?.key===key&&!history&&!current.history
  const previous=reuse?current.dialog:null
  const scroll=previous?.querySelector('.af-list')?.scrollTop||0
  const expanded=Array.from(previous?.querySelectorAll('details[open]')||[],e=>e.closest('article').dataset.receipt)
  const oldCount=reuse?current.items.length:0
  if(!reuse)disposeFeed()
  else current.restore?.()
  const dialog=previous||document.createElement('dialog')
  const state=current={...options,dialog,key,items,history}
  const myTurn=room.view.turn===room.seat&&room.status==='playing'
  const ready=history?'返回牌桌':room.status!=='playing'?'继续查看结果':myTurn?'知道了，轮到我了':'知道了'
  const filters=history?`<div class="af-search">
    <input type="search" placeholder="搜索地点、行动或玩家" aria-label="搜索行动回放" maxlength="60">
    <button type="button" data-feed-personal aria-pressed="false">与我有关</button>
    </div>`:''
  const heading=history?'行动回放':'本次行动'
  dialog.id='action-feed'
  dialog.setAttribute('aria-labelledby','af-title')
  const next=!history&&!myTurn&&room.status==='playing'?room.players[room.view.turn]:null
  dialog.innerHTML=`<header><h2 id="af-title">${heading}</h2><span aria-live="polite">${items.length} 条 · ${history?'最新在前':'按行动顺序'}</span>
    ${oldCount&&oldCount<items.length?'<button data-feed-new>新增 '+(items.length-oldCount)+' 条 ↓</button>':''}</header>${filters}
    <div class="af-list" tabindex="0" aria-label="行动及影响">${items.map(i=>card(i,state)).join('')}</div>
    <footer><button data-feed-accept autofocus>${ready}${next?' · 等待 '+esc(next):''}</button></footer>`
  if(history){
    const input=dialog.querySelector('input')
    const personal=dialog.querySelector('[data-feed-personal]')
    const list=dialog.querySelector('.af-list')
    const rows=Array.from(list.children,(node,i)=>({node,
      related:items[i].actor===room.seat||!!node.querySelector('.af-focus'),
      text:node.textContent.toLowerCase()}))
    const empty=document.createElement('p')
    empty.textContent='没有匹配的行动，试试其他关键词或取消筛选。'
    empty.hidden=true
    list.append(empty)
    function filter(){
      const q=input.value.trim().toLowerCase()
      const mine=personal.getAttribute('aria-pressed')==='true'
      let count=0
      for(const row of rows){
        row.node.hidden=(mine&&!row.related)||!row.text.includes(q)
        if(!row.node.hidden)count++
      }
      empty.hidden=!!count
      dialog.querySelector('header span').textContent=count+' / '+rows.length+' 条'
      list.scrollTop=0
    }
    input.oninput=filter
    personal.onclick=()=>{
      personal.setAttribute('aria-pressed',String(personal.getAttribute('aria-pressed')!=='true'))
      filter()
    }
  }
  dialog.oncancel=e=>{e.preventDefault();finish(state)}
  dialog.onclick=e=>{
    const button=e.target.closest('button')
    if(!button)return
    if(button.hasAttribute('data-feed-accept'))return finish(state)
    if(button.hasAttribute('data-feed-new')){
      dialog.querySelectorAll('article')[oldCount]?.scrollIntoView({block:'start'})
      button.remove()
    }
    if(button.dataset.feedMap){
      const item=items.find(i=>i.number===Number(button.dataset.feedMap))
      const offset=dialog.querySelector('.af-list').scrollTop
      const back=()=>{
        if(state!==current||dialog.open)return
        state.restore?.()
        state.restore=null
        dialog.showModal()
        button.focus({preventScroll:true})
        dialog.querySelector('.af-list').scrollTop=offset
      }
      const restore=item&&state.locate?.(item,back)
      if(!restore){button.textContent='暂无位置';return}
      state.restore=typeof restore==='function'?restore:null
      dialog.close()
    }
  }
  if(!previous)document.body.append(dialog)
  for(const id of expanded){
    const details=dialog.querySelector('[data-receipt="'+id+'"] details')
    if(details)details.open=true
  }
  if(!dialog.open)dialog.showModal()
  dialog.querySelector('.af-list').scrollTop=scroll
}
export function updateFeed(options){
  const {room,describe,onReady}=options,key=keyOf(room)
  if(room.tutorial){onReady?.();return}
  // Avoid covering a settlement or another modal, and never place the
  // board behind a second modal while a receipt is being located.
  cancelDeferred()
  if(current?.history&&current.key===key&&current.dialog.open){
    // Keep the historical position and filters intact. The board behind it
    // has been re-rendered, so use the new locator when the player goes back.
    current.pending=options
    current.locate=options.locate
    current.dialog.querySelector('[data-feed-accept]').textContent='查看新进展'
    return
  }
  const other=document.querySelector('dialog[open]:not(#action-feed)')
  if(other){
    deferred={node:other,listener:()=>updateFeed(options)}
    other.addEventListener('close',deferred.listener,{once:true})
    return
  }
  const all=room.view.receipts||[]
  const seen=current?.key===key&&!current.history?current.items[0].number-1:read(key)
  const fresh=all.filter(item=>item.number>seen)
  removeToast()
  if(fresh.some(item=>item.actor!==room.seat))return present(options,fresh)
  if(current)disposeFeed()
  if(fresh.length){
    if(fresh.length>1)return present(options,fresh)
    acknowledge(key,fresh.at(-1).number)
    toast(room,fresh[0],describe)
  }
  onReady?.()
}
export function replayFeed(room,describe,locate){
  const all=room.view.receipts||[]
  if(all.length)present({room,describe,locate},all.slice().reverse(),true)
}
