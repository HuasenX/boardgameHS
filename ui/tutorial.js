import {placement} from './lesson-layout.js'

// The former scripts started directly with actions. Their indices would
// skip the introduction and restore unrelated controls in this edition.
const key=(course,user)=>'guided-v3:'+course+':'+(user?'user:'+user:'guest')
function saved(course,user){
  try{return JSON.parse(localStorage.getItem(key(course,user)))||{}}catch{return {}}
}
export function lessonLabel(id,user){
  const {complete,started}=saved(id,user)
  return complete?'复习教学':started?'继续教学':'新手教学'
}
const symbols={
  win:'M7 3h10v5a5 5 0 0 1-10 0zM7 5H3v2q0 5 6 5M17 5h4v2q0 5-6 5M12 13v6m-5 2h10',
  goal:'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l8-8m-4 0h4v4'
}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[k]+'"/></svg>'
const boxStyle=({x,y,w,h})=>({left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
let serial=0
export function tutorial(root,{id,title,user,course=id,alternate,practice}){
  const cards=course!==id
  const prior=practice?{chapter:practice.index}:saved(course,user)
  const mask='lr-hole-'+(++serial)
  let table,parts,chapter,index,done,version=0,started=prior.started
  root.innerHTML=`<section class="lr" data-lesson="${id}" data-course="${course}">
    <header class="lr-bar">
      <button data-lr="back" aria-label="${practice?'返回对局':'返回大厅'}">‹ ${practice?'对局':'大厅'}</button>
      <strong></strong>
      <select aria-label="${cards?'选择卡牌':'选择教学章节'}" disabled><option>准备棋桌…</option></select>
      <span class="lr-count"></span>
      ${alternate?'<a class="lr-alt"></a>':''}
      ${practice?'':'<button class="lr-book" data-do="rules:'+id+'">规则</button>'}
      <button data-lr="reset" title="本章重来" aria-label="本章重来">↺</button>
      <button data-lr="peek" title="暂时收起引导，查看完整棋桌" aria-pressed="false">看棋桌</button>
      <progress aria-label="本章进度" max="1" value="0"></progress>
    </header>
    <div class="lr-stage">
      <iframe title="教学棋桌" src="/ui/lesson.html"></iframe>
      <svg class="lr-shade" aria-hidden="true" width="100%" height="100%">
        <defs><mask id="${mask}" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
          <rect width="100%" height="100%" fill="white"/><rect class="lr-extra" rx="9" fill="#999"/>
          <rect class="lr-hole" rx="8" fill="black"/>
        </mask></defs>
        <rect width="100%" height="100%" fill="#020e19" fill-opacity=".71" mask="url(#${mask})"/>
      </svg>
      <div class="lr-ring" aria-hidden="true" hidden></div>
      <section class="lr-guide" role="dialog" aria-labelledby="lr-title">
        <div class="lr-body" aria-live="polite" aria-atomic="true">
          <div class="lr-hero"><small></small><h2 id="lr-title"></h2></div>
          <p class="lr-rule"></p>
          <p class="lr-math"></p>
          <p class="lr-text">正在布置预设对局…</p>
          <div class="lr-outcome" hidden>${icon('win')}<div><b>怎样获胜</b><p></p></div></div>
          <div class="lr-goal" hidden>${icon('goal')}<div><b>本局目标</b><p></p></div></div>
        </div>
        <footer class="lr-nav">
          <button data-lr="prev">‹ 上一步</button>
          <button data-lr="terms" hidden aria-haspopup="dialog">查术语</button>
          <button data-lr="locate">定位目标</button>
          <button data-lr="next">继续 →</button>
        </footer>
      </section>
      <dialog class="lr-reference" aria-label="术语与计算">
        <div class="lr-reference-top"><b>术语与计算</b><button data-lr="return" autofocus>返回教学 ×</button></div>
        <div class="lr-explain"></div>
        <input type="search" aria-label="搜索术语和规则" placeholder="搜索术语和规则">
        <div class="lr-aid"></div>
        <div class="lr-definitions"></div>
      </dialog>
    </div>
  </section>`
  const shell=root.firstElementChild,q=s=>shell.querySelector(s)
  const pick=q('select'),frame=q('iframe'),progress=q('progress')
  const guide=q('.lr-guide'),stage=q('.lr-stage'),body=q('.lr-body')
  const btn=k=>q('[data-lr='+k+']')
  const active=()=>shell.isConnected&&shell.contains(frame)
  q('strong').textContent=practice?'局内教学':title
  if(alternate){q('a').href=alternate.href;q('a').textContent=alternate.name}
  btn('back').onclick=()=>practice?practice.close():location.hash='home'
  function peek(on){
    shell.classList.toggle('lr-peek',on)
    frame.inert=on||['intro','concept'].includes(shell.dataset.kind)
    btn('peek').textContent=on?'看引导':'看棋桌'
    btn('peek').setAttribute('aria-pressed',String(on))
  }
  btn('peek').onclick=()=>{
    peek(!shell.classList.contains('lr-peek'))
    if(!shell.classList.contains('lr-peek'))table?.locate()
  }
  function save(){
    if(practice)return
    started=true
    try{localStorage.setItem(key(course,user),JSON.stringify({started:true,chapter,index,done:[...done],complete:done.size===parts.length}))}
    catch{q('strong').textContent='进度未保存'}
  }
  function error(err){
    if(!active())return
    console.error(err)
    shell.dataset.ready='error'
    say({title:'教学暂时中断',text:parts?'这一步未能加载。点顶部的 ↺ 重试本章。':'教学加载失败，请刷新后重试。'})
    btn('next').hidden=btn('locate').hidden=true
    btn('reset').disabled=!parts
    position()
  }
  function finish(){
    shell.innerHTML=`<section class="lr-end"><small></small><h1>教学完成</h1>
      <p></p><div><button data-lr="again">从头复习</button><button data-do="create:${id}">创建房间</button>
      <button data-do="ai:${id}">人机对战</button></div><a href="#home">返回大厅</a></section>`
    q('small').textContent=title
    q('p').textContent='已完成 '+parts.length+(cards?' 张卡牌演练':' 个章节')+' · '+parts.reduce((n,c)=>n+c.steps.length,0)+' 步'
    btn('again').onclick=()=>{chapter=index=0;save();tutorial(root,{id,title,user,course,alternate})}
  }
  function next(){
    if(!active())return
    if(index+1<parts[chapter].steps.length)return show(chapter,index+1,false)
    if(practice)return practice.close()
    done.add(chapter)
    pick.options[chapter].textContent=label(chapter)
    save()
    const following=chapter+1<parts.length?chapter+1:parts.findIndex((_,i)=>!done.has(i))
    if(following<0)return finish()
    show(following,0)
  }
  function remind(){
    if(!active())return
    peek(false)
    if(!window.matchMedia('(prefers-reduced-motion:reduce)').matches)
      guide.animate([{translate:'0 0'},{translate:'3px 0'},{translate:'-3px 0'},{translate:'0 0'}],{duration:220})
  }
  function cut(node,area){
    for(const [k,v] of Object.entries({x:area?.x-2||0,y:area?.y-2||0,width:area?area.w+4:0,height:area?area.h+4:0}))node.setAttribute(k,v)
  }
  function position({spot,other,panel}={}){
    if(!active())return
    const ring=q('.lr-ring')
    ring.hidden=!spot
    cut(q('.lr-hole'),spot)
    cut(q('.lr-extra'),other)
    const before=body.scrollTop
    guide.removeAttribute('style')
    delete guide.dataset.side
    if(spot){
      Object.assign(ring.style,boxStyle({x:spot.x-3,y:spot.y-3,w:spot.w+6,h:spot.h+6}))
      guide.dataset.side='offset'
      const widths=new Map()
      const measure=w=>{
        if(!widths.has(w)){
          guide.style.width=w+'px'
          widths.set(w,Math.ceil(guide.getBoundingClientRect().height))
        }
        return widths.get(w)
      }
      // Keep an entire country sheet visible when possible. On short screens
      // fall back to the control and its associated value, never hide the control.
      const place=anchor=>placement(stage.clientWidth,stage.clientHeight,spot,anchor,measure)
      const outer=panel&&place(panel)
      const rect=outer&&outer.h===measure(outer.w)&&(
        outer.x+outer.w<=panel.x||outer.x>=panel.x+panel.w||
        outer.y+outer.h<=panel.y||outer.y>=panel.y+panel.h
      )?outer:place(other)
      if(rect===outer&&panel)cut(q('.lr-extra'),panel)
      if(rect){
        Object.assign(guide.style,boxStyle(rect))
        guide.style.setProperty('--tip',rect.arrow+'px')
        guide.dataset.side=rect.pointer?rect.side:'offset'
      }else {guide.removeAttribute('style');delete guide.dataset.side}
    }
    body.scrollTop=before
  }
  function reference(step){
    const {glossary,relatedTerms}=table.reference
    const popup=q('.lr-reference'),search=popup.querySelector('input')
    const relevant=relatedTerms(step),list=q('.lr-definitions')
    const aid=q('.lr-aid')
    aid.replaceChildren()
    table.renderAid?.(aid)
    const example=q('.lr-explain')
    example.hidden=!step.details
    example.textContent=[table.scoreNote?.(),step.details].filter(Boolean).join('\n\n')
    const add=(parent,tag,text)=>{
      const el=parent.ownerDocument.createElement(tag)
      el.textContent=text
      parent.append(el)
      return el
    }
    function refresh(){
      const word=search.value.trim().toLowerCase()
      list.replaceChildren()
      aid.hidden=!!word
      example.hidden=!!word||!step.details
      const group=(label,items)=>{
        if(!items.length)return
        add(list,'h3',label)
        for(const [term,text] of items){
          const item=add(list,'details','')
          add(item,'summary',term)
          add(item,'p',text)
          item.open=items.length===1&&!!word
        }
      }
      if(word){
        // Prefer a definition over incidental mentions in other examples.
        const exact=glossary.filter(([term])=>term.toLowerCase().split(' · ').includes(word))
        group('术语释义',exact)
        group(exact.length?'其他相关规则':'搜索结果',glossary.filter(pair=>
          !exact.includes(pair)&&pair.join(' ').toLowerCase().includes(word)))
        if(!list.children.length)add(list,'p','没有匹配的术语，请换个关键词。')
      }else{
        group('本步相关',relevant)
        group('其他术语',glossary.filter(pair=>!relevant.includes(pair)))
      }
      popup.scrollTop=0
    }
    search.value=''
    search.oninput=refresh
    refresh()
    popup.showModal()
    popup.scrollTop=0
    btn('return').onclick=()=>popup.close()
  }
  function say(step){
    const kind=step.kind||(step.target?'act':step.advance?'demo':'look')
    guide.dataset.kind=kind
    shell.dataset.kind=kind
    const intro=kind==='intro'
    const meta={tour:'认识棋桌',intro:cards?'逐张演练':title,concept:'规则讲解',act:'现在动手',look:'看一看',demo:'陪练示范'}
    const label=meta[kind]||'观察'
    q('.lr-hero small').textContent=step.title?label:''
    q('h2').textContent=step.title||label
    q('.lr-rule').textContent=step.rule||''
    q('.lr-text').textContent=step.text
    q('.lr-math').textContent=step.formula||''
    btn('terms').hidden=!table?.reference
    btn('terms').textContent=step.details?'详解与术语':'查术语'
    btn('terms').onclick=()=>reference(step)
    q('.lr-outcome').hidden=q('.lr-goal').hidden=!intro
    if(intro){
      q('.lr-outcome p').textContent=step.win
      q('.lr-goal p').textContent=step.goal
    }
    frame.inert=intro||kind==='concept'
    guide.setAttribute('aria-modal',String(frame.inert))
    body.scrollTop=0
  }
  function label(i){return (done.has(i)?'✓ ':'')+(cards?'':(i+1)+' · ')+parts[i].title}
  async function show(c,i,restart=true){
    const token=++version
    chapter=c;index=i
    const part=parts[c],step=part.steps[i],last=i===part.steps.length-1
    pick.value=c
    shell.dataset.ready='loading'
    btn('prev').disabled=!i&&!c
    btn('locate').hidden=!step.target
    btn('next').hidden=!!step.target
    btn('next').disabled=true
    btn('next').textContent=step.kind==='intro'?'认识棋桌 →':step.kind==='tour'&&part.steps[i+1]?.kind!=='tour'?'进入本局 →':
      !last?'继续 →':practice?'返回对局':c+1<parts.length?(cards?'下一张':'下一章'):done.size+Number(!done.has(c))===parts.length?'完成教学':'继续学习'
    progress.max=part.steps.length;progress.value=i+1
    q('.lr-count').textContent=(i+1)+' / '+part.steps.length
    peek(false)
    say(step)
    try{
      const geometry=await table.load(part,i,restart)
      if(!active()||version!==token)return
      position(geometry)
      Object.assign(shell.dataset,{chapter:c,step:i,ready:'yes'})
      btn('next').disabled=false
      if(!practice&&(i||c||started))save()
      if(step.kind==='intro'||step.kind==='concept')btn('next').focus({preventScroll:true})
    }catch(e){if(version===token)error(e)}
  }
  frame.onload=async()=>{
    try{
      if(!active())return
      table=await frame.contentWindow.lessonTable(id,cards,{next,remind,error,position})
      shell.toggleAttribute('data-reference',!!table.reference)
      parts=table.chapters
      if(!active())return
      done=new Set((Array.isArray(prior.done)?prior.done:[]).filter(i=>Number.isInteger(i)&&parts[i]))
      pick.replaceChildren(...parts.map((_,i)=>new Option(label(i),i)))
      pick.disabled=false
      pick.onchange=()=>show(+pick.value,0)
      btn('reset').onclick=()=>show(chapter,0)
      btn('prev').onclick=()=>index?show(chapter,index-1):chapter&&show(chapter-1,parts[chapter-1].steps.length-1)
      btn('next').onclick=()=>table.proceed()
      btn('locate').onclick=()=>{table.locate();remind()}
      const start=Number.isInteger(prior.chapter)&&parts[prior.chapter]?prior.chapter:0
      show(start,Number.isInteger(prior.index)&&parts[start].steps[prior.index]?prior.index:0)
    }catch(e){error(e)}
  }
}
