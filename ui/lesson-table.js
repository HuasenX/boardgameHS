// A separate document keeps the live table's map, open menus and pending
// selections intact. No account, API client, room polling or real send here.
const root=document.querySelector('#table'),cue=document.querySelector('#cue')
const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
let target,mark,chapter,step,room,state,table,run=0,submitted,report,busy=true,synthetic=false

function position(){
  if(!mark?.isConnected)return
  const {left,top,width,height}=mark.getBoundingClientRect()
  const pad=width<42?3:2
  cue.classList.toggle('below',top<29)
  cue.classList.toggle('small',width<180&&height<145)
  Object.assign(cue.style,{left:left-pad+'px',top:top-pad+'px',width:width+2*pad+'px',height:height+2*pad+'px'})
}
function unmark(){
  mark?.removeAttribute('data-guided')
  target=null
  mark=null
  if(cue.matches(':popover-open'))cue.hidePopover()
}
function point(node){
  unmark()
  if(!node)return
  mark=node
  if(step.target)target=node
  node.setAttribute('data-guided',target?'act':'look')
  cue.classList.toggle('observe',!target)
  node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  cue.showPopover()
  position()
}
window.addEventListener('scroll',position,true)
window.addEventListener('resize',()=>requestAnimationFrame(position))
new ResizeObserver(position).observe(root)
function locate(){
  const ref=step.target||step.focus
  return typeof ref==='function'?ref(document,room):ref?document.querySelector(ref):null
}
function render(next){
  state=next
  room={...chapter.room(state),tutorial:true}
  table.renderTable(root,room,action=>{
    if(!submitted||submitted.sent)throw Error('请跟随高亮操作')
    submitted.sent=true
    try{render(chapter.play(state,action))}catch(err){submitted.error=err;throw err}
  })
}
async function resolveStep(token,replaying=false){
  step.enter?.(document,room)
  const until=performance.now()+2250
  let node
  if(step.target||step.focus){
    do{
      node=locate()
      if(node&&!node.disabled&&(replaying||node.getClientRects().length))break
      await tick()
      if(token!==run)return
    }while(performance.now()<until)
    if(step.target&&(!node||node.disabled||!node.getClientRects().length&&!replaying))
      throw Error('无法定位操作 '+String(step.target))
  }
  if(replaying)return node
  point(node)
  busy=false
}
async function after(token){
  // UI handlers may set up their menu or invoke send at the end of a click.
  if(submitted){
    for(let i=0;i<12&&!submitted.sent;i++)await tick()
    if(token!==run)return
    if(submitted.error)throw submitted.error
    if(!submitted.sent)throw Error('操作尚未提交')
  }
  submitted=null
  if(step.advance)render(step.advance(state))
}
function prepare(){
  busy=true
  unmark()
  submitted=step.submit?{}:null
}
function click(node){
  synthetic=true
  try{
    if(node.click)node.click()
    else node.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))
  }finally{synthetic=false}
}
async function load(part,index,restart){
  const token=++run
  busy=true
  unmark()
  if(restart){
    table.disposeTable?.()
    root.replaceChildren()
    for(const dialog of document.querySelectorAll('dialog'))dialog.remove()
    chapter=part
    render(part.start())
    for(let i=0;i<index;i++){
      step=chapter.steps[i]
      const node=await resolveStep(token,true)
      if(token!==run)return
      prepare()
      if(step.target)click(node)
      await after(token)
      if(token!==run)return
    }
  }
  step=chapter.steps[index]
  await resolveStep(token)
}
async function complete(token){
  try{
    await after(token)
    if(token===run)report.next()
  }catch(error){if(token===run)report.error(error)}
}
function redirect(e){
  e.stopImmediatePropagation()
  e.preventDefault()
  if(!busy){
    point(mark)
    report.remind()
  }
}
document.addEventListener('click',e=>{
  if(synthetic)return
  if(busy||!target?.contains(e.target))return redirect(e)
  const token=run
  prepare()
  // Use a task, not a microtask: native clicks run microtasks between handlers.
  setTimeout(()=>{if(token===run)complete(token)},0)
},true)
for(const type of ['pointerdown','dblclick','contextmenu','cancel','wheel']){
  document.addEventListener(type,e=>{
    if(synthetic||type==='pointerdown'&&!busy&&target?.contains(e.target))return
    if(type==='wheel'&&e.target.closest('dialog,.cg-timeline'))return
    e.stopImmediatePropagation()
    if(type!=='pointerdown')e.preventDefault()
  },{capture:true,passive:false})
}
document.addEventListener('keydown',e=>{
  if(e.key==='Tab')return
  if(['Enter',' '].includes(e.key)&&e.target===target)return
  redirect(e)
},true)
window.lessonTable=async(id,cards,callbacks)=>{
  report=callbacks
  const view=['reversi','gomoku'].includes(id)?'classic':id==='twilight'?'ts':id
  const [ui,course]=await Promise.all([import('./'+view+'.js'),import('./learn-'+id+(cards?'-cards':'')+'.js')])
  table=ui
  return {chapters:course.chapters,load,
    proceed(){if(!busy&&!step.target){prepare();complete(run)}},
    locate(){
      if(busy)return
      point(mark)
      if(target){
        if(!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1')
        target.focus({preventScroll:true})
      }
    }
  }
}
