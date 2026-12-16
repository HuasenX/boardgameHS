// Only a chapter/step cursor and completed chapter numbers are persisted.
// Re-entering replays the prefix locally, including unsubmitted UI selections.
const key=(course,user)=>'guided-v2:'+course+':'+(user?'user:'+user:'guest')
function saved(course,user){
  try{return JSON.parse(localStorage.getItem(key(course,user)))||{}}catch{return {}}
}
export function lessonLabel(id,user){
  const {complete,started}=saved(id,user)
  return complete?'复习教学':started?'继续教学':'新手教学'
}
export function tutorial(root,{id,title,user,course=id,alternate,practice}){
  const cards=course!==id
  const prior=practice?{chapter:practice.index}:saved(course,user)
  let table,parts,chapter,index,done,version=0,started=prior.started
  root.innerHTML=`<section class="lr" data-lesson="${id}" data-course="${course}">
    <header class="lr-bar">
      <div class="lr-heading">
        <button data-lr="back" aria-label="${practice?'返回对局':'返回大厅'}">‹ ${practice?'对局':'大厅'}</button>
        <strong></strong>
        <select aria-label="${cards?'选择卡牌':'选择教学章节'}" disabled><option>准备棋桌…</option></select>
        <span class="lr-count"></span>
        ${alternate?'<a class="lr-alt"></a>':''}
        ${practice?'':'<button data-do="rules:'+id+'">规则</button>'}
      </div>
      <div class="lr-guide">
        <div class="lr-text" role="status"><b></b><span>正在布置预设对局…</span></div>
        <div class="lr-nav">
          <button data-lr="reset" title="本章重来" aria-label="本章重来">↺</button>
          <button data-lr="prev">上一步</button>
          <button data-lr="locate" aria-label="重新定位高亮区域">定位</button>
          <button data-lr="next">继续 →</button>
        </div>
      </div>
      <progress aria-label="本章进度" max="1" value="0"></progress>
    </header>
    <iframe title="教学棋桌" src="/ui/lesson.html"></iframe>
  </section>`
  const shell=root.firstElementChild,q=s=>shell.querySelector(s)
  const pick=q('select'),frame=q('iframe'),progress=q('progress')
  const btn=k=>q('[data-lr='+k+']')
  const say=(kind,text)=>{q('.lr-text b').textContent=kind;q('.lr-text span').textContent=text}
  q('strong').textContent=practice?'局内教学':title
  if(alternate){q('a').href=alternate.href;q('a').textContent=alternate.name}
  btn('back').onclick=()=>practice?practice.close():location.hash='home'
  const active=()=>shell.isConnected&&shell.contains(frame)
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
    say('提示',parts?'这一步未能加载，请重试本章。':'教学加载失败，请刷新后重试。')
    btn('next').hidden=btn('locate').hidden=true
    btn('reset').disabled=!parts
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
    const text=q('.lr-text')
    text.getAnimations().forEach(a=>a.cancel())
    text.animate([{background:'#e2ac4322'},{background:'#e2ac4366'},{background:'transparent'}],{duration:550})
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
    btn('next').textContent=!last?'继续 →':practice?'返回对局':c+1<parts.length?(cards?'下一张':'下一章'):done.size+Number(!done.has(c))===parts.length?'完成教学':'继续学习'
    progress.max=part.steps.length;progress.value=i+1
    q('.lr-count').textContent=(i+1)+' / '+part.steps.length
    say(step.target?'操作':step.advance?'演示':'观察',step.text)
    try{
      await table.load(part,i,restart)
      if(!active()||version!==token)return
      Object.assign(shell.dataset,{chapter:c,step:i,ready:'yes'})
      btn('next').disabled=false
      if(!practice&&(i||c||started))save()
    }catch(e){if(version===token)error(e)}
  }
  frame.onload=async()=>{
    try{
      if(!active())return
      table=await frame.contentWindow.lessonTable(id,cards,{next,remind,error})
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
