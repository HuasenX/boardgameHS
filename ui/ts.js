import {mapBoard,wireMap,detailsCountry,navigatorMap,legend} from './ts-map.js'
import {tracks,scoresHTML} from './ts-tracks.js'
import {linkCards,feedback,cardPreview,readingPosition} from './ts-feedback.js'
import {countries,score} from '../games/ts-map.mjs'
import {effectInfo} from './ts-effects.js'
import {cards} from '../games/ts-cards.mjs'

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c])
const sides = ['苏联','美国']
const regions = {eu:'欧洲',as:'亚洲',me:'中东',af:'非洲',ca:'中美洲',sa:'南美洲'}
const eras = ['','冷战早期','冷战中期','冷战后期']
const tag = (text, attr='', cls='') => `<button type="button" class="${cls}" ${attr}>${text}</button>`
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${{
  minus:'M5 12h14', plus:'M5 12h14m-7-7v14', close:'M6 6l12 12M6 18 18 6',
  world:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M2 12h20M12 2q9 10 0 20-9-10 0-20',
  log:'M5 4h14v16H5zM8 8h8M8 12h8M8 16h4',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  help:'M9 9a3 3 0 1 1 4.5 2.6q-1.5.8-1.5 2.4M12 17v.1M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0',
  focus:'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
  next:'M9 5l7 7-7 7',prev:'M15 5l-7 7 7 7'
}[name]}"/></svg>`

function picture(id) {
  return `<div class="ts-picture">${id<=103 ? `<img alt="" draggable="false" src="/art/ts/${id}.webp">` : ''}</div>`
}
function stamp(c) {
  return `<span class="ts-ops">${c.scoring?'计':c.ops}</span>`
}
function cardButton(id, playable, note='') {
  const c = cards[id]
  return tag(`<span class="ts-edge">${stamp(c)}<span>${note || (c.scoring?'区域计分':eras[c.era])}</span></span>
    ${picture(id)}
    <b>${esc(c.name)}${c.star?'*':''}</b>`,
    `data-card="${id}" aria-label="${esc(c.name)}${playable?'，可选择':''}"`,
    `ts-card ts-f${c.side} ${playable?'ts-playable':''}`)
}

function activeCards(v) {
  const active = Object.keys(v.flags || {}).filter(k=>cards[k]).map(Number)
  if (v.flags.oil && !active.includes(86)) active.push(86)
  return active
}

function effectPreview(id,v){
  const [summary,duration]=effectInfo(id,v.flags)
  const hint=v.effectHints?.[id]
  return `<div class="ts-effect-info ts-f${cards[id].side}">
    <strong>${esc(cards[id].name)}</strong>${hint?`<b>${esc(hint)}</b>`:''}
    <p>${esc(summary)}</p><small>${esc(duration)}</small></div>`
}
function listCards(ids,view) {
  const buttons=ids.map(id=>{
    const info=view&&effectInfo(id,view.flags)
    const hint=view?.effectHints?.[id]
    const label=[cards[id].name,hint||info?.[2]].filter(Boolean).join(' · ')
    const attrs=`data-card="${id}"`+(info?` data-effect aria-description="${esc(info[0]+' '+info[1])}"`:'')+(hint?' data-alert':'')
    return tag(esc(label),attrs,'ts-f'+cards[id].side)
  })
  return `<div class="ts-tags">${buttons.join('')||'无'}</div>`
}
function hand(room, usable) {
  const v = room.view
  const hand = [...v.hand]
  if (v.china===room.seat && !hand.includes(6)) hand.push(6)
  return `<section class="ts-hand" aria-label="手牌">
    <div class="ts-handlabel"><div>${tag(icon('prev'),'data-slide="-1" aria-label="上一组手牌"')}${tag(icon('next'),'data-slide="1" aria-label="下一组手牌"')}</div></div>
    <div class="ts-fan" id="ts-fan">${hand.map(id=>cardButton(id,usable.has(id),id===6 ? (v.chinaUp?'中国牌':'背面朝上'):'')).join('') ||
      '<span class="ts-none">暂无手牌</span>'}</div>
  </section>`
}

function actionBtn(o,index,confirm=false) {
  return tag(esc(o.label),`data-${confirm?'commit':'select'}="${index}"`,'ts-option')
}
const opNames = {influence:'放置影响力',coup:'政变',realign:'调整阵营'}
function promptBox(room, usable, targets, options) {
  const v = room.view, done = room.status !== 'playing'
  const result = room.result
  const mine=options.some(o=>!String(o.value).startsWith('cancel:'))
  const header = result ? result.winner==null?'和局':result.winner===room.seat?'你赢了':'对手获胜' : room.status==='expired'?'房间已关闭' :
    mine ? '轮到你了' : '等待对手'
  const current = cards[v.current] || cards[v.retract]
  const otherCards=[...usable].filter(id=>!v.hand.includes(id)&&!(id===6&&v.china===room.seat))
  const action = options.map((o,i)=>{
    if(o.card||o.country)return ''
    const minor=o.value==='back'||o.value==='stop'
    return tag(esc(o.label),`data-select="${i}"`,minor?'ts-secondary':'ts-option')
  }).join('')
  const commands=action||v.retract||otherCards.length
  // Keep the map stationary when the first deployment unlocks Undo.
  const undo=!done&&v.undo ? tag(esc(v.undo).replace(/^撤回(.+)$/,'撤回<span>$1</span>'),
    'data-undo aria-label="'+esc(v.undo)+'" title="'+esc(v.undo)+'"','ts-secondary') : ''
  const power=mine&&v.opsPower!=null
  const status=!power ? v.prompt : !v.mode ? '请选择行动方式' : v.prompt.replace(/ · 剩余 \d+ 点/,'')
  const msg=linkCards(result?.reason || (done?'超过 48 小时未完成，房间已关闭。':status),true)
  return `<section class="ts-prompt ${done?'ts-complete':''}" aria-label="当前操作">
    <div class="ts-turn-info" aria-live="polite">
      <b>${header}</b>
      ${!done && current ? tag(esc(current.name),`data-card="${current.id}"`,'ts-current'):''}
      ${power ? `<strong>${Math.max(0,v.opsPower-v.opsUsed)} / ${v.opsPower} 行动点</strong>`:''}
      <span>${msg}</span>
    </div>
    <div class="ts-dock-tools">
      ${v.resolving?.eventResult&&v.resolving.actor===room.seat ? tag('事件结算','data-replay-event'):''}
      ${targets.length ? tag('目标 '+targets.length,'data-info="targets"'):''}
      ${tag('手牌 '+v.hand.length,'data-fold="hand" aria-controls="ts-fan" title="展开或收起手牌"')}
      ${tag('记录','data-info="logs"','ts-compact-tool')}
      ${tag('牌局','data-info="piles"','ts-compact-tool')}
      ${!commands?undo:''}
      ${tag(icon('layers'),'data-toggle-side aria-label="展开或收起信息栏" title="展开或收起信息栏"')}
    </div>
    ${commands?`<div class="ts-commands">
      ${!done&&v.retract?`<small>${v.selectingHeadline?'头条尚未揭晓':'仅你可见'}</small>${tag('收回手牌','data-retract','ts-secondary')}`:''}
      ${undo}
      ${otherCards.map(id=>tag(esc(cards[id].name),`data-card="${id}"`,'ts-option')).join('')}
      ${action}
    </div>`:''}
  </section>`
}
function intelligence(v) {
  const priority=id=>v.effectHints?.[id]?([73,106].includes(id)?2:1):0
  const flags=activeCards(v).sort((a,b)=>priority(b)-priority(a))
  const groups=[
    [v.enemyHand,v.enemySnapshot?'事件时的对手手牌':'对手手牌'],[v.peek,'查看牌面'],[v.headlines?.filter(Boolean),'头条']
  ]
  const active=[flags,'生效中',v]
  if(priority(flags[0]))groups.unshift(active)
  else groups.push(active)
  return groups.map(([arr,label,effects])=>arr?.length ? `<div class="ts-special"><span>${label}</span>${listCards(arr,effects)}</div>`:'').join('')
}

function history(room,full=false) {
  const logs = [...room.logs].reverse()
  return `<ol class="ts-logs">${(full?logs:logs.slice(0,14)).map((line,i)=>`<li${line.startsWith('触发《')?' class="ts-effect-log"':''}><small>${logs.length-i}</small><span>${linkCards(line)}</span></li>`).join('') || '<li>对局开始</li>'}</ol>`
}
function replayButtons(v) {
  if(!v.receipts?.length)return ''
  return '<div class="ts-replay-tools">'+tag('上次结算','data-replay','ts-replay')+
    tag('结算回放 · '+v.receipts.length,'data-replay-all','ts-replay')+'</div>'
}
function sidebar(room,targets) {
  return `<aside class="ts-sidebar">
    <div class="ts-intelligence">${intelligence(room.view)}</div>
    <div class="ts-navigation">
      ${navigatorMap(room.view,targets)}
      <div class="ts-inspect">
        ${tag(icon('log')+'行动记录','data-info="logs"')}
        ${tag(icon('layers')+'牌库与进度','data-info="piles"')}
      </div>
    </div>
    ${replayButtons(room.view)}
    ${history(room)}
  </aside>`
}

// Keep "event first" separate: the event can change the legal targets.
function cardActions(id,options,v) {
  const choices=options.map((o,i)=>({...o,i})).filter(o=>Number(o.card)===id)
  const power=v.handOps[id]??cards[id].ops
  return choices.map(o=>{
    if (!o.operations?.length) {
      if(o.value==='before:'+id) return tag('先结算对方事件，再选行动',`data-commit="${o.i}"`,'ts-option')
      return actionBtn(o,o.i,true)
    }
    const after=o.value==='after:'+id
    const caption=after?'先用 '+power+' 行动点，再结算对方事件':'使用 '+power+' 行动点'
    const buttons=Object.entries(opNames).map(([key,label])=>{
      const attrs=o.operations.includes(key) ? `data-commit="${o.i}" data-operation="${key}"` :
        'disabled title="当前没有合法目标"'
      return tag(label,attrs,'ts-option')
    })
    return `<div class="ts-play-ops"><b>${caption}</b>${buttons.join('')}</div>`
  }).join('')
}

function coupOutlook(option,id,v){
  const c=option?.coupPreview
  if(!c)return ''
  const threshold=2*countries[id].stability+1-c.power-c.modifier
  const odds=Math.min(6,Math.max(0,7-threshold))
  const chance=odds===6?'必定生效':odds===0?'无法改变影响力':'掷出 '+threshold+' 以上生效（'+odds+'/6）'
  const mod=c.modifier ? ' · 修正 '+(c.modifier>0?'+':'')+c.modifier : ''
  const def=c.defconDrop?'DEFCON '+v.defcon+' → '+(v.defcon-1):'DEFCON 不变'
  return `<p class="ts-coup-outlook">政变 · ${c.power} 点${mod} · ${def}<br>${c.fatal?'<strong>警告：此次政变将导致落败</strong>':chance}</p>`
}

function detailsCard(id,v,tooltip=false,practice=false) {
  const c = cards[id]
  const text=id===6&&v.civilWar?c.text.replace('苏联开局持有。','苏联在中国内战格投入 3 点后取得。'):c.text
  const adjusted = v.handOps?.[id]
  const change = adjusted!=null && adjusted!==c.ops
  const preview = c.scoring ? score(v,c.scoring) : null
  return `<div class="ts-detailcard ts-f${c.side}">
    <div class="ts-edge">${stamp(c)}<b>${esc(c.name)}${c.star?'*':''}</b></div>
    <span>${esc(c.en)} · #${id}</span>
    ${picture(id)}
    <strong>${id===6?'中国牌':eras[c.era]} · ${c.scoring?'区域计分':(sides[c.side] || '双方')+'事件 · '+c.ops+' 行动点'}</strong>
    ${change?`<p class="ts-outlook">我方当前行动点 <b>${adjusted}</b> · 头条仍按 ${c.ops} 点排序</p>`:''}
    ${preview?`<p class="ts-outlook">当前局面 · ${esc(preview.description)}${preview.winner===null?' · '+(preview.vp?sides[Number(preview.vp>0)]+'净得 '+Math.abs(preview.vp)+' VP':'双方持平'):''}</p>`:''}
    <p>${tooltip?esc(text):linkCards(text,true)}</p>
    ${v.civilWar&&v.china==null&&[11,31,35,58,71,76].includes(id)?'<p class="ts-outlook">中国内战尚未结束 · '+({11:'苏联掷骰再减 1',31:'苏联不能执行此事件',35:'美国不能执行此事件',58:'苏联不能执行此事件',71:'按美国持有中国牌处理',76:'按美国持有中国牌处理'})[id]+'</p>':''}
    ${c.star?'<small>* 事件发生后移出游戏</small>':''}
    ${practice?tag('练这张牌','data-do="drillCard:twilight:'+id+'"','ts-drill'):''}
  </div>`
}

function piles(v) {
  const info=intelligence(v)
  const urgent=Object.keys(v.effectHints||{}).length>0
  return `<h2>牌库与进度</h2>
    ${urgent?info:''}
    <p>抽牌堆 ${v.deckCount} 张　${v.china==null?'中国内战 · 苏联已投入 '+v.chinaPoints+' / 3 点':'中国牌归'+sides[v.china]+'，'+(v.chinaUp?'正面':'背面')+'朝上'}。</p>
    <table class="ts-progress"><thead><tr><th>阵营</th><th>手牌</th><th>军事行动</th><th>太空竞赛</th></tr></thead>
    <tbody>${sides.map((n,i)=>`<tr><th>${n}</th><td>${v.handSizes[i]}</td><td>${v.mil[i]} / 5</td><td>${v.space[i]} / 8</td></tr>`).join('')}</tbody></table>
    <p>若现在结算军事行动（DEFCON ${v.defcon}），${sides.map((side,p)=>side+(v.defcon>v.mil[p]?'缺 '+(v.defcon-v.mil[p])+' 点':'已达标')).join('，')}。</p>
    <p>本回合太空竞赛尝试次数　苏联 ${v.spaceAttempts[0]}，美国 ${v.spaceAttempts[1]}。</p>
    <details><summary>区域计分预览</summary>
      ${[...Object.keys(regions),'sea'].map(r=>`<p>${esc(score(v,r).description)}</p>`).join('')}
      <p>预览按当前局面分别计算。若穿梭外交生效，实际计分结果还取决于排除的国家。</p>
    </details>
    <details><summary>太空竞赛轨道</summary>
      <table class="ts-progress"><thead><tr><th>格</th><th>行动值</th><th>掷骰</th><th>先到 / 后到</th></tr></thead>
      <tbody>${['2 / 1 VP','额外尝试','2 / 0 VP','后选头条','3 / 1 VP','弃留牌','4 / 2 VP','2 / 0 VP'].map((gain,i)=>
        `<tr><td>${i+1}</td><td>${[2,2,2,2,3,3,3,4][i]}+</td><td>1–${[3,4,3,4,3,4,3,2][i]}</td><td>${gain}</td></tr>`).join('')}</tbody></table>
      <p>先到第 8 格还能选择额外行动轮。先到者得到的特殊能力在对手追上时失效。</p>
    </details>
    ${urgent?'':info||'<p>暂无生效事件</p>'}
    <h3>弃牌堆 · ${v.discard.length}</h3>${listCards([...v.discard].reverse())}
    <h3>已移出 · ${v.removed.length}</h3>${listCards([...v.removed].reverse())}
    <details><summary>全部卡牌</summary>${listCards(Object.keys(cards).filter(k=>v.optional!==false||+k<=103))}</details>`
}

export const rulesHTML = `<p><b>目标</b>　先取得 20 点净胜利点，或欧洲计分时控制欧洲，即可获胜。若 DEFCON 降到 1，当前行动方立即失败。第 10 回合结束后按全球计分决胜。</p>
  <p><b>部署与头条</b>　苏联在东欧部署 6 点，美国在西欧部署 7 点。每回合双方各选一张头条牌，同时翻开，行动点高者先结算，平手美国先。</p>
  <p><b>中国内战变体</b>　标准开局由苏联持有中国牌。若启用变体，苏联须在中国内战格投入 3 点才能取得该牌。此前苏联不能执行红色恐慌／肃反和文化大革命事件，美国不能执行台湾决议案事件。朝鲜战争苏联掷骰另减 1，尼克松和乌苏里江事件按美国持有中国牌处理。无人取得则终局不加分。</p>
  <p><b>行动轮</b>　苏联先行，双方轮流出牌。早期每方 6 次，中晚期通常 7 次。选择触发事件、花费行动点或参加太空竞赛。计分牌必须在回合结束前打出。</p>
  <p><b>影响力</b>　双方影响力之差达到稳定度即控制。只能向本次行动开始时已有己方影响力的国家或其邻国、己方本土邻国投放。对手控制时每点消耗 2 行动点，其他情况消耗 1 点。</p>
  <p><b>调整阵营</b>　每次花费 1 行动点，双方掷骰。己方控制的每个邻国、与己方本土相邻、己方影响力较高，各加 1。低分方按差额移除影响力。</p>
  <p><b>政变</b>　掷骰加行动值，减去稳定度的两倍。正差先移除对方影响力，再加入己方影响力。战场国政变通常使 DEFCON 降 1。</p>
  <p><b>DEFCON</b>　降至 4 时，欧洲禁止政变与调整阵营。降至 3 时再禁止亚洲，降至 2 时再禁止中东。回合结束时军事行动低于 DEFCON 的一方按差额扣分。</p>
  <p><b>计分</b>　至少控制一个国家才有存在。支配需要控制更多国家、更多战场国，并控制至少一个普通国家。控制区域需要控制全部战场国和更多国家。每控制一个战场国、每控制一个与对方本土相邻的国家，通常各另得 1 分。</p>`

const guide = `<h2>地图与规则速查</h2>${tag('当前阶段练习','data-do="drill:twilight"','ts-drill')}${legend()}<p>点顶部地区名可高亮并放大，支持多选，再点一次取消。「全部」恢复全图。单击国家查看或操作。双击地图放大该区域，再次双击返回原视野。可拖动地图，用滚轮或双指缩放。桌面小地图的白框是当前视野，金色点是可选国家。</p><p>点击「房间」展开大厅与规则，点击「太空」查看竞赛轨道。手牌可随时展开或收起。欧洲和亚洲可整组选取，也可单独切换子区。芬兰、奥地利同时属于东欧和西欧。点击「区域计分」或胜利点查看计分明细。金色边框代表可选国家，右上角数字为稳定度，红底白字表示战场国。下方红色为苏联影响力，蓝色为美国影响力，实心色块代表控制。</p>
  <p>鼠标悬停在牌名或手牌上可预览效果，触屏长按可预览，松手收起。点击手牌直接选择行动，再点地图上的国家操作。若先结算对方事件，先阅读中央的事件结果，确认后在地图下方选择行动。每次操作都会保存。出牌后若仍在做私人选择，可收回手牌。掷骰、查看隐藏信息、交给对方响应或完成出牌后锁定。卡牌说明与一般规则冲突时，以卡牌说明为准。</p>${rulesHTML}`

let state = null
export function disposeTable() {
  clearTimeout(state?.flashTimer)
  state?.cancelResume?.()
  state?.disposeMap?.()
  state?.hideHover?.()
  state?.clearPanel?.()
  state?.dialog?.close()
  state = null
}

export function renderTable(root,room,send) {
  if (state?.key !== room.id+':'+room.seat || state.createdAt!==room.createdAt || (room.tutorial&&!state.dialog?.isConnected)) {
    disposeTable()
    state = {key:room.id+':'+room.seat,createdAt:room.createdAt,tutorial:room.tutorial,scroll:0}
  }
  const local = state
  local.cancelResume?.()
  const reading=readingPosition(local.dialog)
  // While both players are choosing headlines, a remote submission can
  // arrive before the local selection is confirmed. Keep that card open.
  const pendingCard = local.dialog?.open && !local.dialog.hasAttribute('aria-busy') &&
    local.dialog.dataset.headline && Number(local.dialog.dataset.headline)
  clearTimeout(local.flashTimer)
  local.disposeMap?.()
  local.hideHover?.()
  local.clearPanel?.()
  local.dialog?.close()
  if(room.status!=='playing'&&room.view.effectHints)
    room={...room,view:{...room.view,effectHints:{}}}
  const v = room.view
  const options = room.status==='playing' ? v.options : []
  const usable = new Set(options.filter(o=>o.card).map(o=>Number(o.card)))
  const targets = [...new Set(options.filter(o=>o.country).map(o=>o.country))]
  const next = document.createElement('div')
  next.className = 'ts-wrap'
  next.innerHTML = `
    ${tracks(room)}
    ${mapBoard(v,targets)}
    ${sidebar(room,targets)}
    <div class="ts-dock">
      ${promptBox(room,usable,targets,options)}
      ${hand(room,usable)}
    </div>
    <dialog class="ts-modal" aria-label="对局详情"></dialog>`
  root.replaceChildren(next)
  const dialog = next.querySelector('dialog')
  local.dialog = dialog
  const notice=next.querySelector('.ts-intelligence [data-alert]')
  if(notice){
    const compact=next.querySelector('.ts-compact-tool[data-info=piles]')
    compact.setAttribute('data-alert','')
    compact.setAttribute('aria-label','牌局 · '+notice.textContent)
  }
  next.addEventListener('error', e => {
    if (e.target.tagName==='IMG') e.target.remove()
  },true)
  const fan = next.querySelector('.ts-fan')
  // Restore each player's layout after a server update. The room bar is
  // owned by the lobby shell, while the race and hand live on the table.
  const foldTargets = {room:document.getElementById('ts-room-bar'), race:next.querySelector('#ts-race'), hand:fan}
  const toggleSide=next.querySelector('[data-toggle-side]')
  function setSide(hidden) {
    local.hideSide=hidden
    next.classList.toggle('ts-hide-side',hidden)
    toggleSide.setAttribute('aria-expanded',String(!hidden))
  }
  setSide(!!local.hideSide)
  toggleSide.onclick=()=>setSide(!local.hideSide)
  const mapStep = (targets.length>0 || (v.opsPower!=null && options.length>0)) && !v.hand.some(id=>usable.has(id)) && !(v.china===room.seat && usable.has(6))
  if (local.mapStep!==mapStep) {
    local.hand = !mapStep
    local.mapStep = mapStep
  }
  for (const button of next.querySelectorAll('[data-fold]')) {
    const key = button.dataset.fold, panel = foldTargets[key]
    if (!panel) { button.hidden=true; continue }
    const setOpen = open=>{
      local[key]=open
      panel.hidden=!open
      button.setAttribute('aria-expanded',String(open))
      if (key==='hand' && open) panel.scrollLeft=local.scroll
    }
    setOpen(!!local[key])
    button.onclick=()=>setOpen(!local[key])
  }
  fan.onscroll = () => { if (!fan.hidden) local.scroll=fan.scrollLeft }
  const hideHover=room.tutorial?()=>{}:cardPreview(next,dialog,(id,effect)=>effect?effectPreview(id,v):detailsCard(id,v,true))
  local.hideHover=hideHover
  // Card menus are non-modal, so another card can be picked in one click.
  // Dice rolls and settlement confirmations stay in modal dialogs.
  function clearPanel(){
    next.querySelector('.ts-picked')?.classList.remove('ts-picked')
    dialog.classList.remove('ts-hand-menu','ts-country-menu')
    dialog.removeAttribute('style')
    window.removeEventListener('resize',positionPanel)
    fan.removeEventListener('scroll',positionPanel)
    anchor=null
  }
  let anchor=null
  local.clearPanel=clearPanel
  function positionPanel(){
    if(!anchor||!dialog.open)return
    const box=anchor.getBoundingClientRect(),w=window.innerWidth,h=window.innerHeight
    const card=dialog.classList.contains('ts-hand-menu')
    const compact=w<740 || h<550
    const width=dialog.offsetWidth
    const topLimit=card && h>=550 ? box.top-8 : h-8
    dialog.style.maxHeight=Math.max(150,topLimit-8)+'px'
    const height=dialog.offsetHeight
    let x=box.left+(box.width-width)/2, y=topLimit-height
    if(card && h<550 && box.top>=height+16)y=box.top-height-8
    if(!card && !compact){
      x=box.right+12+width<=w-8 ? box.right+12 : box.left-width-12
      y=box.top+(box.height-height)/2
    }
    if(compact)x=(w-width)/2
    dialog.style.left=Math.max(8,Math.min(w-width-8,x))+'px'
    dialog.style.top=Math.max(8,Math.min(h-height-8,y))+'px'
  }
  function modal(content,entries='',source=null,kind=''){
    hideHover()
    next.querySelector('.ts-flash')?.remove()
    if(dialog.open && anchor)dialog.close()
    clearPanel()
    delete dialog.dataset.headline
    dialog.innerHTML = `<div class="ts-dialogInner">
        ${tag(icon('close'),'aria-label="关闭" data-dismiss autofocus','ts-dismiss')}
        ${content}
        ${entries ? `<p class="ts-query">${esc(v.prompt)}</p><div class="ts-opts">${entries}</div>` : ''}
        <p class="ts-error" role="alert" hidden></p>
      </div>`
    if(room.tutorial)dialog.querySelectorAll('[data-do]').forEach(button=>button.remove())
    if(source){
      anchor=source
      dialog.classList.add(kind)
      if(kind==='ts-hand-menu')source.classList.add('ts-picked')
      window.addEventListener('resize',positionPanel)
      fan.addEventListener('scroll',positionPanel)
    }
    if(!dialog.open){
      if(kind==='ts-hand-menu'&&dialog.show)dialog.show()
      else dialog.showModal()
    }
    dialog.scrollTop=0
    positionPanel()
  }
  dialog.onclose=()=>{if(!dialog.open)clearPanel()}
  next.addEventListener('click',e=>{
    if(!dialog.open||!dialog.classList.contains('ts-hand-menu')||dialog.contains(e.target))return
    if(dialog.hasAttribute('aria-busy')){e.stopPropagation();return}
    const other=e.target.closest('.ts-fan [data-card]')
    const same=other===anchor
    dialog.close()
    clearPanel()
    if(!other||same)e.stopPropagation()
  },true)
  next.addEventListener('keydown',e=>{
    if(e.key==='Escape' && dialog.open && dialog.classList.contains('ts-hand-menu') && !dialog.hasAttribute('aria-busy')){
      dialog.close()
      clearPanel()
    }
  })
  const actions = matches => options.map((o,i)=>matches(o)?actionBtn(o,i,true):'').join('')
  function openCountry(id,source=null) {
    const target=source||next.querySelector('[data-place="'+id+'"]')
    const info=detailsCountry(v,id)
    const index=options.findIndex(o=>o.country===id)
    const a=options[index]?.allocation
    if(!a||a.max<2) {
      const o=options[index]
      let entries=actions(opt=>opt.country===id)
      if(o?.coupPreview)entries=actionBtn({...o,label:'掷骰政变 · '+countries[id].name},index,true)
      else if(a?.max===1){
        const end=Math.max(0,a.start+a.delta)
        const price=a.costs?' · 花费 '+a.costs[0]+' 行动点':''
        entries=actionBtn({...o,label:sides[a.seat]+'影响力 '+a.start+' → '+end+price},index,true)
      }else if(o&&o.label===countries[id]?.name)entries=actionBtn({...o,label:'选择'+o.label},index,true)
      return modal(info+coupOutlook(o,id,v),entries,target,'ts-country-menu')
    }
    let count=1
    modal(info,`<div class="ts-amount">
      <div><b>${sides[a.seat]}影响力</b><small>当前 ${a.start} · 最多${a.delta<0?'移除':'增加'} ${a.max*Math.abs(a.delta)} 点</small></div>
      <output aria-live="polite"></output>
      <div class="ts-arrows">
        ${tag('▲','data-more aria-label="提高最终影响力"')}
        ${tag('▼','data-less aria-label="降低最终影响力"')}
      </div>
    </div>${actionBtn(options[index],index,true)}`,target,'ts-country-menu')
    const up=dialog.querySelector('[data-more]'),down=dialog.querySelector('[data-less]')
    // Arrows adjust the resulting influence. Removing more lowers that value.
    const [more,less]=a.delta<0 ? [down,up] : [up,down]
    const commit=dialog.querySelector('[data-commit]')
    function update(delta){
      count=Math.max(1,Math.min(count+delta,a.max))
      less.disabled=count===1
      more.disabled=count===a.max
      const total=Math.max(0,a.start+count*a.delta)
      dialog.querySelector('output').textContent=a.start+' → '+total
      commit.dataset.count=count
      commit.textContent=(a.delta<0?'移除 ':'放置 ')+Math.abs(a.start-total)+' 点影响力'+(a.costs?' · 花费 '+a.costs[count-1]+' 行动点':'')
    }
    more.onclick=()=>update(1)
    less.onclick=()=>update(-1)
    update(0)
  }
  function openCard(id,source) {
    const card=source?.closest('.ts-fan [data-card]') || (!source&&fan.querySelector('[data-card="'+id+'"]'))
    const actions=cardActions(id,options,v)
    modal(detailsCard(id,v,false,!actions),actions,card,card?'ts-hand-menu':'')
    if (v.selectingHeadline && usable.has(id)) dialog.dataset.headline = String(id)
  }
  async function commit(value,count=1,operation) {
    if(local.dialog!==dialog||dialog.hasAttribute('aria-busy')||!send)return
    dialog.setAttribute('aria-busy','true')
    const enabled=[...next.querySelectorAll('button:not(:disabled)')]
    enabled.forEach(btn=>btn.disabled=true)
    try{
      await send({value,serial:v.serial,...(operation?{operation}:{}),...(count>1?{count}:{})})
      dialog.close()
    }catch(error){
      if(local.dialog!==dialog)return
      if(!dialog.open)modal('<h2>操作未完成</h2>')
      const msg=dialog.querySelector('.ts-error')
      msg.hidden=false
      msg.textContent=error?.message||'操作失败，请再试一次。'
      msg.scrollIntoView({block:'nearest'})
    }finally{
      enabled.forEach(btn=>btn.disabled=false)
      dialog.removeAttribute('aria-busy')
    }
  }
  const openScores=region=>modal(scoresHTML(v,region))
  const replay=feedback(room,local,next,dialog,modal,()=>{
    const prompt=next.querySelector('.ts-prompt')
    prompt.classList.add('ts-ready')
    prompt.querySelector('.ts-commands .ts-option')?.focus({preventScroll:true})
  },reading)
  dialog.oncancel ??= e => {if (dialog.hasAttribute('aria-busy')) e.preventDefault()}
  next.onclick = e => {
    if (dialog.hasAttribute('aria-busy')) return
    if (e.target===dialog) {if(!dialog.querySelector('[data-ack]'))dialog.close();return}
    const btn = e.target.closest('button')
    if (!btn || btn.disabled) return
    const d = btn.dataset
    if ('dismiss' in d) {dialog.close();clearPanel()}
    if (d.slide) fan.scrollBy({left:(fan.clientWidth*.8)*Number(d.slide),behavior:'smooth'})
    if (d.country) openCountry(d.country,btn.closest('.ts-quick')?btn:null)
    if (d.card) openCard(+d.card,btn)
    if (d.readCard) modal(detailsCard(+d.readCard,v,false,true))
    if ('replayAll' in d) replay('all')
    if ('replay' in d) replay(v.receipts.at(-1).number)
    if ('replayEvent' in d) replay('event')
    if ('undo' in d) commit('undo')
    if ('retract' in d) commit('retract')
    if (d.info==='scores') openScores()
    if (d.info==='logs') modal('<h2>行动记录</h2>'+replayButtons(v)+history(room,true))
    if (d.info==='targets') modal('<h2>可选目标 · '+targets.length+'</h2><div class="ts-candidates ts-targets">'+
      targets.map(id=>tag(esc(id==='china'?'中国内战':countries[id].name),`data-country="${id}"`)).join('')+'</div>')
    if (d.info==='piles') modal(piles(v))
    if (d.info==='guide') modal(guide)
    if (d.select!=null){
      const o=options[+d.select]
      if(o.value===1||o.value==='end'||/^cancel:/.test(o.value))
        modal('<h2>确认选择</h2>',actionBtn(o,+d.select,true))
      else commit(o.value)
    }
    if (d.commit!=null) commit(options[+d.commit].value,Number(d.count||1),d.operation)
  }
  if(room.tutorial){
    next.querySelectorAll('[data-do]').forEach(button=>button.remove())
    next.classList.add('ts-lesson')
  }
  wireMap(next,local,targets,openCountry,openScores)
  if (!dialog.open && v.selectingHeadline && usable.has(pendingCard)) openCard(pendingCard)
}
