import {countries,ids,control,score} from '../games/ts-map.mjs'
import {cards} from '../games/ts-cards.mjs'

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c])
const sides = ['苏联','美国']
const regions = {eu:'欧洲',as:'亚洲',me:'中东',af:'非洲',ca:'中美洲',sa:'南美洲'}
const colors = {eu:'#356562',as:'#80554e',me:'#87581d',af:'#5f693c',ca:'#705789',sa:'#386284'}
const eras = ['','冷战早期','冷战中期','冷战后期']
const title = id => countries[id]?.name ?? ({us:'美国',ussr:'苏联'})[id]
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

// Layout uses deliberately offset centers to make every territory a separate target.
// Links always come from the engine, including connections across the Pacific.
const W = 2400, H = 1280
const xy = {
  us:[441,339], ussr:[1730,226],
  mexico:[328,496], guatemala:[366,591], elsalvador:[275,677], honduras:[457,672], costarica:[378,758],
  nicaragua:[538,752], panama:[485,838], cuba:[522,503], haiti:[594,592], dominicanrepublic:[722,562],
  colombia:[620,832], venezuela:[758,770], brazil:[834,928], ecuador:[537,918], peru:[568,999],
  bolivia:[696,955], paraguay:[750,1049], uruguay:[796,1140], chile:[539,1153], argentina:[668,1173],
  norway:[1056,102], sweden:[1197,104], finland:[1340,98], uk:[925,226], benelux:[1053,290],
  france:[991,380], spain:[890,465], westgermany:[1181,295], eastgermany:[1309,216], poland:[1437,213],
  czechoslovakia:[1410,297], austria:[1240,375], hungary:[1370,377], romania:[1500,387],
  yugoslavia:[1297,457], italy:[1130,456], greece:[1235,537], turkey:[1554,493],
  bulgaria:[1426,467], denmark:[1135,195], canada:[538,173],
  morocco:[850,565], algeria:[978,549], tunisia:[1107,572], westafricanstates:[817,679], saharanstates:[956,655],
  ivorycoast:[890,786], nigeria:[1029,774], cameroon:[1117,857], zaire:[1245,908], angola:[1108,967],
  southafrica:[1160,1153], botswana:[1235,1060], zimbabwe:[1363,1010], seafricanstates:[1492,961],
  kenya:[1380,881], somalia:[1520,857], ethiopia:[1430,777], sudan:[1260,801],
  libya:[1100,684], egypt:[1228,697], israel:[1356,697], lebanon:[1296,617], syria:[1424,598],
  jordan:[1485,679], iraq:[1553,593], iran:[1682,528], gulfstates:[1690,679], saudiarabia:[1610,759],
  afghanistan:[1777,442], pakistan:[1810,546], india:[1821,642], burma:[1939,562], laos:[2068,606],
  thailand:[1950,687], vietnam:[2123,706], malaysia:[1997,803], indonesia:[2126,868], philippines:[2290,708],
  australia:[2060,1070], taiwan:[2255,574], japan:[2288,429], northkorea:[2092,366], southkorea:[2150,469]
}

function routes() {
  const paths = new Set()
  const sections = []
  for (const id of ids) {
    for (const dest of countries[id].links) {
      const key = [id, dest].sort().join('-')
      if (paths.has(key)) continue
      paths.add(key)
      const [x,y] = xy[id], [a,b] = xy[dest]
      let d = `M${x} ${y}L${a} ${b}`
      if (key==='japan-philippines') d = `M${x} ${y}Q2390 570 ${a} ${b}`
      if (Math.abs(x-a)>W/2) {
        d = `M${x} ${y} L${W} ${y} M0 ${y}L${a} ${b}`
      }
      sections.push(`<path data-ends="${id} ${dest}" d="${d}"/>`)
    }
  }
  return `<svg class="ts-routes" viewBox="0 0 ${W} ${H}" aria-hidden="true" fill="none">${sections.join('')}</svg>`
}
const links = routes()

function fit(idsToFit) {
  const xs = idsToFit.map(id => xy[id][0]), ys = idsToFit.map(id => xy[id][1])
  const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys)
  return [(r+l)/2,(t+b)/2,r-l+186,b-t+130]
}

// Camera coordinates are expressed in board units. Preserve the inspection point
// across server updates, even when a placement changes the legal country set.
function wireMap(shell, state, targets, openCountry) {
  const pane = shell.querySelector('.ts-viewport')
  const paper = pane.querySelector('.ts-paper')
  const width = () => pane.clientWidth || 960, height = () => pane.clientHeight || 500
  const minZoom = () => Math.min(width()/W,height()/H)
  const maxZoom = () => Math.max(1.8,minZoom()*2.4)
  const clamp = (n,l,h) => Math.min(h,Math.max(n,l))
  let camera = state.camera
  function paint() {
    const {z} = camera
    const dx = Math.min(width()/2/z,W/2), dy = Math.min(height()/2/z,H/2)
    camera.x = clamp(camera.x, dx, W-dx)
    camera.y = clamp(camera.y, dy, H-dy)
    paper.style.transform = `translate(${width()/2-camera.x*z}px,${height()/2-camera.y*z}px) scale(${z})`
    paper.classList.toggle('ts-tiny', z < .38)
    paper.classList.toggle('ts-near', z > .68)
    shell.querySelectorAll('[data-zoom]').forEach(btn => {
      btn.disabled = +btn.dataset.zoom > 1 ? z >= maxZoom() : z <= minZoom()
    })
  }
  function frame(focus) {
    let [x,y,w,h] = [W/2,H/2,W,H]
    if (focus === 'valid' && targets.length) [x,y,w,h] = fit(targets)
    if (focus in regions) {
      const group = ids.filter(id => countries[id].region===focus && id!=='canada')
      ;[x,y,w,h] = fit(group)
    }
    camera = state.camera = {x,y,z:clamp(Math.min(width()/w,height()/h),minZoom(),1.17)}
    shell.querySelectorAll('[data-area]').forEach(btn => btn.setAttribute('aria-pressed',String(focus===btn.dataset.area)))
    paint()
  }
  function zoom(rate, cx=0, cy=0) {
    const {z} = camera
    const next = clamp(z*rate,minZoom(),maxZoom())
    camera.x += cx*(1/z-1/next)
    camera.y += cy*(1/z-1/next)
    camera.z = next
    paint()
  }
  const offScreen = camera && targets.length && targets.every(id =>
    Math.abs(xy[id][0]-camera.x)*camera.z > width()/2 ||
    Math.abs(xy[id][1]-camera.y)*camera.z > height()/2)
  if (!camera || offScreen) frame(targets.length ? 'valid' : 'world')
  else paint()
  const observer = new ResizeObserver(() => zoom(1))
  observer.observe(pane)
  state.observer = observer
  shell.querySelectorAll('[data-zoom]').forEach(btn => btn.onclick = () => zoom(+btn.dataset.zoom))
  shell.querySelectorAll('[data-area]').forEach(btn => btn.onclick = () => frame(btn.dataset.area))
  pane.onwheel = ev => {
    ev.preventDefault()
    const rect = pane.getBoundingClientRect()
    zoom(Math.exp(-ev.deltaY*.002), ev.clientX-rect.left-width()/2, ev.clientY-rect.top-height()/2)
  }
  let drag = null, moved = false
  const pointers = new Map()
  function centroid() {
    const [a,b=a] = pointers.values()
    return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,span:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
  }
  pane.onpointerdown = e => {
    if (e.button !== 0) return
    pointers.set(e.pointerId,e)
    if (pointers.size===1) moved = false
    drag = centroid()
  }
  pane.onpointermove = e => {
    if (!pointers.has(e.pointerId)) return
    pointers.set(e.pointerId,e)
    const next = centroid()
    if (!moved && pointers.size===1 && Math.hypot(next.x-drag.x,next.y-drag.y)<5) return
    moved = true
    pane.setPointerCapture(e.pointerId)
    pane.classList.add('ts-drag')
    camera.x += (drag.x-next.x)/camera.z
    camera.y += (drag.y-next.y)/camera.z
    const r = pane.getBoundingClientRect()
    zoom(drag.span && next.span ? next.span/drag.span : 1,next.x-r.left-width()/2,next.y-r.top-height()/2)
    drag=next
  }
  pane.onpointerup = pane.onpointercancel = pane.onpointerleave = e => {
    pointers.delete(e.pointerId)
    drag = pointers.size ? centroid() : null
    if (!drag) pane.classList.remove('ts-drag')
  }
  pane.onclick = e => {
    if (moved && e.detail) return
    const btn = e.target.closest('[data-place]')
    if (btn) {
      const id = btn.dataset.place
      if (camera.z < .47 && e.detail) {
        const [x,y] = xy[id]
        camera = state.camera = {x,y,z:.92}
        paint()
      } else openCountry(id)
    }
  }
  pane.onfocusin = e => {
    const id = e.target.dataset.place
    if (id && e.target.matches(':focus-visible')) {
      const [x,y] = xy[id]
      camera = state.camera = {x,y,z:Math.max(.85,camera.z)}
      paint()
    }
  }
  pane.onpointerover = e => {
    if (e.pointerType !== 'mouse') return
    const id = e.target.closest('[data-place]')?.dataset.place
    pane.querySelectorAll('.ts-linked').forEach(n=>n.classList.remove('ts-linked'))
    if (id) pane.querySelectorAll(`[data-ends~="${id}"]`).forEach(n=>n.classList.add('ts-linked'))
  }
}

function mapBoard(v, targets) {
  const markers = ids.map(id => {
    const c = countries[id], [x,y] = xy[id]
    const owner = control(v,id), active = targets.includes(id)
    const label = `${c.name}，稳定度 ${c.stability}，苏联 ${v.inf[id][0]}，美国 ${v.inf[id][1]}${active ? '，可操作' : ''}`
    return tag(`<span class="ts-label"><b>${esc(c.name)}</b><i>${c.stability}</i></span>
      <span class="ts-chips">${v.inf[id].map((n,i) => `<span class="ts-f${i} ${owner===i?'ts-hold':''}">${n||'·'}</span>`).join('')}</span>`,
      `data-place="${id}" aria-label="${label}" title="${label}" style="left:${x}px;top:${y}px;--country:${colors[c.region]};--letters:${Math.max(12, Math.min(19, Math.floor(78/c.name.length)))}px"`,
      `ts-country${c.bg?' ts-bg':''}${active?' ts-legal':''}`)
  })
  return `<section class="ts-board" aria-label="世界地图">
    <div class="ts-areas">
      ${tag(icon('world')+'全图','data-area="world"')}
      ${Object.entries(regions).map(([k,n]) => tag(n,`data-area="${k}"`)).join('')}
    </div>
    <div class="ts-viewport"><div class="ts-paper">
      <div class="ts-print"></div>
      <span class="ts-ocean" style="top:38%;left:5%">太平洋</span>
      <span class="ts-ocean" style="top:29%;left:27%">大西洋</span>
      <span class="ts-ocean" style="top:78%;left:67%">印度洋</span>
      <div class="ts-mast"><b>冷战热斗</b><span>TWILIGHT STRUGGLE</span></div>
      ${links}
      ${['ussr','us'].map((id,i) => `<span class="ts-super ts-f${i}" style="left:${xy[id][0]}px;top:${xy[id][1]}px">★　${sides[i]}　★</span>`).join('')}
      ${markers.join('')}
    </div></div>
    <div class="ts-tools">
      ${tag(icon('minus'),'data-zoom=".74" aria-label="缩小地图"')}
      ${tag(icon('plus'),'data-zoom="1.35" aria-label="放大地图"')}
      ${targets.length?tag(icon('focus')+'目标','data-area="valid" aria-label="定位可选国家"'):''}
      ${tag(icon('help'),'data-info="guide" aria-label="地图与规则速查"')}
    </div>
  </section>`
}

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
    `data-card="${id}" aria-label="${esc(c.name)}${playable?'，可选择':''}" title="${esc(c.name)}"`,
    `ts-card ts-f${c.side} ${playable?'ts-playable':''}`)
}

function activeCards(v) {
  const active = Object.keys(v.flags || {}).filter(k=>cards[k]).map(Number)
  if (v.flags.oil && !active.includes(86)) active.push(86)
  return active
}

function effectLabel(id,f) {
  if (id===31) {
    const counts=f.purgeBySeat??sides.map((_,p)=>p===f[31]?f.purgeCount||1:0)
    return counts.map((n,p)=>n?sides[p]+' −'+n:'').filter(Boolean).join('，')
  }
  if (id===40) return sides[f[id]]+'政变即负'
  if (id===49) return sides[f[id]]+'须用行动点'
  if (id===69) return sides[f[id]]+'政变 +1'
  if (id===94) return regions[f[id]]
  if (id===86 && !f[86]) return '禁止触发石油输出国组织'
  return ''
}
function listCards(ids,flags) {
  return `<div class="ts-tags">${ids.length ? ids.map(id=>tag(esc([cards[id].name,flags&&effectLabel(id,flags)].filter(Boolean).join(' · ')),`data-card="${id}"`,`ts-f${cards[id].side}`)).join(''):'无'}</div>`
}
function hand(room, usable) {
  const v = room.view
  const hand = [...v.hand]
  if (v.china===room.seat && !hand.includes(6)) hand.push(6)
  return `<section class="ts-hand" aria-label="手牌">
    <div class="ts-handlabel"><b>手牌</b><span>${v.hand.length}</span>
    <div>${tag(icon('prev'),'data-slide="-1" aria-label="上一组手牌"')}${tag(icon('next'),'data-slide="1" aria-label="下一组手牌"')}</div></div>
    <div class="ts-fan">${hand.map(id=>cardButton(id,usable.has(id),id===6 ? (v.chinaUp?'中国牌':'背面朝上'):'')).join('') ||
      '<span class="ts-none">暂无手牌</span>'}</div>
  </section>`
}

function actionBtn(o,index,confirm=false) {
  return tag(esc(o.label),`data-${confirm?'commit':'select'}="${index}"`,'ts-option')
}
function promptBox(room, usable, targets, options) {
  const v = room.view, done = room.status !== 'playing'
  const result = room.result
  const header = room.status==='expired'?'房间已关闭':result ? result.winner==null?'和局':result.winner===room.seat?'你赢了':'对手获胜' :
    options.some(o=>!String(o.value).startsWith('cancel:')) ? '轮到你了' : '等待对手'
  const current = cards[v.current]
  const extra = options.map((o,i)=>!o.country && !o.card?actionBtn(o,i):'').join('')
  const flags = activeCards(v)
  const mini = [
    [v.enemyHand,v.enemySnapshot?'事件时的对手手牌':'对手手牌'],[v.peek,'查看牌面'],[v.headlines?.filter(Boolean),'头条'],[flags,'生效中']
  ].map(([arr,label])=>arr?.length ? `<div class="ts-special"><span>${label}</span>${listCards(arr,arr===flags?v.flags:null)}</div>`:'').join('')
  return `<div class="ts-prompt ${done?'ts-complete':''}">
      <div class="ts-now"><b>${header}</b>${!done && current ? tag(esc(current.name),`data-card="${current.id}"`,'ts-current'):''}</div>
      <p aria-live="polite">${esc(result?.reason || (done?'超过 48 小时未完成，房间已关闭。':v.prompt))}</p>
      ${extra ? `<div class="ts-opts">${extra}</div>` : ''}
      ${usable.size ? `<div class="ts-candidates">
        ${[...usable].map(id => tag(esc(cards[id].name),`data-card="${id}"`,'ts-f'+cards[id].side)).join('')}
      </div>` : ''}
      ${targets.length ? `<div class="ts-candidates ts-targets">
        ${targets.map(id => tag(esc(countries[id].name),`data-country="${id}"`)).join('')}
      </div>` : ''}
      ${mini}
    </div>`
}

function player(room,i) {
  const v = room.view
  return `<div class="ts-player ts-f${i}">
    <div><b>${sides[i]}${room.seat===i?' · 我':''}</b><strong>${esc(room.players[i])}</strong></div>
    <span>手牌 ${v.handSizes[i]}　军 ${v.mil[i]}　太空 ${v.space[i]}</span>
  </div>`
}
function tracks(room) {
  const v=room.view
  const phase = v.phase==='headline'?'头条':v.phase==='action'?`行动 ${v.ar}`:v.phase==='end'?'回合结算':room.status==='finished'?'终局':'初始部署'
  const score = v.vp ? sides[+(v.vp>0)]+' '+Math.abs(v.vp) : '平局'
  return `<section class="ts-track">
    ${player(room,0)}
    <div class="ts-numbers">
      <span>回合 ${v.turn} / 10<b>${phase}</b></span>
      <span class="ts-vp">胜利点<b>${score}</b>
        <i style="--vp:${Math.max(0,Math.min(100,50+v.vp*2.5))}%"></i>
      </span>
      <span class="ts-def ts-d${v.defcon}">DEFCON<b>${v.defcon}</b></span>
    </div>
    ${player(room,1)}
  </section>`
}
function history(room,full=false) {
  const logs = [...room.logs].reverse()
  return `<ol class="ts-logs">${(full?logs:logs.slice(0,14)).map((line,i)=>`<li><small>${logs.length-i}</small><span>${esc(line)}</span></li>`).join('') || '<li>对局开始</li>'}</ol>`
}
function sidebar(room,usable,targets,options) {
  return `<aside class="ts-sidebar">
    ${promptBox(room,usable,targets,options)}
    <div class="ts-inspect">
      ${tag(icon('log')+'行动记录','data-info="logs"')}
      ${tag(icon('layers')+'牌库与进度','data-info="piles"')}
    </div>
    ${history(room)}
  </aside>`
}

function detailsCountry(v,id) {
  const c = countries[id], owner = control(v,id)
  return `<div class="ts-details">
    <h2>${esc(c.name)}</h2>
    <p>${regions[c.region]}${c.east?' · 东欧':''}${c.west?' · 西欧':''}${c.sea?' · 东南亚':''} · ${c.bg?'战场国':'普通国家'} · 稳定度 ${c.stability}</p>
    <div class="ts-standing">
      ${v.inf[id].map((n,i)=>`<span class="ts-f${i}">${sides[i]} ${n}${owner===i?' · 控制':''}</span>`).join('')}
    </div>
    <p>相邻地区　${c.links.map(x=>esc(title(x))).join('、')}</p>
  </div>`
}
function detailsCard(id,v) {
  const c = cards[id]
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
    <p>${esc(c.text)}</p>
    ${c.star?'<small>* 事件发生后移出游戏</small>':''}
  </div>`
}

function piles(v) {
  const flags = activeCards(v)
  return `<h2>牌库与进度</h2>
    <p>抽牌堆 ${v.deckCount} 张　中国牌归${sides[v.china]}，${v.chinaUp?'正面':'背面'}朝上。</p>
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
    <h3>生效事件</h3>${listCards(flags,v.flags)}
    <h3>弃牌堆 · ${v.discard.length}</h3>${listCards([...v.discard].reverse())}
    <h3>已移出 · ${v.removed.length}</h3>${listCards([...v.removed].reverse())}
    <details><summary>全部卡牌</summary>${listCards(Object.keys(cards).filter(k=>v.optional!==false||+k<=103))}</details>`
}

export const rulesHTML = `<p><b>目标</b>　先取得 20 点净胜利点，或欧洲计分时控制欧洲，即可获胜。若 DEFCON 降到 1，当前行动方立即失败。第 10 回合结束后按全球计分决胜。</p>
  <p><b>部署与头条</b>　苏联在东欧部署 6 点，美国在西欧部署 7 点。每回合双方各选一张头条牌，同时翻开，行动点高者先结算，平手美国先。</p>
  <p><b>行动轮</b>　苏联先行，双方轮流出牌。早期每方 6 次，中晚期通常 7 次。选择触发事件、花费行动点或参加太空竞赛。计分牌必须在回合结束前打出。</p>
  <p><b>影响力</b>　双方影响力之差达到稳定度即控制。只能向本次行动开始时已有己方影响力的国家或其邻国、己方本土邻国投放。对手控制时每点消耗 2 行动点，其他情况消耗 1 点。</p>
  <p><b>调整阵营</b>　每次花费 1 行动点，双方掷骰。己方控制的每个邻国、与己方本土相邻、己方影响力较高，各加 1。低分方按差额移除影响力。</p>
  <p><b>政变</b>　掷骰加行动值，减去稳定度的两倍。正差先移除对方影响力，再加入己方影响力。战场国政变通常使 DEFCON 降 1。</p>
  <p><b>DEFCON</b>　降至 4 时，欧洲禁止政变与调整阵营。降至 3 时再禁止亚洲，降至 2 时再禁止中东。回合结束时军事行动低于 DEFCON 的一方按差额扣分。</p>
  <p><b>计分</b>　至少控制一个国家才有存在。支配需要控制更多国家、更多战场国，并控制至少一个普通国家。控制区域需要控制全部战场国和更多国家。每控制一个战场国、每控制一个与对方本土相邻的国家，通常各另得 1 分。</p>`

const guide = `<h2>地图与规则速查</h2><p>拖动地图或双指缩放，点击地区名称定位。金色边框代表可选国家，深色国名为战场国，右上角为稳定度。下方红色为苏联影响力，蓝色为美国影响力，实心色块代表控制。</p>
  <p>点击国家或手牌查看详情，再选择操作。每次操作都会立即保存。卡牌说明与一般规则冲突时，以卡牌说明为准。</p>${rulesHTML}`

let state = null
export function disposeTable() {
  state?.observer?.disconnect()
  state?.dialog?.close()
  state = null
}

export function renderTable(root,room,send) {
  if (state?.key !== room.id+':'+room.seat) {
    disposeTable()
    state = {key:room.id+':'+room.seat,scroll:0}
  }
  const local = state
  // While both players are choosing headlines, a remote submission can
  // arrive before the local selection is confirmed. Keep that card open.
  const pendingCard = local.dialog?.open && !local.dialog.hasAttribute('aria-busy') &&
    local.dialog.dataset.headline && Number(local.dialog.dataset.headline)
  local.observer?.disconnect()
  local.dialog?.close()
  const v = room.view
  const options = room.status==='playing' ? v.options : []
  const usable = new Set(options.filter(o=>o.card).map(o=>Number(o.card)))
  const targets = [...new Set(options.filter(o=>o.country).map(o=>o.country))]
  const next = document.createElement('div')
  next.className = 'ts-wrap'
  next.innerHTML = `
    ${tracks(room)}
    ${mapBoard(v,targets)}
    ${sidebar(room,usable,targets,options)}
    ${hand(room,usable)}
    <dialog class="ts-modal" aria-label="对局详情"></dialog>`
  root.replaceChildren(next)
  const dialog = next.querySelector('dialog')
  local.dialog = dialog
  next.addEventListener('error', e => {
    if (e.target.tagName==='IMG') e.target.remove()
  },true)
  const fan = next.querySelector('.ts-fan')
  fan.scrollLeft = local.scroll
  fan.onscroll = () => { local.scroll=fan.scrollLeft }
  function modal(content,entries='') {
    delete dialog.dataset.headline
    dialog.innerHTML = `<div class="ts-dialogInner">
        ${tag(icon('close'),'aria-label="关闭" data-dismiss autofocus','ts-dismiss')}
        ${content}
        ${entries ? `<p class="ts-query">${esc(v.prompt)}</p><div class="ts-opts">${entries}</div>` : ''}
        <p class="ts-error" role="alert" hidden></p>
      </div>`
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
  }
  const actions = matches => options.map((o,i)=>matches(o)?actionBtn(o,i,true):'').join('')
  function openCountry(id) {
    modal(detailsCountry(v,id),actions(o=>o.country===id))
  }
  function openCard(id) {
    modal(detailsCard(id,v),actions(o=>Number(o.card)===id))
    if (v.selectingHeadline && usable.has(id)) dialog.dataset.headline = String(id)
  }
  function openChoice(i) {
    const o = options[i]
    modal('<h2>确认行动</h2>',actionBtn(o,i,true))
  }
  async function commit(i) {
    if (local.dialog!==dialog || !options[i] || dialog.hasAttribute('aria-busy')) return
    dialog.setAttribute('aria-busy','true')
    const buttons=dialog.querySelectorAll('button')
    buttons.forEach(btn=>btn.disabled=true)
    try {
      await send({value:options[i].value,serial:v.serial})
      dialog.close()
    } catch (error) {
      const msg = dialog.querySelector('.ts-error')
      msg.hidden = false
      msg.textContent = error?.message || '操作失败，请再试一次。'
      msg.scrollIntoView({block:'nearest'})
    } finally {
      buttons.forEach(btn=>btn.disabled=false)
      dialog.removeAttribute('aria-busy')
    }
  }
  dialog.oncancel = e => {if (dialog.hasAttribute('aria-busy')) e.preventDefault()}
  next.onclick = e => {
    if (dialog.hasAttribute('aria-busy')) return
    if (e.target===dialog) {dialog.close();return}
    const btn = e.target.closest('button')
    if (!btn || btn.disabled) return
    const d = btn.dataset
    if ('dismiss' in d) dialog.close()
    if (d.slide) fan.scrollBy({left:(fan.clientWidth*.8)*Number(d.slide),behavior:'smooth'})
    if (d.country) openCountry(d.country)
    if (d.card) openCard(+d.card)
    if (d.info==='logs') modal('<h2>行动记录</h2>'+history(room,true))
    if (d.info==='piles') modal(piles(v))
    if (d.info==='guide') modal(guide)
    if (d.select!=null) openChoice(+d.select)
    if (d.commit!=null) commit(+d.commit)
  }
  wireMap(next,local,targets,openCountry)
  if (v.selectingHeadline && usable.has(pendingCard)) openCard(pendingCard)
}
