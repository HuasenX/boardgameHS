// A separate document keeps the live table's map, open menus and pending
// selections intact. No account, API client, room polling or real send here.
const root=document.querySelector('#table')
const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
let target,mark,chapter,step,room,state,table,run=0,submitted,report,busy=true,synthetic=false

// Measure after scrolling and clipping, including when the game opens a
// native dialog above the board. The outer page paints both mask and coach.
function bounds(node){
  if(!node?.isConnected)return null
  let {left,top,right,bottom}=node.getBoundingClientRect()
  const limit=(x,y,r,b)=>{
    left=Math.max(left,x);top=Math.max(top,y)
    right=Math.min(right,r);bottom=Math.min(bottom,b)
  }
  limit(0,0,innerWidth,innerHeight)
  for(let el=node.parentElement;el;el=el.parentElement){
    const css=getComputedStyle(el)
    if(css.display==='contents')continue
    if(css.overflowX==='visible'&&css.overflowY==='visible'||el===document.body)continue
    const r=el.getBoundingClientRect()
    limit(r.left,r.top,r.right,r.bottom)
    if(el.matches('dialog[open]')||css.position==='fixed')break
  }
  return right>left&&bottom>top?{x:left,y:top,w:right-left,h:bottom-top}:null
}
function find(ref){
  return typeof ref==='function'?ref(document,room):ref?document.querySelector(ref):null
}
function geometry(){
  const spot=bounds(mark)
  const context=step?.context?find(step.context):target?.closest('dialog')||
    target?.closest('.cg-board,.ts-amount,.bb-hand,.ts-fan')
  const panel=target?.closest('dialog')
  return {spot,other:context!==mark?bounds(context):null,
    panel:panel&&panel!==context&&panel.contains(context)?bounds(panel):null}
}
function position(){
  if(!busy&&mark)report.position(geometry())
}
let scheduled
function update(){
  cancelAnimationFrame(scheduled)
  scheduled=requestAnimationFrame(position)
}
window.addEventListener('scroll',update,true)
const observer=new ResizeObserver(update)
observer.observe(root)
function unmark(){
  if(mark){mark.removeAttribute('data-guided');observer.unobserve(mark)}
  target=null
  mark=null
}
function point(node){
  unmark()
  if(!node)return
  mark=node
  if(step.target)target=node
  node.setAttribute('data-guided',target?'act':'look')
  node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  observer.observe(node)
  position()
}
window.addEventListener('resize',()=>{
  if(busy||!mark)return
  requestAnimationFrame(()=>{
    if(busy||!mark)return
    const current=locate()
    if(current&&current!==mark)point(current)
    if(!bounds(mark))mark.scrollIntoView({block:'center',inline:'nearest'})
    update()
  })
})
function locate(){return find(step.target||step.focus)}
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
      if(node&&(!step.target||!node.disabled)&&(replaying||node.getClientRects().length))break
      await tick()
      if(token!==run)return
    }while(performance.now()<until)
    if(step.target&&(!node||node.disabled||!node.getClientRects().length&&!replaying))
      throw Error('无法定位操作 '+String(step.target))
  }
  if(replaying)return node
  point(node)
  busy=false
  return geometry()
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
  return resolveStep(token)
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
  const reference=id==='twilight'?await import('./learn-ts-reference.js'):
    id==='brass'?await import('./learn-brass-reference.js'):null
  return {chapters:course.chapters,load,geometry,reference,
    renderAid(host){reference?.renderAid?.(host,room.view,step)},
    scoreNote(){
      if(!step?.scoreCard)return ''
      const receipt=room.view.receipts.findLast(r=>r.card===step.scoreCard&&r.number>room.tutorialRead)
      return reference.scoreChange(receipt)
    },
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
