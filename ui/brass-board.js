// All game coordinates and hit areas use the same vector space. Geography
// is compressed east-west so the Midlands fill a landscape play area.
import {cities, edges, names, tiles} from '../games/brass-data.mjs'

export const colors=['#126289','#b13c29','#33734d','#7a468a']
const width=1600,height=1040
const xy={
  warrington:[328,86],stoke:[617,88],leek:[886,76],belper:[1192,80],nottingham:[1466,139],
  stone:[440,222],uttoxeter:[834,216],derby:[1209,237],
  stafford:[344,367],burton:[1027,373],north:[148,474],cannock:[603,382],
  wolverhampton:[488,542],walsall:[838,550],tamworth:[1228,463],nuneaton:[1441,587],
  shrewsbury:[136,580],coalbrookdale:[286,695],dudley:[672,692],birmingham:[1031,715],coventry:[1454,781],
  kidderminster:[452,805],redditch:[920,877],south:[141,808],worcester:[486,965],
  gloucester:[726,957],oxford:[1262,931]
}
const roman=['','I','II','III','IV','V','VI','VII','VIII']
const bonuses={vp3:'3 分',vp4:'4 分',cash:'£5',income:'收入 +2',develop:'研发'}
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const glyphs={
  cotton:`<path fill="#e7b792" d="M9 9h22v22H9z"/>
    <path fill="#c66c50" d="M7 4h26v6H7zM7 30h26v6H7z"/>
    <path stroke="#a54c41" fill="none" d="m10 20 20-6m-20 12 20-6m-14 10 14-4"/>`,
  coal:`<path fill="#3f4a54" d="m6 17 4-7 6 1 5-6 5 7 5-1 5 7"/>
    <path fill="#79858b" d="M3 17h34l-5 12H8z"/>
    <path fill="#333b40" d="M8 32a4 4 0 1 1 8 0 4 4 0 1 1-8 0m16 0a4 4 0 1 1 8 0 4 4 0 1 1-8 0"/>
    <path stroke="#bec5b6" d="M14 20v6m6-6v6m6-6v6"/>`,
  iron:`<path fill="#7a939c" d="M3 9h17l3-3h14v11l-7 2-4 6 7 4v4H10v-4l7-3v-8C10 18 7 16 3 9Z"/>
    <path fill="#9fbfc6" d="M21 6h16v6H21Z"/><path d="M14 30h14"/>`,
  beer:`<path fill="#d89339" d="M10 5Q20 2 30 5Q37 20 30 35Q20 38 10 35Q3 20 10 5Z"/>
    <path fill="none" d="M17 5Q13 19 17 35M24 5Q28 19 24 35" stroke="#a5541c" stroke-width="1.5"/>
    <path fill="#70614b" d="M8 10q12-3 24 0l1 4q-13-3-26 0zm-1 16q13 3 26 0l-1 4q-12 3-24 0z"/>`,
  goods:`<path fill="#aa713e" d="M4 10 19 4l17 6v22l-16 5-16-5Z"/>
    <path fill="#d9984b" d="m4 10 16 5v22L4 32Z"/>
    <path fill="#f4c578" d="M4 10 19 4l17 6-16 5Z"/><path d="m5 12 14 22M5 32l14-16m1 19 15-23m0 19L21 16" fill="none"/>`,
  pottery:`<path fill="#c36846" d="M14 4h12v4c-8 7 6 9 6 17q0 7-7 11H15q-7-5-7-11c0-8 14-10 6-17Z"/>
    <path fill="#f2c278" d="M10 19q10 3 20 0l2 5q-12 3-24 0Z"/><path d="M14 8h12M12 32h16"/>`
}
const glyph=type=>`<g stroke="#40372e" stroke-linejoin="round" stroke-width="2.2">${glyphs[type]||''}</g>`
export const icon=type=>`<svg class="bb-glyph" viewBox="0 0 40 40" width="1em" height="1em" aria-hidden="true">${glyph(type)}</svg>`
const use=(type,x,y,w)=>`<use href="#bmb-${type}" x="${x-w/2}" y="${y-w/2}" width="${w}" height="${w}"/>`
const txt=(x,y,s,size,fill='#493827',attrs='')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${attrs}>${esc(s)}</text>`
const plate=(x,y,w,h,fill,line,sw=2,r=6)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${line}" stroke-width="${sw}"/>`

// Hand-drawn miniature motifs and deterministic hatchwork avoid a large
// map download and stay sharp when the player zooms in.
function countryside(){
  let seed=2059
  const rand=n=>{seed=seed*16807%2147483647;return Math.floor(seed% n)}
  const forest=[[80,380],[521,325],[1012,174],[1331,109],[823,402],[1240,361],[204,569],[538,771],[989,826],[1310,727],[365,937],[1342,996],[54,762],[1490,428],[798,874]]
  const wood=forest.map(([x,y])=>Array.from({length:23},()=>{
    const h=13+rand(14)
    return `<use href="#bmb-tree" width="${h}" height="${h}" x="${x+rand(146)-73}" y="${y+rand(65)-32}"/>`
  }).join('')).join('')
  let parcels=''
  for(let y=-60;y<1300;y+=88)for(let x=-180;x<1800;x+=120){
    const cell=['#8c9466','#b89b6c','#a19365','#b7af74','#ece2ba','#8d9367'][rand(6)]
    parcels+=`<rect x="${x}" y="${y}" width="118" height="86" fill="${cell}"/><rect x="${x+6}" y="${y+5}" width="${rand(70)+38}" height="74" fill="url(#bmb-hatch)"/>`
  }
  const rivers=`M-60 260 Q146 201 144 323 T226 449 Q264 479 240 550 T267 646 T328 800 Q364 836 321 858 T385 963 T409 1090
    M559 -20Q770 57 638 144 T569 204 Q575 253 744 296 T947 320 Q1057 278 1084 350 T1311 271 T1616 261
    M1157 1090Q1266 1001 1125 942 T1075 776Q1197 704 1121 653 T924 530 T947 320`
  const compass=Array.from({length:8},(_,i)=>`<g transform="rotate(${i*45}) scale(${i%2?.6:1})"><path d="M0 -70 9 0H0Z" fill="#173f3a"/><path d="M0 -70 -9 0H0Z" fill="#be9458"/></g>`).join('')
  return `<defs>
  ${Object.keys(glyphs).map(t=>`<symbol id="bmb-${t}" viewBox="0 0 40 40">${glyph(t)}</symbol>`).join('')}
  <symbol id="bmb-tree" viewBox="0 0 24 24"><path fill="#66743e" stroke="#4c532d" d="M11 22v-4C-4 20 4 4 7 7Q14-6 17 8C24 6 23 20 13 18v4Z"/><path stroke="#d8cf99" d="M7 10v5m3-8v8m3-10v8"/></symbol>
  <pattern id="bmb-hatch" width="9" height="8" patternUnits="userSpaceOnUse"><path d="M2 0v8" stroke="#575f3d" stroke-width="1.3"/></pattern>
  <radialGradient id="bmb-sheet"><stop stop-color="#f7efd6"/><stop offset=".7" stop-color="#ede5c9"/><stop offset="1" stop-color="#d8c99e"/></radialGradient>
  <linearGradient id="bmb-ivory" x2="0" y2="1"><stop stop-color="#fff9e8"/><stop offset="1" stop-color="#eddcb9"/></linearGradient>
  <linearGradient id="bmb-ribbon" x2="0" y2="1"><stop stop-color="#895438"/><stop offset="1" stop-color="#563425"/></linearGradient>
  <pattern id="bmb-grain" patternUnits="userSpaceOnUse" width="90" height="90"><path stroke="#5b4737" stroke-width="1.1" d="${Array.from({length:190},()=>`M${rand(90)} ${rand(90)}l1 1`).join('')}"/></pattern>
  </defs>
  <clipPath id="bmb-perimeter"><rect width="1600" height="1040"/></clipPath><g clip-path="url(#bmb-perimeter)" pointer-events="none">
  <rect width="1600" height="1040" fill="url(#bmb-sheet)"/>
  <g opacity=".14" transform="rotate(-13 800 520) translate(0 -100)">${parcels}</g>
  <path stroke="#bfad80" stroke-width="22" fill="none" opacity=".48" d="${rivers}"/>
  <path stroke="#729b94" stroke-width="14" fill="none" opacity=".45" d="${rivers}"/>
  <path stroke="#f8f3d2" stroke-width="2" stroke-dasharray="19 8 3 28" fill="none" opacity=".9" d="${rivers}"/>
  <g opacity=".45">${wood}</g>
  <g transform="translate(124 135)" opacity=".8" stroke="#644a2c" stroke-width="1.6">
  <circle r="59" fill="#e9d8aa"/><circle r="52" fill="none" stroke-width="6" stroke-dasharray="1 4"/>
  <circle r="46" fill="#f4e6c0"/>${compass}<circle r="8" fill="#c8954b"/>
  <text y="-78" fill="#54381d" font-family="serif" font-size="22">N</text></g>
  <g transform="translate(1426 352)" fill="#634c34" opacity=".62">
    <path d="M-122 11h11v-46l17-13 17 13v46h6v-70l12-6 7 6v70h4v-89h14v89h9v-28L-5-33V-17L14-33V-17L33-33V11h9v-73h11V11h6v-46l21-12 18 12V11h23V16h-243Z"/>
    <path d="M-41-80q-2-19 27-15T26-107Q21-92-3-92T-41-80M45-65q6-16 29-15t37-14Q109-76 79-76T45-65"/>
    <path stroke="#efe2b8" stroke-width="7" stroke-dasharray="4 8" d="M-107-24h28m-28 13h28m0 13h-28m83-14h55m-55 13h55m29-29h37m-37 14h37m-37 14h37"/>
    <text font-family="Georgia,serif" y="45" font-size="19" letter-spacing="3">THE MIDLANDS</text>
  </g>
  <rect width="1600" height="1040" fill="url(#bmb-grain)" opacity=".18"/>
  ${plate(6,6,1588,1028,'none','#8f7149',3,8)}${plate(12,12,1576,1016,'none','#8f7149',1.3,5)}
  </g>`
}
const landscape=countryside()

// Bend routes just clear of neighbouring towns. The south brewery is on
// a spur of the Worcester route, with one shared hit target and owner.
const bends={
  'birmingham:walsall':[935,609],'birmingham:redditch':[960,787],
  'stone:burton':[730,294],'stafford:cannock':[495,331],
  'birmingham:worcester':[711,772],'birmingham:oxford':[1237,799],
  'birmingham:coventry':[1262,688],'birmingham:tamworth':[1215,569],
  'birmingham:nuneaton':[1280,658],'derby:burton':[1226,400],
  'stoke:stone':[602,175],'stone:stafford':[288,250],
  'derby:nottingham':[1390,243],'cannock:north':[334,468],
  'burton:tamworth':[1127,451],'burton:walsall':[880,426],
  'wolverhampton:dudley':[564,644],'dudley:kidderminster':[556,765],
  'wolverhampton:coalbrookdale':[318,572],'cannock:wolverhampton':[630,461],
  'worcester:gloucester':[600,935],'redditch:oxford':[1078,957],
  'redditch:gloucester':[786,838],'coalbrookdale:kidderminster':[299,812],
  'coalbrookdale:shrewsbury':[95,703],'coventry:nuneaton':[1518,699]
}
function linkShape({a,b,c}){
  const [x,y]=xy[a],[u,w]=xy[b]
  const [cx,cy]=bends[a+':'+b]||[(x+u)/2+(w-y)*.09,(y+w)/2+(x-u)*.09]
  const mx=(x+u+2*cx)/4,my=(y+w+2*cy)/4
  const d=`M${x} ${y}Q${cx} ${cy} ${u} ${w}`+(c?`M${mx} ${my}L${xy[c].join(' ')}`:'')
  return {mx,my,d}
}

const ticket=(kind,id,can,info)=>`class="bmb-hit ${can?'bmb-legal':''}" role="button" tabindex="0" data-${kind}="${id}" data-bmb="${kind}" aria-label="${esc(info)}${can?' · 可选择':''}"`
const linkGlyph={
  rail:'<path d="M-5-11-10 11M5-11 10 11M-7-6H7M-9 0H9M-11 7H11" stroke-width="3" stroke-linecap="round" stroke="currentColor" fill="none"/>',
  canal:'<path d="M-13 0H13L8 8H-8Z M-8-2 1-11V-2Z M3-2V-8L9-2Z" fill="currentColor"/>'
}
function drawLink(e,i,v,pick,room){
  const {mx,my,d}=linkShape(e)
  const owner=v.links[i],built=owner!=null,rail=v.era==='rail'
  const name=[e.a,e.b,e.c].filter(Boolean).map(id=>cities[id].name).join(' － ')
  const desc=(rail?'铁路':'运河')+' · '+name+'\n'+(built?`${owner+1} 号 ${room.players[owner]} 已铺设`:'尚未铺设')+
    (e.c?' · 单段同时连接三地':'')
  const lineColor=built?colors[owner]:rail?'#6c5540':'#356d6d'
  const leg=pick&&!built
  const ink=leg?'#ffe085':built?'#fff6da':rail?'#5e4830':'#285856'
  const bg=built?lineColor:leg?'#174940':'#fff4cf'
  const path=(color,w,more='')=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" ${more}/>`
  return `<g ${ticket('edge',i,leg,desc)}>
   ${path('transparent',47,'pointer-events="stroke"')}
   ${path(leg?'#a86714':'transparent',25,'class="bmb-edge-focus"')}
   ${path(leg?'#ffda59':'#f6eccf',21)}
   ${rail?path(lineColor,21,'stroke-dasharray="5 7"'):''}
   ${path(lineColor,rail?13:built?16:12)}
   ${path(rail?'#e7dbbb':built?'#fff1cf':'#96c7bc',rail?6:built?2:5,built&&!rail?'stroke-dasharray="15 8"':'')}
   <g transform="translate(${mx} ${my})" color="${ink}">
    <circle r="${built||leg?22:16}" fill="${bg}" stroke="${leg?'#ffd04e':built?'#fff3c9':lineColor}" stroke-width="${built||leg?4:2}"/>
    ${built?txt(0,8,owner+1,25,ink):leg?'<path d="M-10 0H10M0-10V10" stroke-width="5" stroke="currentColor" stroke-linecap="round"/>':linkGlyph[v.era]}
   </g>
  </g>`
}

function industrySlot(id,i,v,active,room) {
  const key=id+':'+i, t=v.buildings[key], city=cities[id], all=city.slots[i]
  let info=city.name+' · '+(i+1)+' 号地块\n'
  let art
  if(!t){
    info+=all.map(k=>names[k]).join(' 或 ')+(city.farm?' · 只接受产业牌或万能产业牌':'')
    art=all.length===1?use(all[0],0,0,45):use(all[0],-11,-9,35)+use(all[1],11,9,34)
  }else{
    const data=tiles[t.type][t.index],color=colors[t.owner]
    info+=`${t.owner+1} 号 ${room.players[t.owner]} · ${names[t.type]} ${roman[data.level]}\n`
    info+=t.flipped?'已翻面':t.qty?'剩余 '+t.qty+' '+({beer:'桶酒',iron:'铁',coal:'煤'})[t.type]:'待出售 · 需 '+data.beer+' 桶酒'
    info+=`\n翻面后　收入 +${data.income} 格 · ${data.vp} 分 · ${data.links} 连接`
    art=`${plate(-28,-25,56,50,t.flipped?'#f3e4bb':'#fff7da',color,5)}
      <path d="M-28 4H28V21Q28 26 24 26H-24Q-28 26-28 21Z" fill="${color}"/>
      ${use(t.type,-10,-10,30)}${txt(15,-3,roman[data.level],17,'#29251d','font-family="Georgia,serif"')}
      ${txt(-15,21,t.owner+1,20,'#fff')}
      ${t.flipped?'<path d="m4 15 6 6 11-12" fill="none" stroke="#fff5b8" stroke-linecap="round" stroke-width="4"/>':txt(11,21,t.qty?'×'+t.qty:'售',17,'#fff4ca')}`
  }
  return `<g ${ticket('slot',key,active,info)}>
    ${plate(-30,-27,60,54,active?'#fff1b0':'url(#bmb-ivory)','#5f422b')}
    ${art}
    <rect class="bmb-focus" x="-30" y="-27" width="60" height="54" rx="6"/>
  </g>`
}
function merchantSlot(id,m,i,active){
  const desc=m.types.length?m.types.map(t=>names[t]).join('、'):'空商位'
  const msg=cities[id].name+' · '+desc+'\n'+(m.beer?'可用 1 桶商人酒 · 奖励 '+bonuses[cities[id].bonus]:m.types.length?'商人酒已用尽':'可连接煤市')
  return `<g ${ticket('merchant',i,active,msg)}>
    ${plate(-42,-27,84,54,'#f7ebca','#4a4936')}
    ${m.types.length===3?txt(-10,8,'通用',22,'#374c40'):m.types.length?use(m.types[0],-13,0,43):txt(0,7,'空',22,'#967e58')}
    ${m.beer?use('beer',24,0,32):m.types.length?'<circle cx="24" r="10" fill="none" stroke="#aa9c77" stroke-width="3" stroke-dasharray="5 3"/>':''}
    <rect class="bmb-focus" x="-42" y="-27" width="84" height="54" rx="6"/>
  </g>`
}

function drawCity(id,v,valid,room){
  const {name,slots,merchant,bonus,farm}=cities[id],[x,y]=xy[id]
  const tileList=merchant?v.merchants.map((m,i)=>m.city===id?merchantSlot(id,m,i,valid.merchants.has(i)):'').filter(Boolean):
    slots.map((_,i)=>industrySlot(id,i,v,valid.slots.has(id+':'+i),room))
  const step=merchant?87:63
  const label=name+(merchant&&tileList.length?' · '+bonuses[bonus]:'')
  const fs=merchant&&tileList.length?20:name.length>=6?22:24
  const w=Math.max(tileList.length*step+8,[...label].reduce((total,char)=>total+(char.charCodeAt(0)<256?.54:1)*fs,0)+21)
  const ribbon=merchant?'#1b5148':farm?'#59622e':'url(#bmb-ribbon)'
  const ink=merchant?'#184d42':'#5c3924'
  const tilesArt=tileList.length?tileList.map((a,i)=>`<g transform="translate(${(i-(tileList.length-1)/2)*step} 15)">${a}</g>`).join(''):
    txt(0,21,'仅煤市',22,'#51685c')
  return `<g transform="translate(${x} ${y})" data-bmb-city="${id}">
    ${plate(3-w/2,-41,w,94,'#65472150','none')}
    ${plate(-w/2,-47,w,94,'#e0c18d',ink,3,7)}
    ${plate(3-w/2,-44,w-6,30,ribbon,'none',0,4)}
    ${txt(0,-20,label,fs,'#fff4d1')}
    ${tilesArt}
  </g>`
}
function position(v,{slots=[],edges:routes=[],merchants=[],room}){
  const valid={slots:new Set(slots),merchants:new Set(merchants),edges:new Set(routes)}
  return edges.map((e,i)=>e[v.era]?drawLink(e,i,v,valid.edges.has(i),room):'').join('')+
    Object.keys(cities).map(id=>drawCity(id,v,valid,room)).join('')
}

// A receipt points at map positions, not necessarily the current occupants.
// Include the whole name ribbon of every town, and all three ends of the
// southern farm route. A removed canal still has its original geometry.
function locateTargets(layer,receipt){
  if(!receipt)return
  const towns=new Set(),marks=new Map(),routes=[]
  const sources=new Set(Array.isArray(receipt.resources)?receipt.resources.map(r=>r?.[0]):[])
  for(const el of layer.querySelectorAll('[data-slot],[data-merchant]')){
    const {slot,merchant}=el.dataset
    const action=slot!==undefined?slot===receipt.slot:Number(merchant)===receipt.merchant
    if(!action&&!(slot&&sources.has(slot)))continue
    towns.add(el.closest('[data-bmb-city]').dataset.bmbCity)
    marks.set(el,action?'site':'resource')
  }
  for(const n of new Set(Array.isArray(receipt.edges)?receipt.edges:[])){
    if(!Number.isInteger(n)||!edges[n])continue
    const e=edges[n]
    for(const id of [e.a,e.b,e.c])if(id)towns.add(id)
    routes.push({n,...linkShape(e)})
  }
  if(!towns.size)return
  let left=width,right=0,top=height,bottom=0
  for(const id of towns){
    const [x,y]=xy[id]
    const half=Number(layer.querySelector(`[data-bmb-city="${id}"] rect`).getAttribute('width'))/2
    left=Math.min(left,x-half-24)
    right=Math.max(right,x+half+24)
    top=Math.min(top,y-71)
    bottom=Math.max(bottom,y+71)
  }
  return {marks,routes,left,right,top,bottom}
}

function highlight(layer,{marks,routes}){
  for(const [el,kind] of marks){
    el.dataset.bmbMark=kind
    const outline=el.querySelector('.bmb-focus').cloneNode()
    outline.setAttribute('class','bmb-ring')
    outline.setAttribute('pointer-events','none')
    el.append(outline)
  }
  const paths=routes.map(({n,d,mx,my})=>{
    const present=layer.querySelector(`[data-edge="${n}"]`)
    // The halo goes under the live link and its seat marker. A dashed line
    // only appears where an earlier era's route no longer exists.
    return `<g data-bmb-route="${n}" fill="none" stroke-linejoin="round" pointer-events="none">
      <path d="${d}" stroke="#622407" stroke-width="${present?48:22}"/>
      <path d="${d}" stroke="#ff7037" stroke-width="${present?41:16}"/>
      ${present?'':`<path d="${d}" stroke="#fff6e2" stroke-width="6" stroke-dasharray="12 9"/>`}
      <circle cx="${mx}" cy="${my}" r="29" class="bmb-ring"/>
    </g>`
  })
  if(paths.length)layer.insertAdjacentHTML('afterbegin',paths.join(''))
}

const clamp=(n,a,b)=>Math.min(Math.max(n,a),b)
const areas={'西北':[360,240],'东北':[1240,240],'中部':[800,550],'西南':[360,800],'东南':[1240,800]}
const heading=`<div class="bmb-heading"><b>工业革命 · 伯明翰</b><b class="bmb-years"></b></div>
  <div class="bmb-key">${Object.entries(names).map(([key,name])=>`<span>${icon(key)}${name}</span>`).join('')}</div>`
const controls=`<div class="bmb-tools">
  <div class="bmb-legend" role="status"></div>
  <button type="button" data-bmb-back>返回</button>
  ${Object.keys(areas).map(k=>`<button type="button" data-bmb-zone="${k}" aria-label="查看${k}区域">${k}</button>`).join('')}
  <button type="button" data-bmb-zoom="1.4" aria-label="放大地图">＋</button>
  <button type="button" data-bmb-zoom="0" aria-label="恢复全图" title="全图">
    <svg width="18" height="18" viewBox="0 0 18 18"><path fill="none" stroke="currentColor" stroke-width="1.7" d="M1 6V1H6M12 1H17V6M17 12V17H12M6 17H1V12M5 5H13V13H5Z"/></svg>
  </button>
  <button type="button" data-bmb-zoom=".714" aria-label="缩小地图">−</button>
</div>`
let current
function mount(root,id,previous){
  current?.destroy()
  root.innerHTML=`<div class="bmb-atlas"><svg class="bmb-paper" role="group" aria-label="工业区地图 · 滚轮、双指或双击空白处缩放" viewBox="0 0 ${width} ${height}">
    ${landscape}<g class="bmb-active"></g></svg>${heading}${controls}<div class="bmb-tip" role="tooltip" hidden></div></div>`
  const atlas=root.firstElementChild,svg=atlas.firstElementChild,layer=atlas.querySelector('.bmb-active'),tip=atlas.lastElementChild
  const pointers=new Map()
  const cam=previous||{x:width/2,y:height/2,ratio:1}
  const measure=()=>{
    const {width:w,height:h,left,top}=svg.getBoundingClientRect()
    const fit=Math.min(w/width,h/height)||1
    return {w,h,left,top,fit}
  }
  const show=(x,y,ratio)=>{
    tip.hidden=true
    const {w,h,fit}=measure()
    if(!w||!h)return
    cam.ratio=clamp(ratio,1,Math.max(3,1.5/fit))
    const z=fit*cam.ratio,ww=w/z,hh=h/z
    const rx=Math.min(ww/2,width/2),ry=Math.min(hh/2,height/2)
    cam.x=clamp(x,rx,width-rx)
    cam.y=clamp(y,ry,height-ry)
    svg.setAttribute('viewBox',[cam.x-ww/2,cam.y-hh/2,ww,hh].join(' '))
    atlas.classList.toggle('bmb-enlarged',cam.ratio>1.01)
    const margin=(h-height*z)/2
    atlas.classList.toggle('bmb-spare',w>=312&&margin>=40&&w<=940)
    if(margin>=40)atlas.style.setProperty('--bmb-gap',margin+'px')
  }
  function change(factor,p,q=p){
    const {w,h,left,top,fit}=measure()
    if(!factor)return show(width/2,height/2,1)
    const ratio=clamp(cam.ratio*factor,1,Math.max(3,1.5/fit))
    if(!p)return show(cam.x,cam.y,ratio)
    const dx=left+w/2,dy=top+h/2
    show(cam.x+((p.x-dx)/cam.ratio-(q.x-dx)/ratio)/fit,
         cam.y+((p.y-dy)/cam.ratio-(q.y-dy)/ratio)/fit,ratio)
  }
  function describe(target){
    if(!target||!target.isConnected){tip.hidden=true;return}
    const r=target.getBoundingClientRect(),{w,h,left,top}=measure()
    const label=target.getAttribute('aria-label')
    const change=review?.receipt.resources?.find?.(row=>row?.[0]===target.dataset.slot)
    const history=change?'本次资源 '+change[1]+' → '+change[2]+'\n':''
    tip.textContent=review?history+'当前 · '+label.replace(' · 可选择',''):label
    tip.hidden=false
    const x=r.x-left+r.width/2-tip.offsetWidth/2,y=r.y-top-tip.offsetHeight-8
    tip.style.left=clamp(x,5,w-tip.offsetWidth-5)+'px'
    tip.style.top=clamp(y<0?r.bottom-top+8:y,5,h-tip.offsetHeight-5)+'px'
  }
  const centroid=()=>{
    const [a,b=a]=pointers.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}
  }
  function choose(target){
    if(!target?.classList.contains('bmb-legal'))return describe(target)
    const k=target.dataset.bmb,n=target.dataset[k]
    if(review)describe(target)
    else tip.hidden=true
    current.select(k,k==='slot'?n:Number(n))
  }
  let moved=false,start,tooltipTimer
  svg.onpointerdown=e=>{
    if(e.button!==0)return
    clearTimeout(tooltipTimer)
    tip.hidden=true
    pointers.set(e.pointerId,e)
    start=centroid()
    moved=pointers.size>1
    // Capture on the actual target, so click still bubbles from the slot.
    e.target.setPointerCapture?.(e.pointerId)
  }
  svg.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return
    const p=centroid()
    pointers.set(e.pointerId,e)
    const q=centroid()
    if(!moved&&Math.hypot(q.x-start.x,q.y-start.y)<5)return
    moved=true
    change(p.d?q.d/p.d:1,p,q)
  }
  svg.onlostpointercapture=svg.onpointercancel=svg.onpointerup=e=>pointers.delete(e.pointerId)
  svg.onclick=e=>{
    if(moved&&e.detail)return
    choose(e.target.closest('[data-bmb]'))
  }
  svg.ondblclick=e=>{
    if(!e.target.closest('.bmb-legal'))change(cam.ratio>1.05?0:Math.max(1.8,.85/measure().fit),e)
  }
  svg.onwheel=e=>{
    e.preventDefault()
    clearTimeout(tooltipTimer)
    change(Math.exp(-e.deltaY*.002),e)
  }
  svg.onpointerover=e=>{
    if(e.pointerType!=='mouse'||pointers.size)return
    const node=e.target.closest('[data-bmb]')
    if(!node||node.contains(e.relatedTarget))return
    clearTimeout(tooltipTimer)
    tooltipTimer=setTimeout(()=>describe(node),275)
  }
  svg.onpointerout=e=>{
    const node=e.target.closest('[data-bmb]')
    if(e.pointerType!=='mouse'||!node||node.contains(e.relatedTarget))return
    clearTimeout(tooltipTimer)
    tip.hidden=true
  }
  svg.onfocusin=e=>{
    if(pointers.size||!e.target.matches(':focus-visible'))return
    const target=e.target.closest('[data-bmb]')
    if(!target)return
    const box=(target.querySelector('circle')||target).getBoundingClientRect()
    const {left,top,w,h}=measure()
    if(box.left<left||box.top<top||box.right>left+w||box.bottom>top+h)change(0)
    describe(target)
  }
  svg.onfocusout=()=>{tip.hidden=true}
  svg.onkeydown=e=>{
    if(e.key==='Escape')tip.hidden=true
    if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(e.target.closest('[data-bmb]'))}
  }
  for(const button of atlas.querySelectorAll('[data-bmb-zoom]'))button.onclick=()=>change(+button.dataset.bmbZoom)
  for(const button of atlas.querySelectorAll('[data-bmb-zone]'))button.onclick=()=>{
    const {w,h,fit}=measure()
    show(...areas[button.dataset.bmbZone],Math.min(w/840,h/630)/fit)
  }
  const legend=atlas.querySelector('.bmb-legend')
  let review
  function fitReview(){
    const {left,right,top,bottom}=review.targets
    const {w,h,fit}=measure()
    show((left+right)/2,(top+bottom)/2,Math.min(w/(right-left),h/(bottom-top),1.55)/fit)
  }
  function resetReview(back=false){
    if(!review)return
    const {before,onBack}=review
    review=null
    atlas.classList.remove('bmb-locating')
    for(const el of layer.querySelectorAll('[data-bmb-mark]')){
      delete el.dataset.bmbMark
      el.querySelector('.bmb-ring').remove()
    }
    layer.querySelectorAll('[data-bmb-route]').forEach(el=>el.remove())
    legend.replaceChildren()
    show(before.x,before.y,before.ratio)
    if(back)onBack?.()
  }
  function locate(receipt,onBack){
    const targets=locateTargets(layer,receipt)
    resetReview()
    if(!targets)return false
    clearTimeout(tooltipTimer)
    review={before:{...cam},targets,onBack,receipt}
    const kinds=new Set(targets.marks.values())
    const era=receipt.era==='canal'?'运河':receipt.era==='rail'?'铁路':''
    legend.innerHTML=`<b>${era}回看</b>`+
      (targets.routes.length||kinds.has('site')?'<span>行动</span>':'')+
      (kinds.has('resource')?'<span class="bmb-resource">资源</span>':'')
    atlas.classList.add('bmb-locating')
    highlight(layer,targets)
    fitReview()
    // The replay dialog closes immediately after locate() returns.
    queueMicrotask(()=>{if(review&&atlas.isConnected)backButton.focus({preventScroll:true})})
    return true
  }
  const backButton=atlas.querySelector('[data-bmb-back]')
  backButton.onclick=()=>resetReview(true)
  atlas.onkeydown=e=>{if(review&&e.key==='Escape')resetReview(true)}
  const observer=new ResizeObserver(()=>{
    if(review)fitReview()
    else change(1)
  })
  observer.observe(svg)
  change(1)
  return {id,atlas,cam,layer,tip,locate,resetReview,destroy:()=>{clearTimeout(tooltipTimer);observer.disconnect()}}
}
export function renderBoard(root,v,picks){
  const id=picks.room.id
  current?.resetReview()
  if(current?.atlas.parentNode!==root||current.id!==id)
    current=mount(root,id,current?.id===id?current?.cam:null)
  current.atlas.querySelector('.bmb-years').textContent='英格兰中部 · '+(v.era==='canal'?'1770 – 1830':'1830 – 1870')
  current.select=picks.select
  current.tip.hidden=true
  current.layer.innerHTML=position(v,picks)
}

export function locateAction(root,receipt,onBack){
  if(!current||current.atlas.parentNode!==root)return false
  return current.locate(receipt,onBack)
}
