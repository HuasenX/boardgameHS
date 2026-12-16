// Lessons are fixed public scenarios. Progress never enters a live game,
// changes the user's turn, or calls an API. Only bundled modules supply HTML.
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const key=(id,user)=>'learn-v1:'+id+':'+(user?'user:'+user:'guest')
function saved(id,user){
  try{return JSON.parse(localStorage.getItem(key(id,user)))||{}}catch{return {}}
}
export function lessonLabel(id,user){
  const {complete,done}=saved(id,user)
  return complete?'复习教学':done?.length?'继续教学':'新手教学'
}
export function tutorial(root,{id,user,title,lessons,scene,inlineChoices=false,course=id,alternate,courseName='新手教学'}){
  const steps=lessons.flatMap(({steps},chapter)=>steps.map((step,index)=>({step,chapter,index})))
  const prior=saved(course,user)
  const done=new Set((Array.isArray(prior.done)?prior.done:[]).filter(i=>Number.isInteger(i)&&steps[i]))
  let at=Number.isInteger(prior.at)&&steps[prior.at]?prior.at:0
  let solved=done.has(at),wrong=-1,hint=false,persistent=true
  const chapterStart=i=>steps.findIndex(s=>s.chapter===i)
  const progress=i=>lessons[i].steps.filter((_,n)=>done.has(chapterStart(i)+n)).length
  const other=alternate?`<a class="lr-other" href="${escape(alternate.href)}">${escape(alternate.name)} ↗</a>`:''
  function save(){
    try{localStorage.setItem(key(course,user),JSON.stringify({at,done:[...done],complete:done.size===steps.length}))}
    catch{persistent=false}
  }
  function go(i,review=false){
    if(!steps[i])return
    at=i;solved=review&&done.has(i);wrong=-1;hint=false
    save();render()
    root.querySelector('.lr-prompt').focus({preventScroll:true})
    window.scrollTo(0,0)
  }
  function select(pick){
    const {step}=steps[at]
    if(solved||!Number.isInteger(pick)||!step.choices[pick])return
    if(pick===step.answer){
      solved=true
      wrong=-1
      done.add(at)
      save()
    }else{
      wrong=pick
      hint=true
    }
    render()
    const control=root.querySelector(solved?'[data-lr=next],[data-lr=finish]':'.lr-wrong')
    control?.focus({preventScroll:true})
    const feedback=root.querySelector('.lr-feedback')
    if(feedback.getBoundingClientRect().bottom>innerHeight)feedback.scrollIntoView({block:'nearest'})
  }
  function render(){
    const {step,chapter,index}=steps[at]
    const part=lessons[chapter]
    const last=at===steps.length-1
    const complete=done.size===steps.length
    const label=last?(complete?'完成教学':'继续未完成章节'):index===part.steps.length-1?'进入下一章':'下一步'
    const chapters=lessons.map((c,i)=>{
      const n=progress(i),all=n===c.steps.length
      return `<button data-chapter="${i}" ${i===chapter?'aria-current="step"':''}>
        <span>${all?'✓':i+1}</span><b>${escape(c.title)}</b><small>${n}/${c.steps.length}</small></button>`
    }).join('')
    const stats=(solved?step.after:step.before).map(([label,value],i)=>{
      const [oldLabel,old]=step.before[i]||[]
      const changed=solved&&old!==value
      const diff=changed&&label===oldLabel&&String(old).length+String(value).length<=10
      return `<div class="${changed?'lr-changed':''}"><small>${escape(label)}</small><b>${diff?'<span>'+escape(old)+' → </span>':''}${escape(value)}</b></div>`
    }).join('')
    const options=step.choices.map((text,i)=>{
      const cls=solved&&i===step.answer?'lr-right':wrong===i?'lr-wrong':''
      return `<button class="${cls}" data-pick="${i}" ${solved?'disabled':''}>${cls==='lr-right'?'✓ ':''}${escape(text)}</button>`
    }).join('')
    root.innerHTML=`<section class="lr" data-course="${course}" data-lesson="${id}" data-step="${at}">
      <div class="lr-bar"><a href="#home">‹ 大厅</a><strong>${escape(title)}</strong>${other}<button data-do="rules:${id}">规则</button></div>
      <div class="lr-shell">
        <aside><div class="lr-progress"><b>${escape(courseName)}</b><span>${done.size} / ${steps.length} 步</span></div>
        <progress max="${steps.length}" value="${done.size}"></progress>
        <div class="lr-index">${chapters}</div>
        <select aria-label="选择教学章节">${lessons.map((c,i)=>'<option value="'+i+'" '+(i===chapter?'selected':'')+'>'+ (i+1)+' · '+escape(c.title)+'　'+progress(i)+'/'+c.steps.length+'</option>').join('')}</select>
        <small class="lr-save">${persistent?'进度保存在本机 · 不占用房间':'本机无法保存进度，本次仍可练习'}</small></aside>
        <div class="lr-paper">
          <div class="lr-cap"><span>第 ${chapter+1} 章 · ${escape(part.title)}</span><span>第 ${index+1} / ${part.steps.length} 步</span></div>
          ${step.label?`<select class="lr-jump" aria-label="选择练习" data-lr-step>${steps.map(({step:s},i)=>'<option value="'+i+'" '+(i===at?'selected':'')+'>'+(done.has(i)?'✓ ':'')+escape(s.label)+'</option>').join('')}</select>`:''}
          <h1 class="lr-prompt" tabindex="-1">${escape(step.prompt)}</h1>
          <div class="lr-stats">${stats}</div>
          <div class="lr-scene">${scene(step,solved)}</div>
          ${inlineChoices?'':`<div class="lr-options" data-size="${step.choices.length}">${options}</div>`}
          <div class="lr-feedback ${solved?'lr-success':wrong>=0?'lr-retry':''}" role="status">
            ${solved?'<b>✓ 操作正确</b>　'+escape(step.explain):hint?(wrong>=0?'<b>再试一次</b>　':'<b>提示</b>　')+escape(step.hint):'选择上方操作。答错可以重试，不会跳过这一步。'}
          </div>
          <div class="lr-controls"><button data-lr="prev" ${at?'':'disabled'}>上一步</button>
          ${solved?'<button data-lr="repeat">再练一次</button><button class="lr-advance" data-lr="'+(last&&complete?'finish':'next')+'">'+label+' →</button>':
            '<button data-lr="hint">'+(hint?'收起提示':'给我提示')+'</button>'}</div>
        </div>
      </div>
    </section>`
    if(hint&&!solved){
      for(const button of root.querySelectorAll('button[data-pick]')){
        if(+button.dataset.pick===step.answer)button.classList.add('lr-cue')
        if(+button.dataset.pick===wrong)button.classList.add('lr-wrong')
      }
    }
  }
  function finish(){
    root.innerHTML=`<section class="lr lr-end"><div class="lr-paper">
      <span class="lr-medal">✓</span><h1>完成《${escape(title)}》${escape(courseName)}</h1>
      <p>${lessons.length} 个章节 · ${steps.length} 步已完成</p>
      <div class="lr-controls"><button data-lr="repeatAll">从头复习</button>
      <button data-do="create:${id}">创建房间</button><button class="lr-advance" data-do="ai:${id}">人机对战</button></div>
      ${other}<a href="#home">返回大厅</a></div></section>`
    window.scrollTo(0,0)
  }
  function jump(i){
    const first=chapterStart(i)
    const missing=lessons[i].steps.findIndex((_,j)=>!done.has(first+j))
    go(first+Math.max(0,missing))
  }
  root.onchange=e=>{
    if(e.target.matches('[data-lr-step]'))go(+e.target.value)
    else if(e.target.matches('.lr aside select'))jump(+e.target.value)
  }
  root.onclick=e=>{
    const b=e.target.closest('[data-pick],[data-chapter],[data-lr]')
    if(!b||b.disabled)return
    if('pick' in b.dataset)return select(Number(b.dataset.pick))
    if('chapter' in b.dataset)return jump(Number(b.dataset.chapter))
    switch(b.dataset.lr){
      case 'hint':hint=!hint;wrong=-1;render();break
      case 'prev':go(at-1,true);break
      case 'next':if(solved)go(at+1<steps.length?at+1:steps.findIndex((_,i)=>!done.has(i)));break
      case 'repeat':go(at);break
      case 'repeatAll':go(0);break
      case 'finish':if(solved&&done.size===steps.length)finish();break
    }
  }
  render()
}
