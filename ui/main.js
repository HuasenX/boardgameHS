import {openPractice,closePractice} from './table-practice.js'
import {tutorial,lessonLabel} from './tutorial.js'
import {disposeFeed} from './action-feed.js'
import {cursor,unpack,waitingForOpponent} from './room-sync.js'
import { games } from '../games/index.mjs'
import * as twilight from './ts.js'
import * as brass from './brass.js'
import * as poles from './table.js'
import * as classic from './classic.js'
import { extraCatalogue } from './extra-catalogue.js'

const catalogue = {
  twilight:{practice:()=>import('./learn-twilight-cards.js'),practiceName:'逐张演练',learn:()=>import('./learn-twilight.js'),title:'冷战热斗',type:'策略',time:'120–180',level:'困难',line:'执掌美国或苏联，在十个回合的历史事件与全球博弈中争夺影响力。',cover:'space',poster:'poles',ui:twilight},
  brass:{learn:()=>import('./learn-brass.js'),title:'工业革命：伯明翰',type:'策略',time:'60–120',level:'困难',line:'从运河走向铁路，在英格兰中部兴建工厂、争夺市场，经营跨越百年的产业。',ui:brass},
  poles: {title:'两极之间',type:'策略',time:'10–15',level:'中等',line:'回到冷战年代，在六大洲秘密部署影响力，争夺世界格局的主导权。',cover:'space',ui:poles},
  gomoku:{learn:()=>import('./learn-gomoku.js'),title:'五子棋',type:'棋类',time:'5–10',level:'简单',line:'方寸棋盘，黑白交锋。抢先连成五子，在攻守转换间赢下棋局。',ui:classic},
  reversi:{learn:()=>import('./learn-reversi.js'),title:'黑白棋',type:'棋类',time:'10–20',level:'中等',line:'夹击对手，翻转棋子。巧妙占领四角，让最后一步也能改变全局。',ui:classic},
  ...extraCatalogue
}
const ids=Object.keys(catalogue).filter(k=>k!=='poles')
const groupGame=k=>games[k]?.maxPlayers>2
const paths={
  home:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
  rooms:'M9 13a4 4 0 1 0 0-8 4 4 0 1 0 0 8ZM2 21v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M16 5a4 4 0 0 1 0 8M18 15a5 5 0 0 1 4 5v1',
  history:'M3 10a9 9 0 1 1 2 8M3 4v6h6M12 7v6l3 2',
  enter:'M14 4h5q2 0 2 2v12q0 2-2 2h-5M3 12h12m-5-5 5 5-5 5',
  clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0M12 7v5l3 2',
  star:'M12 2l3 6.4 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1Z',
  plus:'M12 4v16M4 12h16',bot:'M12 3v4M10 3h4M4 10q0-3 3-3h10q3 0 3 3v7q0 3-3 3H7q-3 0-3-3zM2 12v4M22 12v4M9 12v3M15 12v3',
  level:'M4 20v-4M10 20v-9M16 20V7M22 20V3',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  book:'M3 4q6-2 9 1 3-3 9-1v15q-6-2-9 1-3-3-9-1zM12 5v15',
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',close:'M5 5l14 14M19 5 5 19',
  copy:'M9 8h12v13H9zM5 16H3V3h12v2',
  heart:'M12 21 3.5 12C-2 5 7 0 12 6c5-6 14-1 8.5 6Z',
  filter:'M3 6h5m4 0h9M3 17h11m4 0h3M8 3h4v6H8zM14 14h4v6h-4z',
  layers:'M12 2 2 7l10 5 10-5zM2 12l10 5 10-5M2 17l10 5 10-5',
  user:'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 1 0 0 9ZM4 21a8 6 0 0 1 16 0',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  check:'M4 12l5 5L20 6'
}
const icon=(name,size=19,fill=false)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="${name==='level'?2.6:1.85}" stroke-linejoin="round" stroke-linecap="round" fill="${fill?'currentColor':'none'}"><path d="${paths[name]}"/></svg>`
const $=s=>document.querySelector(s)
const esc=s=>String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const topbar=$('#top'),main=$('#main'),dlg=$('#dialog')
const button=(action,label,cls='',opts='')=>`<button type="button" class="btn ${cls}" data-do="${action}" ${opts}>${label}</button>`
const logo=`<a class="brand" href="#home"><img alt="" width="40" height="40" src="/ui/dice.svg">同桌</a>`
const tabs=[['home','游戏大厅','home'],['rooms','公开房间','rooms'],['mine','我的对局','history']]
const data={user:null,room:null,page:'home',index:0,filter:'全部',q:'',listing:null}
let timer,toastTimer,locationKey=0,loading=false
function notify(msg){
  const t=$('#toast')
  t.textContent=msg; t.hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>t.hidden=true,2800)
}
async function api(path,body,extra={},signal){
  const timeout=AbortSignal.timeout(15000)
  const headers=body?{...extra,'Content-Type':'application/json'}:extra
  const r=await fetch('/api/'+path,{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{}),
    cache:'no-store',signal:signal&&AbortSignal.any?AbortSignal.any([signal,timeout]):timeout})
  const d=await r.json().catch(()=>({error:'服务暂时不可用'}))
  if(!r.ok||d.error) throw Object.assign(Error(d.error||'请求失败'),{status:r.status})
  return d
}
const artwork=(k,variant)=>'/art/'+(catalogue[k][variant]||k)+((k==='brass'||catalogue[k].format==='svg')?'.svg':'.webp')
const cover=k=>`<img class="cover" src="${artwork(k,'cover')}" alt="">`
const meta=k=>`<span class="meta"><span>${icon('rooms',17)}${groupGame(k)?'2–'+games[k].maxPlayers:'2'} 人</span><span>${icon('clock',16)}${catalogue[k].time} 分钟</span><span>${icon('level',16)}${catalogue[k].level}</span></span>`
const joinBtn=()=>button('join',icon('enter')+'加入房间','outline join')
function header(){
  document.body.classList.remove('playing')
  topbar.innerHTML=`<div class="wrap nav">${logo}<nav>${tabs.map(([k,n,i])=>`<a href="#${k}" class="${k===data.page?'here':''}">${icon(i)}${n}</a>`).join('')}</nav>
  <div class="account">${joinBtn()}<i></i>${data.user?button('account',`<b class="avatar">${esc(Array.from(data.user)[0])}</b><span>${esc(data.user)}</span>${icon('down',14)}`,'subtle'):button('login','登录','subtle')+button('register','注册','primary')}</div></div>`
}
function featured(){
  const k=ids[data.index],g=catalogue[k]
  $('#hero').innerHTML=`<img class="poster" src="${artwork(k,'poster')}" alt=""><div class="wash"></div>
    <div class="heroContent"><div class="label">${icon('star',15,true)}精选游戏</div>
    <h1>${g.title}</h1>${meta(k)}<p>${g.line}</p>
    <div class="actions">${button('create:'+k,icon('plus',21)+'创建房间','primary')+button('ai:'+k,icon('bot',21)+'人机对战','outline')}</div></div>
    <div class="slides">${ids.map((id,i)=>`<button class="dot ${i===data.index?'on':''}" type="button" data-do="slide:${i}" aria-label="${catalogue[id].title}"></button>`).join('')}</div>
    <div class="sliderNav">${button('prev',icon('left',20),'glass','aria-label="上一款"')+button('next',icon('right',20),'glass','aria-label="下一款"')}</div>`
}
function favorites(){
  try{return JSON.parse(localStorage.getItem('favorites:'+data.user)||'[]')}catch{return []}
}
const teach=(k,cls)=>catalogue[k].learn?button('learn:'+k,icon('book',16)+lessonLabel(k,data.user),cls,
  'aria-label="'+catalogue[k].title+' · '+lessonLabel(k,data.user)+'"'):''
function cards(){
  const liked=favorites()
  const visible=ids.filter(k=>{
    const g=catalogue[k]
    return (data.filter==='全部'||data.filter===g.type||(data.filter==='已收藏'&&liked.includes(k)))&&g.title.includes(data.q.trim())
  })
  $('#games').innerHTML=visible.map(k=>{
    const g=catalogue[k],active=liked.includes(k)
    return `<article class="gameCard">
      <button class="cardBody" data-do="details:${k}">${cover(k)}<span class="cardInfo"><span class="name">${g.title}<small class="tag ${k}">${g.type}</small></span>${meta(k)}</span></button>
      ${teach(k,'card-learn')}
      ${button('like:'+k,icon('heart',18,active),'glass heart '+(active?'liked':''),`aria-pressed="${active}" aria-label="${active?'取消收藏':'收藏'}${g.title}"`)}
    </article>`
  }).join('')||`<div class="empty">${data.q?'没有找到匹配的游戏':'点击游戏封面上的爱心来收藏游戏'}</div>`
}
function home(){
  main.innerHTML=`<div class="wrap page">
  <section id="hero" aria-label="精选游戏"></section>
  <div class="library"><h2>全部游戏</h2>
    <div class="filters"><label class="search">${icon('search',19)}<input type="search" placeholder="搜索游戏" aria-label="搜索游戏" value="${esc(data.q)}"></label>
    <label class="select">${icon('filter',18)}<select aria-label="筛选游戏">${['全部','策略','棋类','已收藏'].map(x=>`<option value="${x}" ${x===data.filter?'selected':''}>${x==='全部'?'全部分类':x}</option>`).join('')}</select>${icon('down',15)}</label></div>
  </div>
  <div id="games"></div>
  <footer>同桌 · 免费开源桌游平台<button data-do="about">关于同桌</button></footer></div>`
  featured();cards()
  $('.search input').oninput=e=>{data.q=e.target.value;cards()}
  $('.select select').onchange=e=>{data.filter=e.target.value;cards()}
}
function modal(title,body){
  dlg.innerHTML=`<div class="modalHead"><h2 id="modalTitle">${title}</h2>${button('close',icon('close'),'subtle','aria-label="关闭"')}</div>${body}<p class="failure" role="alert"></p>`
  if(!dlg.open)dlg.showModal()
  dlg.querySelector('[autofocus]')?.focus()
}
dlg.addEventListener('click',e=>{if(e.target===dlg&&e.clientX!==0){
  const r=dlg.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()
}})
function fail(e){
  const msg=e.name==='TimeoutError'||e.name==='TypeError'?'连接失败，请稍后重试':e.message
  if(dlg.open)dlg.querySelector('.failure').textContent=msg
  else notify(msg)
}
function form(title,fields,label,onSubmit,bottom=''){
  modal(title,`<form>${fields}<button type="submit" class="btn primary wide">${label}</button></form>${bottom}`)
  const f=dlg.querySelector('form')
  f.onsubmit=async e=>{
    e.preventDefault()
    const b=f.querySelector('[type=submit]')
    if(b.disabled)return
    b.disabled=true
    try{await onSubmit(Object.fromEntries(new FormData(f)))}catch(e){fail(e)}
    finally{b.disabled=false}
  }
}
let afterLogin=null
function auth(mode,then){
  afterLogin=then
  const reg=mode==='register'
  form(reg?'注册同桌账号':'登录同桌',
    `<label>用户名<input name="name" placeholder="2–16 个汉字、字母或数字" autocomplete="username" autofocus required minlength="2" maxlength="32"></label>
    <label>密码<input type="password" name="password" autocomplete="${reg?'new':'current'}-password" placeholder="至少 8 个字符" required minlength="8" maxlength="144"></label>`,reg?'注册并登录':'登录',async fields=>{
      const res=await api(mode,fields)
      data.user=res.user;dlg.close()
      if(data.page==='room')return route()
      header()
      if(data.page==='home')cards()
      else await sync(locationKey)
      if(then)await then()
    },`<div class="switch">${reg?'已有账号？':'还没有账号？'}${button('switch:'+(reg?'login':'register'),reg?'去登录':'免费注册','link')}</div>`)
}
function withUser(callback){return data.user?callback():auth('login',callback)}
function details(k,onlyRules=false){
  const g=catalogue[k]
  const rules=games[k].rules.split('\n').map(p=>`<p>${esc(p).replace(/^(.+?)｜/,'<strong>$1</strong>　')}</p>`).join('')
  const drill=onlyRules&&data.room?.game===k&&g.learn?
    button('drill:'+k,icon('book',16)+'局内教学 · 跟着操作','lesson-entry wide'):''
  modal(g.title+(onlyRules?' · 规则':''),`${onlyRules?drill:cover(k)+meta(k)+teach(k,'lesson-entry wide')}<div class="rules">${rules}</div>${onlyRules?'':`<div class="actions">${button('create:'+k,icon('plus')+'创建房间','primary')+button('ai:'+k,icon('bot')+'人机对战','outline')}</div>`}`)
}
const settings=()=>`<div id="tsSettings"><label>我的阵营<select name="hostSeat"><option value="0">苏联 · 红方</option><option value="1">美国 · 蓝方</option></select></label>
    <label>牌组<select name="deck"><option value="full">豪华版 · 含 7 张可选牌（110 张）</option><option value="base">标准牌组（103 张）</option></select></label>
    <label>中国牌规则<select name="civilWar" aria-describedby="chinaRule"><option value="yes" selected>中国内战变体</option><option value="no">标准规则</option></select></label>
    <p class="hint" id="chinaRule">内战变体中，苏联须在中国累计投入 3 点影响力才能取得中国牌。标准规则下，苏联开局即持有中国牌。</p></div>`
const variants=f=>({hostSeat:Number(f.hostSeat||0),optional:f.deck==='full',civilWar:f.civilWar==='yes'})
const twilightSettings=r=>`${r.optional?110:103} 张牌 · ${r.civilWar?'中国内战变体':'标准规则'}`
function capacityField(k,solo=false){
  if(!groupGame(k))return ''
  const max=games[k].maxPlayers
  const options=Array.from({length:max-1},(_,i)=>{
    const n=i+2
    return `<option value="${n}" ${n===max?'selected':''}>${n} 人${solo?' · 你和 '+(n-1)+' 名 AI':''}</option>`
  })
  const mode=k==='brass'?'<label>游戏模式<select name="brassMode"><option value="standard">标准局 · 运河与铁路</option><option value="intro">运河短局 · 规则书教学局，另计奖励分</option></select></label>':''
  return `<label>本局人数<select name="capacity">${options.join('')}</select></label>`+mode
}
function soloGame(k){
  if(k==='twilight')return form('冷战热斗 · 人机对战',settings(),'开始游戏',f=>start({game:k,ai:true,...variants(f)}))
  if(!groupGame(k))return start({game:k,ai:true})
  form(catalogue[k].title+' · 人机对战',capacityField(k,true)+
    '<p class="hint">其余席位由 AI 入座。想邀请好友一起对战 AI，可在「创建房间」中组桌。</p>',
    '开始游戏',f=>start({game:k,ai:true,private:true,capacity:Number(f.capacity),intro:f.brassMode==='intro'}))
}
function create(k){
  form('创建房间',`<label>游戏<select name="game">${ids.map(id=>`<option value="${id}" ${k===id?'selected':''}>${catalogue[id].title}</option>`).join('')}</select></label>
    <div class="capacityField"></div>
    ${settings()}<fieldset><legend>谁可以加入？</legend>
      <label><input type="radio" name="privacy" value="yes" checked>${icon('lock')}仅限房间号或邀请链接</label>
      <label><input type="radio" name="privacy" value="no">${icon('globe')}在公开房间中显示</label>
    </fieldset><p class="hint" id="createHint"></p>`,
    '创建房间',f=>start({game:f.game,ai:false,private:f.privacy==='yes',
      ...(groupGame(f.game)?{capacity:Number(f.capacity),intro:f.brassMode==='intro'}:{}),...(f.game==='twilight'?variants(f):{})}))
  const select=dlg.querySelector('[name=game]')
  select.onchange=()=>{
    $('#tsSettings').hidden=select.value!=='twilight'
    dlg.querySelector('.capacityField').innerHTML=capacityField(select.value)
    $('#createHint').textContent=groupGame(select.value)
      ? '建房后可邀请好友，或在空位添加 AI。满员后由房主开始游戏。房间创建满 48 小时后关闭，未开局不计胜负，已开局则待行动的玩家判负。'
      : '两人到齐后自动开始。房间创建满 48 小时后关闭，待行动的一方判负。若双方需同时选择且均未提交，则判和局。未开局不计胜负。'
  }
  select.onchange()
}
async function start(settings){
  if(loading)return
  loading=true
  try{ const {room}=await api('rooms',settings); openRoom(room.id) }
  finally{loading=false}
}
function openRoom(id){
  dlg.close()
  if(location.hash==='#room/'+id)return route()
  location.hash='room/'+id
}
function join(id=''){
  form('加入房间',`<label>房间号<input name="id" class="code" autofocus autocomplete="off" required pattern="[a-zA-Z0-9]{6}" maxlength="6" placeholder="6 位房间号" value="${esc(id)}"></label>`,
    '加入房间',f=>withUser(async ()=>{
      const key=f.id.toUpperCase()
      const {room}=await api('rooms/'+key+'/join',{})
      openRoom(room.id)
    }))
}


const expires=r=>new Date(r.expiresAt).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
const statuses={waiting:'等待加入',playing:'进行中',expired:'已关闭',finished:'已结束'}
function roomOutcome(r){
  const result=r.result
  if(!result)return statuses[r.status]
  if(result.loser===r.seat)return '落败'
  if(result.winners?.length){
    if(!result.winners.includes(r.seat))return '落败'
    return result.draw?'平局':result.winners.length>1?'共同获胜':'胜利'
  }
  return result.winner==null?'平局':r.seat===result.winner?'胜利':'落败'
}
function roster(r){
  if(!groupGame(r.game))return esc(r.players[r.hostSeat])+(r.players[1-r.hostSeat]?' · '+esc(r.players[1-r.hostSeat]):' · 等待对手')
  const count=r.players.filter(Boolean).length
  return `${r.intro?'运河短局 · ':''}${count}/${r.capacity} 人 · ${r.players.filter(Boolean).map(esc).join('、')}`
}
function roomItem(r){
  const g=catalogue[r.game]
  const end=r.result
  const manage=data.page==='mine'&&r.seat!==null
    ? r.status==='playing'?button('resign:'+r.id,'认输并关闭','link')
      :r.status==='waiting'?(r.hostSeat===r.seat?button('cancel:'+r.id,'解散房间','link'):button('leave:'+r.id,'退出房间','link')):''
    :''
  const title=r.myTurn?'轮到你了':r.myTurn===false?'等待对方':r.status==='waiting'&&groupGame(r.game)&&r.players.every(Boolean)?'等待开局':roomOutcome(r)
  return `<div class="entry${r.myTurn?' is-next':''}">${cover(r.game)}<div><b>${g.title} <span class="tag ${r.status}">${title}</span></b>
    <p>${roster(r)}</p>
    <p>#${r.id} ${r.game==='twilight'?' · '+twilightSettings(r)+' · '+((r.seat??(1-r.hostSeat))?'美国':'苏联'):''} ${['playing','waiting'].includes(r.status)?' · '+expires(r)+' 截止':''}</p>
    ${end?.kind?'<p>'+esc(end.reason)+'</p>':manage}
  </div>${button('open:'+r.id,r.seat===null?'加入房间':r.status==='playing'?'继续游戏':r.status==='waiting'?'进入房间':'查看记录',r.seat===null||r.status==='playing'?'primary':'outline')}</div>`
}
function listPage(){
  const mine=data.page==='mine'
  main.innerHTML=`<div class="wrap page"><div class="sectionBar"><h2>${mine?'我的对局':'公开房间'}</h2>${button('create:twilight',icon('plus')+'创建房间','primary')}</div>
    <div id="rooms"></div></div>`
}
async function list(seq,signal){
  const mine=data.page==='mine'
  const box=$('#rooms')
  if(mine&&!data.user){box.innerHTML=`<div class="empty">${icon('history',36)}登录后即可继续未完成的游戏，查看过往对局。${button('login','登录','primary')}</div>`;return}
  const fresh=await api('rooms?scope='+(mine?'mine':'public'),undefined,{},signal)
  if(locationKey!==seq||signal?.aborted)return
  const items=mine?fresh.rooms:fresh.public
  if(mine){
    const rank=r=>r.myTurn?0:r.status==='playing'?1:r.status==='waiting'?2:3
    items.sort((a,b)=>rank(a)-rank(b)||(rank(a)<3?a.expiresAt-b.expiresAt:0))
  }
  const html=items.length?items.map(roomItem).join(''):`<div class="empty">${icon(mine?'history':'rooms',38)}${mine?'还没有对局，去大厅选一款游戏吧。':'暂无等待加入的公开房间'}${mine?button('home','去游戏大厅','outline'):joinBtn()}</div>`
  const changed=html!==data.listing
  if(changed)box.innerHTML=html
  data.listing=html
  return changed
}
function groupLobby(room){
  const host=room.seat===room.hostSeat
  const missing=room.players.filter(player=>!player).length
  const status=missing?'还差 '+missing+' 人':host?'已满员，可以开局':'已满员，等待房主开局'
  const seats=room.players.map((player,seat)=>{
    const bot=room.bots.includes(seat)
    const kind=bot?'bot':player?'human':'open'
    const action=host&&(!player||bot)?button((bot?'removeBot:':'addBot:')+seat,
      bot?'移除 AI':icon('bot',17)+'添加 AI',bot?'subtle':'outline',
      `aria-label="${seat+1} 号位${bot?'移除':'添加'} AI"`):''
    const tags=[seat===room.hostSeat?'房主':'',seat===room.seat?'我':''].filter(Boolean).join(' · ')
    return `<li class="groupSeat ${kind}">
      <span class="seatNumber" aria-label="${seat+1} 号位">${seat+1}</span>
      <strong>${player?esc(player):'等待加入'}</strong>
      ${tags?`<span class="tag">${tags}</span>`:''}${action}</li>`
  })
  return `<section id="groupLobby" class="wrap" aria-labelledby="groupTitle">
    <div class="groupHead">
      <h2 id="groupTitle">${catalogue[room.game].title}${room.intro?' · 运河短局':''}</h2>
      ${button('rules:'+room.game,icon('book',17)+'规则','subtle')}
    </div>
    <div class="groupInvite">
      <div><span>${room.private?'私密':'公开'}房间</span>${button('code',room.id+icon('copy',17),'subtle','aria-label="复制房间号 '+room.id+'"')}</div>
      ${button('invite',icon('copy',17)+'复制邀请链接','outline',missing?'':'disabled')}
    </div>
    <div class="groupStatus" role="status"><b>${icon('rooms',18)}${room.capacity-missing} / ${room.capacity} 人</b><span>${status}</span></div>
    <ol aria-label="玩家席位">${seats.join('')}</ol>
    ${host?button('begin','开始游戏','primary wide',missing?'disabled':''):''}
    <p class="hint">${missing?(host?'可以等待好友加入，也可以用 AI 补足空位。':'玩家到齐后由房主开始。'):''}房间将于 ${expires(room)} 关闭。</p>
    <div class="groupExit">${button('mine','返回我的对局','link')}
      ${host?button('cancel','解散房间','link'):button('leave:'+room.id,'退出房间','link')}</div>
  </section>`
}

async function groupCommand(operation,payload={}){
  const current=data.room,seq=locationKey
  const lobby=$('#groupLobby,.waiting')
  if(!lobby||lobby.hasAttribute('aria-busy'))return
  lobby.setAttribute('aria-busy','true')
  stopSync()
  try{
    const {room}=await api('rooms/'+current.id+'/'+operation,{...payload,version:current.version})
    if(seq!==locationKey)return
    stopSync()
    showRoom(room)
    $('#connection').hidden=true
    scheduleRoom(seq)
  }catch(error){
    if(seq===locationKey){
      // The guest list may have changed, or a response may have been lost.
      sync(seq,true)
      throw error
    }
  }finally{lobby.removeAttribute('aria-busy')}
}
function showRoom(room){
  const r=data.room
  if(r&&r.id===room.id&&r.seat===room.seat&&r.createdAt===room.createdAt&&(r.view===null||$('#table')?.firstElementChild)&&(r.version>room.version||(r.version===room.version&&r.status===room.status)))return
  closePractice()
  data.room=room
  if(room.status!=='playing'&&dlg.open&&dlg.querySelector('[data-do="confirmResign:'+room.id+'"]'))dlg.close()
  const k=room.game,g=catalogue[k]
  document.title=g.title+' · '+room.id+' · 同桌'
  const waiting=room.view===null
  document.body.classList.toggle('playing',!waiting)
  if(waiting){
    header()
    const closed=room.status==='expired'
    if(!closed&&groupGame(k)){
      main.innerHTML=groupLobby(room)
      return
    }
    main.innerHTML=`<div class="wrap waiting">${cover(k)}<h2>${g.title} · ${closed?'房间已关闭':'等待对手加入'}</h2>${k==='twilight'?`<p>你执${room.seat?'美国（蓝）':'苏联（红）'} · ${twilightSettings(room)}</p>`:''}
    ${closed?button('home','返回大厅','primary'):`<p>${room.private?'将房间号或邀请链接发给好友':'已在公开房间显示，也可直接邀请好友'}</p><div class="roomCode">${room.id}${button('code',icon('copy',21),'subtle','aria-label="复制房间号"')}</div>
    <div class="actions">${button('invite',icon('copy')+'复制邀请链接','primary')+button('rules:'+k,icon('book')+'游戏规则','outline')}</div>
    <p class="hint">对手加入后自动开始，可从“我的对局”返回。<br>房间将于 ${expires(room)} 关闭。</p>
    <div class="actions">${room.hostSeat===room.seat&&typeof games[k].bot==='function'?button('addBot:'+(1-room.hostSeat),icon('bot')+'与 AI 开始','subtle'):''}
    ${button('cancel','解散房间','link')}</div>`}</div>`
    return
  }
  if(r?.status==='waiting'&&dlg.open)dlg.close()
  if(!r||r.status!==room.status||!$('#table')){
    topbar.innerHTML=`<div class="tableBar" ${k==='twilight'?'id="ts-room-bar" hidden':''}>${button('home',icon('left',18)+'大厅','subtle')}<i></i><strong>${g.title}</strong>
    ${button('code','#'+room.id+icon('copy',15),'subtle roomId','aria-label="复制房间号"')}
    <small>${room.status==='playing'?expires(room)+' 截止':room.result?.kind==='timeout'?'超时结算':statuses[room.status]}</small>${button('rules:'+k,icon('book',18)+'规则','subtle')}
    ${room.status==='playing'?button('resign:'+room.id,'认输','subtle','aria-label="认输并关闭房间"'):''}</div>`
    main.innerHTML='<div id="table"></div>'
  }
  const seq=locationKey
  g.ui.renderTable($('#table'),room,async action=>{
    try {
      const result=await api('rooms/'+room.id+'/play',{action},{'X-Room-Cursor':await cursor(room)})
      if(seq!==locationKey)return
      const next=unpack(result,room)
      stopSync()
      showRoom(next)
      $('#connection').hidden=true
      scheduleRoom(seq)
    }catch(error){
      // A lost response can hide a successful commit. Read the authoritative
      // room again; never retry an action or roll the dice a second time.
      if(seq===locationKey)sync(seq,true)
      throw error
    }
  })
}
function gate(id){
  header()
  main.innerHTML=`<div class="waiting wrap"><h2>房间 #${id}</h2>
  <p>${data.user?'好友邀请你加入对局':'请先登录或注册，再加入房间。'}</p>
  ${data.user?button('accept:'+id,'加入房间','primary'):button('login','登录','primary')+' '+button('register','注册','outline')}</div>`
}
let pendingRead,shortUntil=0,listDelay=6000
function stopSync(){
  clearTimeout(timer)
  pendingRead?.abort()
  pendingRead=null
}
function scheduleRoom(seq){
  const room=data.room
  if(!room||document.hidden||seq!==locationKey||!['waiting','playing'].includes(room.status))return
  const delay=room.status==='waiting'?1500:room.ai?30000:waitingForOpponent(room)?1500:9000
  const untilExpiry=room.expiresAt-Date.now()
  const ms=untilExpiry>0?Math.min(delay,untilExpiry+50):delay
  timer=setTimeout(()=>sync(seq),ms)
}
async function sync(seq,full=false){
  if(seq!==locationKey)return
  stopSync()
  if(document.hidden)return
  const read=pendingRead=new AbortController()
  const current=()=>seq===locationKey&&!read.signal.aborted
  let wait=false
  try{
    if(data.page==='room'){
      const id=location.hash.split('/')[1]
      if(!data.user){gate(id);return}
      const base=full?null:data.room
      const headers={}
      if(base){
        headers['X-Room-Cursor']=await cursor(base)
        wait=waitingForOpponent(base)&&Date.now()>=shortUntil
        if(wait)headers['X-Room-Wait']='1'
      }
      if(!current())return
      const result=await api('rooms/'+id,undefined,headers,read.signal)
      if(!current())return
      if(!result.unchanged)showRoom(unpack(result,base))
      $('#connection').hidden=true
      scheduleRoom(seq)
    } else if(['mine','rooms'].includes(data.page)){
      const changed=await list(seq,read.signal)
      if(!current())return
      $('#connection').hidden=true
      if(data.page==='mine'&&!data.user)return
      listDelay=changed?6000:Math.min(24000,listDelay*2)
      timer=setTimeout(()=>sync(seq),listDelay)
    }
  }catch(e){
    if(!current())return
    if(e.status===401){data.user=null;return route()}
    if(e.status===403){gate(location.hash.split('/')[1]);return}
    if(e.status===404){notify(e.message);location.hash='mine';return}
    if(wait)shortUntil=Date.now()+60000
    $('#connection').hidden=false
    timer=setTimeout(()=>sync(seq,true),wait?300:3600)
  }finally{
    if(pendingRead===read)pendingRead=null
  }
}
function route(){
  const seq=++locationKey
  dlg.close()
  stopSync()
  $('#connection').hidden=true
  data.room=null;data.listing=null
  closePractice()
  disposeFeed()
  poles.disposeTable?.()
  twilight.disposeTable?.()
  main.onclick=null
  main.onchange=null
  const hash=location.hash.slice(1)
  const [,lesson,track]=hash.match(/^learn\/([a-z0-9-]+)(?:\/(cards))?$/)||[]
  if(ids.includes(lesson)&&catalogue[lesson].learn){
    data.page='learn'
    header()
    main.innerHTML='<div class="empty">正在准备教学…</div>'
    const g=catalogue[lesson]
    document.title=g.title+' · 新手教学 · 同桌'
    window.scrollTo(0,0)
    const practice=track&&g.practice
    const alternate=g.practice&&{href:'#learn/'+lesson+(practice?'':'/cards'),name:practice?'基础教学':g.practiceName}
    const course=practice?lesson+'/cards':lesson
    tutorial(main,{id:lesson,course,alternate,user:data.user,title:g.title})
    return
  }
  data.page=/^room\/[A-Z0-9]{6}$/.test(hash)?'room':['mine','rooms'].includes(hash)?hash:'home'
  document.title='同桌 · 线上桌游馆'
  header()
  main.innerHTML=''
  window.scrollTo(0,0)
  if(data.page==='home')home()
  else {
    if(data.page!=='room')listPage()
    sync(seq)
  }
}
async function act(action,k,step){
  switch(action){
    case 'home':location.hash='home';break
    case 'mine':location.hash='mine';break
    case 'account':modal('我的账号',`<p>${esc(data.user)}</p>${button('logout','退出登录','outline wide')}`);break
    case 'logout':await api('logout',{});data.user=null;dlg.close();location.hash='home';route();break
    case 'about':modal('关于同桌','<div class="rules"><p>同桌是免费的开源桌游平台。选择游戏即可邀请朋友或挑战 AI。账号和对局保存在服务器，收藏仅保存在本设备。</p><p>离开页面不会结束游戏。确认认输后，认输者判负，本局结束。房间从创建起满 48 小时自动关闭。尚未开局不计胜负，已开局则待行动的一方判负。双方需同时提交且都未提交时判和局。可在“我的对局”中查看记录。</p><p><a class="link" href="https://github.com/HuasenX/boardgameHS" target="_blank" rel="noopener noreferrer">查看开源代码</a> · MIT 许可。地图数据来自 Natural Earth，标题字体为 Noto Serif CJK。大厅插画为生成作品。《工业革命：伯明翰》由 Gavan Brown、Matt Tolman 与 Martin Wallace 设计，依据用户提供的英文规则与零售组件资料改编。《冷战热斗》原作设计为 Ananda Gupta 与 Jason Matthews，卡图取自用户提供的 1960 风格卡表。本站为非官方学习项目，中文说明根据所提供的英文资料译写。</p></div>');break
    case 'close':dlg.close();break
    case 'login':case 'register':auth(action);break
    case 'switch':auth(k,afterLogin);break
    case 'slide':case 'prev':case 'next':
      data.index=action==='slide'?+k:(data.index+(action==='prev'?-1:1)+ids.length)%ids.length;featured();break
    case 'drill':case 'drillCard':
      if(data.room?.game===k)await openPractice(data.room,catalogue[k],step,action==='drillCard')
      break
    case 'learn':dlg.close();location.hash='learn/'+k;break
    case 'details':case 'rules':details(k,action==='rules');break
    case 'like':{
      const a=new Set(favorites())
      if(a.has(k))a.delete(k);else a.add(k)
      localStorage.setItem('favorites:'+data.user,JSON.stringify([...a]));cards();break
    }
    case 'create':withUser(()=>create(k));break
    case 'ai':await withUser(()=>soloGame(k));break
    case 'addBot':case 'removeBot':await groupCommand('bot',{seat:Number(k),add:action==='addBot'});break
    case 'begin':await groupCommand('start');break
    case 'join':join();break
    case 'accept':case 'open':await withUser(async()=>{
      const {room}=await api('rooms/'+k+'/join',{})
      openRoom(room.id)
    });break
    case 'leave':case 'cancel':{
      const id=k||data.room.id,seq=locationKey
      const leave=action==='leave'
      const verb=leave?'退出':'解散'
      const note=leave?'退出后你的席位将留给其他玩家。只想暂时离开，可直接返回大厅，保留座位。':'房间尚未开局，解散后邀请链接将失效，不计胜负。'
      form(verb+'房间 #'+id,'<p>'+note+'</p>','确认'+verb,async()=>{
        await api('rooms/'+id+'/'+action,{})
        if(seq!==locationKey)return
        if(location.hash==='#mine')route()
        else location.hash='mine'
      });break
    }
    case 'resign':
      modal('认输并关闭房间 #'+k+'？',
        '<p><strong>确认后你将判负。</strong> 本局会立即结束，无法撤销。你仍可在“我的对局”查看记录。</p>'+
        '<p class="hint">如果只想暂停，直接返回大厅或关闭网页即可。房间从创建时起保留 48 小时。</p>'+
        '<div class="actions">'+button('close','取消','outline','autofocus')+button('confirmResign:'+k,'确认认输','primary')+'</div>')
      break
    case 'confirmResign':{
      const seq=locationKey
      const {room}=await api('rooms/'+k+'/resign',{})
      if(seq!==locationKey)break
      dlg.close()
      if(data.page==='room'){stopSync();showRoom(room)}
      else route()
      break
    }
    case 'invite':case 'code':{
      const text=action==='invite'?location.href:data.room.id
      try{await navigator.clipboard.writeText(text);notify('已复制'+(action==='invite'?'邀请链接':'房间号'))}
      catch{modal('长按复制',`<input readonly value="${esc(text)}" autofocus>`);dlg.querySelector('input').select()}
      break
    }
  }
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-do]')
  if(!b||b.disabled)return
  b.disabled=true
  try{await act(...b.dataset.do.split(':'))}catch(e){fail(e)}
  finally{b.disabled=false}
})
window.addEventListener('hashchange',route)
document.addEventListener('visibilitychange',()=>document.hidden?stopSync():sync(locationKey))
window.addEventListener('offline',()=>{
  stopSync()
  if(data.page==='room')$('#connection').hidden=false
})
window.addEventListener('online',()=>sync(locationKey,true))
window.addEventListener('pageshow',e=>{if(e.persisted)sync(locationKey,true)})
async function boot(){
  try{data.user=(await api('me')).user}
  catch{$('#connection').hidden=false;setTimeout(boot,3500);return}
  route()
}
if(!location.hash||location.hash==='#home'){header();home()}
boot()
