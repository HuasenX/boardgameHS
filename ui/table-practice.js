import {tutorial} from './tutorial.js'
let active
export function closePractice(){
  const dialog=active
  active=null
  if(!dialog)return
  if(dialog.open)dialog.close()
  dialog.remove()
}
export async function openPractice(room,game,step,card=false){
  if(!(card?game.practice:game.learn))return
  closePractice()
  const dialog=active=document.createElement('dialog')
  dialog.id='quick-drill'
  dialog.setAttribute('aria-label',game.title+' · 局内教学')
  dialog.innerHTML='<button>返回对局 ×</button>'
  dialog.firstChild.onclick=closePractice
  document.body.append(dialog)
  dialog.addEventListener('close',()=>{if(active===dialog)closePractice()},{once:true})
  dialog.showModal()
  try{
    const index=step==null?(await game.learn()).recommend?.(room.view,room.seat):Number(step)-(card?1:0)
    if(active!==dialog)return
    tutorial(dialog,{id:room.game,title:game.title,course:room.game+(card?'/cards':''),
      practice:{index,close:closePractice}})
  }catch(error){
    if(active===dialog){closePractice();throw error}
  }
}
