import {illustrations} from './brass-art.js'
import {types,tiles,names,cities,income,maxIncome} from '../games/brass-data.mjs'
import {tally,ranking,cardName,price} from '../games/brass.mjs'
import {icon,colors} from './brass-board.js'

const esc=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const title={guide:'行动指引',gallery:'规则书图鉴',mat:'玩家板',scores:'计分',market:'市场',logs:'行动记录'}
const roman=['','Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ','Ⅶ','Ⅷ']
const bonus={cash:'获得 £5',vp3:'获得 3 分',vp4:'获得 4 分',income:'收入前进 2 格',develop:'免费研发 1 块'}
const label=(r,i)=>'<span class="bp-person"><b style="background:'+colors[i]+'">'+(i+1)+'</b>'+esc(r.players[i])+'</span>'
const btn=(k,txt,active=false)=>'<button type="button" data-bp="'+k+'" aria-pressed="'+active+'">'+txt+'</button>'
const samples={stoke:'斯托克',derby:'德比',birmingham:'伯明翰',beer:'酿酒厂',pottery:'陶瓷厂','cotton-goods':'棉纺厂 / 制造厂','wild-location':'万能地点','wild-industry':'万能产业','card-back':'牌背'}
const characters={35:'理查德·阿克莱特',39:'伊桑巴德·布鲁内尔',43:'伊丽莎·廷斯利',47:'乔治·斯蒂芬森',91:'詹姆斯·瓦特',95:'亨利·贝塞麦',99:'罗伯特·欧文',103:'埃莉诺·科德'}
function gallery(){
  const picture=(key,caption)=>illustrations.includes(key)?`<figure><img loading="lazy" src="/art/brass/${key}.webp" alt="${caption}"><figcaption>${caption}</figcaption></figure>`:''
  return btn('mat','‹ 返回玩家板')+
    (illustrations.includes('board-night')?'<h3>夜间地图 <small>点图放大，再点还原</small></h3><div class="bp-zoom"><button data-bp="zoom" aria-label="缩放夜间地图"><img src="/art/brass/board-night.webp" alt="伯明翰夜间地图"></button></div>':'')+
    '<h3>卡牌示例</h3><div class="bp-gallery">'+Object.entries(samples).map(([k,n])=>picture(k,n)).join('')+'</div>'+
    '<h3>工业先驱</h3><div class="bp-gallery">'+Object.entries(characters).map(([k,n])=>picture('portrait-'+k,n)).join('')+'</div>'+
    '<p>选自玩家提供的 Roxley 规则书。图鉴为印刷版示例，游戏数据依据零售版玩家板。</p>'
}
function mat(r,i){
  const v=r.view,p=v.players[i]
  let next=p.pos+1
  while(next<=maxIncome&&income(next)===income(p.pos))next++
  const left=14-Object.values(v.links).filter(s=>s===i).length
  const summary='<div class="bp-summary"><b>现金 £'+p.money+'</b><b>'+p.vp+' 分</b><b>收入 £'+income(p.pos)+'</b><span>第 '+p.pos+' 格 · '+(next<=maxIncome?'再走 '+(next-p.pos)+' 格升级':'已达上限')+'</span><span>剩余线路 '+left+'</span><span>弃牌顶 '+(p.top?cardName(p.top):'无')+'</span></div>'
  const rows=types.map(k=>{
    const pos=p.stock[k],t=tiles[k][pos]
    const levels=[]
    for(const piece of tiles[k]){
      const last=levels.at(-1)
      if(last?.piece.level===piece.level)last.count++
      else levels.push({piece,count:1})
    }
    let index=0
    const cards=levels.map(({piece:x,count})=>{
      index+=count
      const remaining=Math.min(count,Math.max(0,index-pos))
      const active=t?.level===x.level
      const cost=['£'+x.cost,x.coal&&x.coal+'煤',x.iron&&x.iron+'铁'].filter(Boolean)
      const unit=x.output?(k==='beer'?(v.era==='canal'?1:2)+'酒':x.output+(k==='coal'?'煤':'铁')):x.beer+'酒'
      return `<div class="bp-tile ${!remaining?'bp-past':active?'bp-next':''}">
        <strong>${roman[x.level]}<small>余 ${remaining}/${count}</small></strong>
        <span>${cost.join(' ')}</span><span>${x.output?'产出 ':'出售需 '}${unit}</span>
        <span>${x.vp} 分 · ${x.links} 路</span><span>收入 +${x.income} 格</span>
        ${!x.canal?'<em>限铁路</em>':!x.rail?'<em>限运河</em>':''}${x.develop?'':'<em>不可研发</em>'}
      </div>`
    }).join('')
    return `<section><h3>${icon(k)} ${names[k]}<small>${t?(t[v.era]?'下一块 '+roman[t.level]:'本时代不可建'):'已用完'}</small></h3><div class="bp-track">${cards}</div></section>`
  }).join('')
  return '<div class="bp-switch">'+r.players.map((_,j)=>btn('p'+j,label(r,j),i===j)).join('')+(illustrations.length?btn('gallery','规则书图鉴 ↗'):'')+'</div>'+summary+
    '<p>高亮的是下一块。路代表翻面后相邻线路可得的分数。收入按格数提升。</p>'+rows
}
function market(r){
  const v=r.view
  const supply=['coal','iron'].map(k=>{
    const cap=k==='coal'?14:10
    const rate=price(v,k)
    return `<h3>${icon(k)} ${k==='coal'?'煤炭':'铁'} · ${v.market[k]} / ${cap} <small>购入 £${rate} / 块</small></h3>
      <div class="bp-prices">${Array.from({length:cap/2},(_,i)=>'<div>£'+(i+1)+'<br>'+[0,1].map(j=>'<i class="'+(2*i+j<cap-v.market[k]?'bp-vacant':k)+'"></i>').join('')+'</div>').join('')}</div>`
  }).join('')
  return supply+'<p>空格可供新建矿厂出售。煤须连到任一外部市场，铁无须连接。市场售罄后仍可买煤 £8、铁 £6。</p><h3>商人订单</h3>'+
    v.merchants.map(m=>`<div class="bp-row"><strong>${cities[m.city].name}</strong><span>${m.types.length===3?'任意商品':names[m.types[0]]||'空白'}</span><span>${m.beer?'有酒 · '+bonus[cities[m.city].bonus]:m.types.length?'无酒':'—'}</span></div>`).join('')+
    '<p>只在消耗该商人啤酒时获得对应奖励。空白板块不可交易，外部市场仍可购买煤炭并为相邻线路贡献 2 分。</p>'
}
function scores(r,receipt){
  const v=r.view
  const over=r.status!=='playing'
  const tables=v.settlements.slice()
  if(!over&&!receipt)tables.push({era:v.era,rows:tally(v),preview:true})
  const message=r.result?'<p class="bp-result">'+esc(r.result.reason)+'</p>':''
  const blocks=tables.reverse().map(t=>{
    const order=(v.intro||t.era==='rail')?ranking(v,t.rows):
      t.rows.map((_,i)=>i).sort((a,b)=>t.rows[b].total-t.rows[a].total)
    const rows=order.map(i=>{
      const stat=t.rows[i]
      return `<details><summary>${label(r,i)}<span>${stat.before}</span><span>+${stat.network}</span><span>+${stat.industry}</span>${v.intro?'<span>'+(stat.extra>0?'+':'')+stat.extra+'</span>':''}<b>${stat.total}</b></summary>
        <div class="bp-detail">${stat.details.map(([item,n])=>'<div class="bp-row"><span>'+esc(item)+'</span><b>'+(n>0?'+':'')+n+'</b></div>').join('')||'没有得分项目'}</div></details>`
    }).join('')
    return '<section class="'+(v.intro?'bp-intro':'')+'"><h3>'+(t.era==='canal'?'运河时代':'铁路时代')+(t.preview?' · 现在结算的预估':' · 已结算')+'</h3><div class="bp-columns"><span>玩家</span><span>已有</span><span>线路</span><span>产业</span>'+(v.intro?'<span>教学</span>':'')+'<span>合计</span></div>'+rows+'</section>'
  }).join('')
  return message+blocks+(v.intro?'<p>教学局只玩运河时代。每 £4 加 1 分，最多 15 分。加上收入等级，负值扣分。已翻面的二级及以上产业再计一次分。</p>':'')+'<p>展开玩家行可查每条线路和产业的分数。已有分数含商人奖励及此前结算。终局同分依次比较收入等级和现金。</p>'+
    v.players.map((p,i)=>'<div class="bp-row">'+label(r,i)+'<span>收入 £'+income(p.pos)+'</span><span>现金 £'+p.money+'</span></div>').join('')
}
function logBook(r){
  const replay=r.view.receipts?.length?btn('history','回放全部行动 · '+r.view.receipts.length+' 条'):''
  return '<div class="bp-switch">'+replay+'</div><div class="bp-record">'+r.logs.map((msg,i)=>'<div><small>'+(i+1)+'</small><span>'+esc(msg)+'</span></div>').reverse().join('')+'</div>'
}
let active,seen=new Set()
function close(){
  if(active){active.dlg.close();active.dlg.remove();active=null}
}
function show(room,kind,seat,headline='',guide=''){
  close()
  const dlg=document.createElement('dialog')
  dlg.id='brass-ledger'
  dlg.setAttribute('aria-labelledby','bp-title')
  active={room,dlg,kind,seat,headline}
  const body=kind==='guide'?guide:kind==='gallery'?gallery():kind==='mat'?mat(room,seat):kind==='market'?market(room):kind==='logs'?logBook(room):scores(room,headline)
  dlg.innerHTML=`<div class="bp-head"><h2 id="bp-title">${headline||title[kind]}</h2>
    <button data-bp="close" aria-label="关闭">×</button></div>
    <div class="bp-body">${body}</div>${headline?'<button class="bp-confirm" data-bp="accept">'+(room.status==='playing'?'继续铁路时代':'知道了')+'</button>':''}`
  dlg.onclick=e=>{
    const k=e.target.closest('[data-bp]')?.dataset.bp
    if(k==='accept'){
      const key=settlementKey(room)
      seen.add(key)
      try{localStorage.setItem(key,'1')}catch{}
      close()
    }else if(k==='close')close()
    else if(k==='history'){
      close()
      document.querySelector('.bb-last[data-bb=replay]')?.click()
    }
    else if(k==='gallery'||k==='mat')show(active.room,k,seat)
    else if(k==='zoom')e.target.closest('button').classList.toggle('bp-magnified')
    else if(k?.startsWith('p'))show(room,'mat',Number(k.slice(1)))
    else if(e.target===dlg){
      const z=dlg.getBoundingClientRect()
      if(e.clientX<z.left||e.clientX>z.right||e.clientY<z.top||e.clientY>z.bottom)close()
    }
  }
  dlg.oncancel=()=>close()
  document.body.append(dlg)
  dlg.showModal()
}
if(typeof window!=='undefined')window.addEventListener('hashchange',close)
export function openPanel(room,kind,seat=room.seat,guide=''){
  show(room,kind,Number.isInteger(seat)?seat:room.seat,'',guide)
}
const settlementKey=r=>['brass-result-v2',r.id,r.createdAt,r.seat,r.view.settlements.length,r.status].join(':')
export function checkSettlement(room){
  const key=settlementKey(room)
  // Opening a report is not acknowledgement. An interrupted review must
  // reappear after reload, without interrupting later turns after acceptance.
  const hasResult=room.view.settlements.length||room.result
  if(hasResult&&!seen.has(key)){
    try{if(localStorage.getItem(key))seen.add(key)}catch{}
  }
  if(hasResult&&!seen.has(key)){
    if(active?.headline&&settlementKey(active.room)===key)return
    show(room,'scores',room.seat,room.result?'终局结算':'运河时代结算')
  }else if(active?.kind==='gallery'){active.room=room}
  else if(active&&active.kind!=='guide'&&active.room.version!==room.version){
    const {dlg,kind,seat,headline}=active
    const top=dlg.querySelector('.bp-body').scrollTop
    show(room,kind,seat,headline)
    active.dlg.querySelector('.bp-body').scrollTop=top
  }
}
