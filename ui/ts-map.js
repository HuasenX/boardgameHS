import {countries,ids,control} from '../games/ts-map.mjs'

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c])
const sides = ['苏联','美国']
const regions = {eu:'欧洲',as:'亚洲',me:'中东',af:'非洲',ca:'中美洲',sa:'南美洲'}
const subregions = {east:'东欧',west:'西欧',sea:'东南亚'}
// 'as' represents the rest of Asia when Southeast Asia is toggled separately.
const groups = {eu:['west','east'],as:['as','sea']}
const allAreas = Object.keys(regions).flatMap(id=>groups[id] || [id])
const membership = Object.fromEntries(ids.map(id=>{
  const sub = Object.keys(subregions).filter(k=>countries[id][k])
  return [id,sub.length ? sub : [countries[id].region]]
}))
const colors = {
  eu:['#2258a0','#77b4ff'],as:['#a13e2b','#ff9376'],me:['#855019','#ffc86e'],
  af:['#476b2e','#a1d878'],ca:['#784791','#dea4ff'],sa:['#116861','#57d3c0'],
  west:['#155a87','#81dbff'],east:['#4f4ca8','#b7acff'],sea:['#a2335b','#ff8bb4']
}
const title = id => countries[id]?.name ?? ({us:'美国',ussr:'苏联'})[id]
const tag = (text, attr='', cls='') => `<button type="button" class="${cls}" ${attr}>${text}</button>`
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${{
  minus:'M5 12h14', plus:'M5 12h14m-7-7v14', close:'M6 6l12 12M6 18 18 6',
  fit:'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4M8 9h8v6H8Z',
  score:'M4 20h16M6 16v-4m6 4V4m6 12V8',
  help:'M9 9a3 3 0 1 1 4.5 2.6q-1.5.8-1.5 2.4M12 17v.1M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0',
  focus:'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6'
}[name]}"/></svg>`

// Layout uses deliberately offset centers to make every territory a separate target.
// Links always come from the engine, including connections across the Pacific.
const W = 2400, H = 1280
const xy = {
  china:[1946,433], us:[441,339], ussr:[1730,226],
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

function routes(civilWar) {
  const paths = new Set()
  const sections = []
  const locations = civilWar ? [...ids, 'china'] : ids
  for (const id of locations) {
    for (const dest of (id==='china' ? ['ussr'] : countries[id].links)) {
      const key = [id, dest].sort().join('-')
      if (paths.has(key)) continue
      paths.add(key)
      const [x,y] = xy[id], [a,b] = xy[dest]
      let d = `M${x} ${y}L${a} ${b}`
      if (key==='japan-philippines') d = `M${x} ${y}Q2390 570 ${a} ${b}`
      if (Math.abs(x-a)>W/2) {
        d = `M${x} ${y} L${W} ${y} M0 ${y}L${a} ${b}`
      }
      const type = dest==='ussr' || dest==='us' ? dest :
        countries[id].region===countries[dest].region ? 'local' : 'cross'
      sections.push(`<path class="ts-line-${type}" data-ends="${id} ${dest}" d="${d}"/>`)
    }
  }
  return `<svg class="ts-routes" viewBox="0 0 ${W} ${H}" aria-hidden="true" fill="none">${sections.join('')}</svg>`
}
const links = [routes(false),routes(true)]

function fit(idsToFit) {
  const xs = idsToFit.map(id => xy[id][0]), ys = idsToFit.map(id => xy[id][1])
  const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys)
  // Leave more room below the group for the floating map controls.
  return [(r+l)/2,(t+b)/2+24,r-l+186,b-t+166]
}

// The overview uses the same projected coordinates as the interactive board.
export function navigatorMap(v,targets) {
  const dots = [...ids,...(v.civilWar?['china']:[])].map(id=>{
    const [x,y] = xy[id]
    const owner = id==='china' ? null : control(v,id)
    const fill = targets.includes(id) ? '#ffdc68' : ['#ff7c71','#86caff'][owner] || '#c9d1d5'
    return `<circle cx="${x}" cy="${y}" r="${targets.includes(id)?39:25}" fill="${fill}"/>`
  })
  return tag(`<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${dots.join('')}<rect data-window/></svg>`,
    'data-navigator aria-label="小地图，点击定位，按回车查看全图" title="点击小地图定位 · 金色为可选国家"','ts-navigator')
}

function locator() {
  return `<select data-locate aria-label="定位地区" title="快速定位，不改变高亮">
    <option value="" disabled selected>定位</option>
    ${['eu','west','east','as','sea','me','af','ca','sa'].map(k=>`<option value="${k}">${regions[k]||subregions[k]}</option>`).join('')}
  </select>`
}

// Camera coordinates are expressed in board units. Preserve the inspection point
// across server updates, even when a placement changes the legal country set.
export function wireMap(shell, state, targets, openCountry, openScores) {
  const pane = shell.querySelector('.ts-viewport')
  const paper = pane.querySelector('.ts-paper')
  const width = () => pane.clientWidth || 960, height = () => pane.clientHeight || 500
  const minZoom = () => Math.min(width()/W,height()/H)
  const maxZoom = () => Math.max(1.8,minZoom()*2.4)
  const clamp = (n,l,h) => Math.min(h,Math.max(n,l))
  const mini = shell.querySelector('[data-navigator]')
  const box = mini.querySelector('[data-window]')
  let camera = state.camera
  function paint() {
    const {z} = camera
    const dx = Math.min(width()/2/z,W/2), dy = Math.min(height()/2/z,H/2)
    camera.x = clamp(camera.x, dx, W-dx)
    camera.y = clamp(camera.y, dy, H-dy)
    paper.style.transform = `translate(${width()/2-camera.x*z}px,${height()/2-camera.y*z}px) scale(${z})`
    for (const [key,val] of Object.entries({x:camera.x-dx,y:camera.y-dy,width:2*dx,height:2*dy})) {
      box.setAttribute(key,val)
    }
    pane.classList.toggle('ts-overview',camera.mode==='fit' || z < .57)
    paper.classList.toggle('ts-tiny', z < .38)
    paper.classList.toggle('ts-near', z > .68)
    shell.querySelectorAll('[data-zoom]').forEach(btn => {
      btn.disabled = +btn.dataset.zoom > 1 ? z >= maxZoom() : z <= minZoom()
    })
  }
  function move(x,y,z,mode=null) {
    camera = state.camera = {x,y,z:clamp(z,minZoom(),maxZoom()),mode}
    paint()
  }
  // Automatic views keep country names legible. Only an explicit overview or
  // "all targets" request may shrink a widely spread set to fit the window.
  function frame(focus) {
    if (focus==='fit') return move(W/2,H/2,minZoom(),'fit')
    if (focus==='valid') {
      const [x,y,w,h] = fit(targets)
      return move(x,y,Math.min(width()/w,height()/h,1.15),'valid')
    }
    const members = ids.filter(id=>countries[id].region===focus || membership[id].includes(focus))
    // Canada scores in Europe but is plotted across the Atlantic.
    const [x,y,w,h] = fit(members.filter(id=>id!=='canada'))
    move(x,y,clamp(Math.min(width()/w,height()/h),.83,1.12))
  }
  function initialView() {
    if (targets.length) {
      const [x,y,w,h] = fit(targets)
      const scale = Math.min(width()/w,height()/h)
      if (scale>=.81) return move(x,y,Math.min(scale,1.1))
      // Anchor on the densest group, not the empty space between continents.
      const dx=width()/1.7-55, dy=height()/1.7-32
      const rank = id=>targets.filter(k=>Math.abs(xy[k][0]-xy[id][0])<dx &&
        Math.abs(xy[k][1]-xy[id][1])<dy).length
      const best = targets.map(id=>[id,rank(id)]).sort((a,b)=>b[1]-a[1])[0][0]
      return move(...xy[best],.85)
    }
    if (minZoom()>=.63) move(W/2,H/2,minZoom())
    else frame('eu')
  }
  function zoom(rate, cx=0, cy=0) {
    const {z} = camera
    const next = clamp(z*rate,minZoom(),maxZoom())
    camera.x += cx*(1/z-1/next)
    camera.y += cy*(1/z-1/next)
    camera.z = next
    camera.mode = null
    paint()
  }
  const selection = targets.join(' ')
  const newTargets = targets.length && selection!==state.targetKey
  const offScreen = camera && newTargets && targets.every(id =>
    Math.abs(xy[id][0]-camera.x)*camera.z > width()/2 ||
    Math.abs(xy[id][1]-camera.y)*camera.z > height()/2)
  state.targetKey = selection
  if (camera?.mode==='valid' && (newTargets || !targets.length)) camera.mode=null
  function resize() {
    if (camera.mode) frame(camera.mode)
    else zoom(1)
  }
  if (!camera || offScreen) initialView()
  else resize()
  const observer = new ResizeObserver(resize)
  observer.observe(pane)
  state.observer = observer
  shell.querySelectorAll('[data-zoom]').forEach(btn => btn.onclick = () => zoom(+btn.dataset.zoom))
  shell.querySelectorAll('[data-frame]').forEach(btn => btn.onclick = () => frame(btn.dataset.frame))
  const locate = shell.querySelector('[data-locate]')
  locate.onchange = ()=>{
    if (locate.value) frame(locate.value)
    locate.value=''
  }
  mini.onclick = e=>{
    if (!e.detail) return frame('fit')
    const r = mini.querySelector('svg').getBoundingClientRect()
    move((e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height,Math.max(.88,camera.z))
  }
  wireRegions(shell,state,openScores)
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
    if (e.type==='pointerleave') pane.querySelectorAll('.ts-linked').forEach(n=>n.classList.remove('ts-linked'))
    pointers.delete(e.pointerId)
    drag = pointers.size ? centroid() : null
    if (!drag) pane.classList.remove('ts-drag')
  }
  pane.onclick = e => {
    if (moved && e.detail) return
    const btn = e.target.closest('[data-place]')
    if (pane.classList.contains('ts-overview') && e.detail) {
      const r = pane.getBoundingClientRect()
      const point = btn ? xy[btn.dataset.place] : [
        camera.x+(e.clientX-r.left-width()/2)/camera.z,
        camera.y+(e.clientY-r.top-height()/2)/camera.z
      ]
      move(...point,.93)
    } else if (btn) openCountry(btn.dataset.place)
  }
  pane.onfocusin = e => {
    const id = e.target.dataset.place
    if (id && e.target.matches(':focus-visible')) {
      const [x,y] = xy[id]
      move(x,y,Math.max(.85,camera.z))
    }
  }
  pane.onpointerover = e => {
    if (e.pointerType !== 'mouse') return
    const id = e.target.closest('[data-node]')?.dataset.node
    pane.querySelectorAll('.ts-linked').forEach(n=>n.classList.remove('ts-linked'))
    if (id) pane.querySelectorAll(`[data-ends~="${id}"]`).forEach(n=>n.classList.add('ts-linked'))
  }
}

// This is a local display preference. It never changes legal targets or scoring.
function wireRegions(shell,state,openScores) {
  const board = shell.querySelector('.ts-board')
  const tabs = board.querySelectorAll('[data-area]')
  const all = board.querySelector('[data-all-areas]')
  const scores = board.querySelector('[data-scores]')
  const selected = state.areas ??= new Set(allAreas)
  const complete = area => (groups[area] || [area]).every(k=>selected.has(k))
  function paint() {
    all.checked = selected.size===allAreas.length
    all.indeterminate = !all.checked && selected.size>0
    tabs.forEach(btn=>{
      const area = btn.dataset.area
      const partial = groups[area]?.some(k=>selected.has(k))
      btn.setAttribute('aria-pressed',complete(area) ? 'true' : partial ? 'mixed' : 'false')
    })
    board.classList.toggle('ts-filtered',!all.checked)
    const matches = new Set()
    board.querySelectorAll('[data-region]').forEach(btn=>{
      const {place,region} = btn.dataset
      // A shared country remains visible while either half is selected.
      const area = complete(region) ? region : membership[place].find(k=>selected.has(k))
      btn.classList.toggle('ts-match',!!area)
      if (area) {
        matches.add(place)
        btn.style.setProperty('--spot',colors[area][1])
        btn.style.setProperty('--spot-ink',colors[area][0])
      }
    })
    board.querySelectorAll('[data-ends]').forEach(line=>{
      line.classList.toggle('ts-internal',line.dataset.ends.split(' ').every(id=>matches.has(id)))
    })
    const areas = new Set([...selected].map(k=>{
      if (groups.eu.includes(k)) return 'eu'
      if (k==='sea' && selected.has('as')) return 'as'
      return k
    }))
    const focus = areas.size===1 ? [...areas][0] : undefined
    scores.title = focus ? '优先查看'+(regions[focus] || subregions[focus])+'计分' : '查看所有区域计分'
    scores.onclick = () => openScores(focus)
  }
  tabs.forEach(btn=>btn.onclick=()=>{
    const area = btn.dataset.area, remove = complete(area)
    for (const key of groups[area] || [area]) {
      if (remove) selected.delete(key)
      else selected.add(key)
    }
    paint()
  })
  all.onchange = () => {
    selected.clear()
    if (all.checked) allAreas.forEach(key=>selected.add(key))
    paint()
  }
  paint()
}

function regionButtons() {
  function tab(id) {
    const name = regions[id] || subregions[id]
    return tag(name,`data-area="${id}" aria-pressed="true" style="--swatch:${colors[id][1]}"`,
      subregions[id] ? 'ts-subarea' : '')
  }
  return `<div class="ts-areas" role="group" aria-label="高亮区域">
    <label class="ts-all-areas" title="显示所有地区或清空选择"><input type="checkbox" data-all-areas aria-label="显示所有地区" checked>全部</label>
    <div class="ts-area-group" role="group" aria-label="欧洲及子地区">${tab('eu')}${tab('west')}${tab('east')}</div>
    <div class="ts-area-group" role="group" aria-label="亚洲及子地区">${tab('as')}${tab('sea')}</div>
    ${tab('me')}${tab('af')}${tab('ca')}${tab('sa')}
    ${tag(icon('score')+'<span>区域</span>计分','data-scores aria-label="区域计分"','ts-scores')}
  </div>`
}

function chinaMarker(v,targets) {
  if (!v.civilWar) return ''
  const p = v.chinaPoints || 0, active = targets.includes('china')
  const label = `中国内战，苏联影响力 ${p} / 3${active?'，可操作':''}`
  return tag(`<span class="ts-label"><b>中国内战</b></span>
    <span class="ts-chips"><span class="ts-f0 ${p===3?'ts-hold':''}">${p} / 3</span></span>`,
    `data-place="china" data-node="china" aria-label="${label}" title="${label}" style="left:${xy.china[0]}px;top:${xy.china[1]}px"`,
    `ts-country ts-china${active?' ts-legal':''}`)
}

function legend() {
  return `<details class="ts-key">
    <summary>图例</summary>
    <div>
      <span><i></i>同区相邻</span>
      <span><i class="ts-sample-cross"></i>跨区相邻</span>
      <span><i class="ts-sample-ussr"></i>相邻苏联</span>
      <span><i class="ts-sample-us"></i>相邻美国</span>
      <span><b>金色框</b>可选目标</span>
      <span><strong>红底稳定度</strong>战场国</span>
    </div>
  </details>`
}

export function mapBoard(v,targets) {
  const markers = ids.map(id => {
    const c = countries[id], [x,y] = xy[id]
    const owner = control(v,id), active = targets.includes(id)
    const group = membership[id].filter(k=>subregions[k])
    const ribbon = group.map(k=>colors[k][1]).join(',')
    const accent = group.length===2 ? 'linear-gradient(90deg,'+colors.east[1]+' 50%,'+colors.west[1]+' 50%)' : ribbon
    const label = `${c.name}，${[regions[c.region],...group.map(k=>subregions[k])].join(' · ')}，${c.bg?'战场国，':''}稳定度 ${c.stability}，苏联 ${v.inf[id][0]}，美国 ${v.inf[id][1]}${active ? '，可操作' : ''}`
    return tag(`<span class="ts-label"><b>${esc(c.name)}</b><i>${c.stability}</i></span>
      <span class="ts-chips">${v.inf[id].map((n,i) => `<span class="ts-f${i} ${owner===i?'ts-hold':''}">${n||'·'}</span>`).join('')}</span>`,
      `data-place="${id}" data-node="${id}" data-region="${c.region}" data-subregions="${group.join(' ')}" aria-label="${label}" title="${label}" style="left:${x}px;top:${y}px;--country:${colors[c.region][0]};--ribbon:${accent || colors[c.region][1]};--letters:${Math.max(11,Math.min(19,Math.floor(78/c.name.length)))}px"`,
      `ts-country${c.bg?' ts-bg':''}${active?' ts-legal':''}`)
  })
  return `<section class="ts-board" aria-label="世界地图">
    ${regionButtons()}
    <div class="ts-viewport"><div class="ts-paper">
      <div class="ts-print"></div>
      <span class="ts-ocean" style="top:38%;left:5%">太平洋</span>
      <span class="ts-ocean" style="top:29%;left:27%">大西洋</span>
      <span class="ts-ocean" style="top:78%;left:67%">印度洋</span>
      <div class="ts-mast"><b>冷战热斗</b><span>TWILIGHT STRUGGLE</span></div>
      ${links[Number(!!v.civilWar)]}
      ${['ussr','us'].map((id,i) => `<span data-node="${id}" class="ts-super ts-f${i}" style="left:${xy[id][0]}px;top:${xy[id][1]}px">★　${sides[i]}　★</span>`).join('')}
      ${markers.join('')}${chinaMarker(v,targets)}
    </div></div>
    <div class="ts-tools">
      ${tag(icon('minus'),'data-zoom=".74" aria-label="缩小地图"')}
      ${tag(icon('plus'),'data-zoom="1.35" aria-label="放大地图"')}
      ${tag(icon('fit')+'<span>全图</span>','data-frame="fit" aria-label="查看全图" title="查看全图，点击地图放大"')}
      ${locator()}
      ${targets.length ? tag(icon('focus')+'<span>目标</span>','data-frame="valid" aria-label="定位可选国家" title="显示全部可选国家"'):''}
      ${tag(icon('help'),'data-info="guide" aria-label="地图与规则速查"')}
    </div>
    ${legend()}
  </section>`
}

export function detailsCountry(v,id) {
  if (id==='china' && v.civilWar) {
    return `<div class="ts-details"><h2>中国内战</h2>
      <p>特殊区域 · 仅与苏联相邻，不参与亚洲计分。</p>
      <div class="ts-standing"><span class="ts-f0">苏联影响力 ${v.chinaPoints || 0} / 3</span></div>
      <p>${v.china==null?'只有苏联可以消耗行动点在此放置影响力。累计达到 3 点时，苏联获得正面朝上的中国牌，可立即使用。':`内战已结束。中国牌当前由${sides[v.china]}持有。`}</p>
    </div>`
  }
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
