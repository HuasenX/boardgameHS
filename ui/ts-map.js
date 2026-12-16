import {countries,ids,control} from '../games/ts-map.mjs'

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c])
const sides = ['苏联','美国']
const regions = {eu:'欧洲',as:'亚洲',me:'中东',af:'非洲',ca:'中美洲',sa:'南美洲'}
const subregions = {east:'东欧',west:'西欧',sea:'东南亚'}
const within = {east:'eu',west:'eu',sea:'as'}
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
  focus:'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
  branch:'M6 9l6 6 6-6'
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
  return [(r+l)/2,(t+b)/2,r-l+186,b-t+130]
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
    camera = state.camera = {x,y,z:clamp(Math.min(width()/w,height()/h),minZoom(),1.17)}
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
  shell.querySelectorAll('[data-frame]').forEach(btn => btn.onclick = () => frame(btn.dataset.frame))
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
    if (btn) {
      const id = btn.dataset.place
      if (camera.z < .47 && e.detail && !targets.includes(id)) {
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
    const id = e.target.closest('[data-node]')?.dataset.node
    pane.querySelectorAll('.ts-linked').forEach(n=>n.classList.remove('ts-linked'))
    if (id) pane.querySelectorAll(`[data-ends~="${id}"]`).forEach(n=>n.classList.add('ts-linked'))
  }
}

// Regional inspection is independent of the camera. Subregions reuse the same
// membership flags as the game, including Finland and Austria in both halves.
function regionMatches(id,area) {
  const c = countries[id]
  if (!c) return false // China is a variant track, not a scoring country.
  return c.region===area || (Object.hasOwn(subregions,area) && c[area])
}

function wireRegions(shell,state,openScores) {
  const board = shell.querySelector('.ts-board')
  const tabs = board.querySelectorAll('[data-area]')
  const scores = board.querySelector('[data-scores]')
  function select(area) {
    state.area = area
    const parent = within[area] || area
    tabs.forEach(btn=>{
      const k = btn.dataset.area
      btn.setAttribute('aria-pressed',String(k===area))
      if (btn.hasAttribute('aria-expanded')) btn.setAttribute('aria-expanded',String(k===parent))
    })
    board.querySelectorAll('[data-children]').forEach(el=>{
      el.hidden = el.dataset.children!==parent
    })
    board.classList.toggle('ts-filtered',!!area)
    if (area) {
      board.style.setProperty('--spot',colors[area][1])
      board.style.setProperty('--spot-ink',colors[area][0])
    }
    board.querySelectorAll('[data-place]').forEach(btn=>{
      btn.classList.toggle('ts-match',!!area && regionMatches(btn.dataset.place,area))
    })
    board.querySelectorAll('[data-ends]').forEach(line=>{
      line.classList.toggle('ts-internal',!!area && line.dataset.ends.split(' ').every(id=>regionMatches(id,area)))
    })
    scores.title = area ? '查看'+(regions[area] || subregions[area])+'所属区域计分' : '查看所有区域计分'
  }
  tabs.forEach(btn=>btn.onclick=()=>{
    const area = btn.dataset.area
    select(state.area===area || within[state.area]===area ? null : area)
  })
  scores.onclick = () => {
    if (!state.area) openScores()
    else openScores(state.area==='sea'?'sea':within[state.area] || state.area)
  }
  select(state.area || null)
}

function regionButtons() {
  function tab(id,name,branch=false) {
    return tag(`<i aria-hidden="true"></i>${name}${branch?icon('branch'):''}`,
      `data-area="${id}" aria-pressed="false" ${branch?'aria-expanded="false"':''} style="--swatch:${colors[id][1]}"`)
  }
  return `<div class="ts-areas" role="group" aria-label="高亮区域">
    ${Object.entries(regions).map(([key,label])=>{
      const children = Object.keys(within).filter(id=>within[id]===key)
      if(!children.length) return tab(key,label)
      return `<div class="ts-parent-tab">${tab(key,label,true)}
        <div class="ts-subareas" data-children="${key}" role="group" aria-label="${label}子区域" hidden>
          ${children.map(id=>tab(id,subregions[id])).join('')}
        </div>
      </div>`
    }).join('')}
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
      <span><strong>深色栏</strong>战场国</span>
    </div>
  </details>`
}

export function mapBoard(v,targets,local) {
  const markers = ids.map(id => {
    const c = countries[id], [x,y] = xy[id]
    const owner = control(v,id), active = targets.includes(id)
    const group = Object.keys(subregions).filter(k=>c[k])
    const ribbon = group.map(k=>colors[k][1]).join(',')
    const accent = group.length===2 ? 'linear-gradient(90deg,'+colors.east[1]+' 50%,'+colors.west[1]+' 50%)' : ribbon
    const label = `${c.name}，${[regions[c.region],...group.map(k=>subregions[k])].join(' · ')}，稳定度 ${c.stability}，苏联 ${v.inf[id][0]}，美国 ${v.inf[id][1]}${active ? '，可操作' : ''}`
    return tag(`<span class="ts-label"><b>${esc(c.name)}</b><i>${c.stability}</i></span>
      <span class="ts-chips">${v.inf[id].map((n,i) => `<span class="ts-f${i} ${owner===i?'ts-hold':''}">${n||'·'}</span>`).join('')}</span>`,
      `data-place="${id}" data-node="${id}" data-region="${c.region}" data-subregions="${group.join(' ')}" aria-label="${label}" title="${label}" style="left:${x}px;top:${y}px;--country:${colors[c.region][0]};--ribbon:${accent || colors[c.region][1]};--letters:${Math.max(11,Math.min(19,Math.floor(78/c.name.length)))}px"`,
      `ts-country${c.bg?' ts-bg':''}${active?' ts-legal':''}${local?.area && regionMatches(id,local.area)?' ts-match':''}`)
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
      ${tag(icon('fit'),'data-frame="fit" aria-label="适应窗口" title="适应窗口"')}
      ${targets.length ? tag(icon('focus')+'目标','data-frame="valid" aria-label="定位可选国家"'):''}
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
