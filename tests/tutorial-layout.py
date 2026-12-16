"""Walk the real teaching table in Chromium. Check collisions and hit testing.
Examples: python3 tests/tutorial-layout.py 390 1280
          GAME=twilight/cards python3 tests/tutorial-layout.py 390
"""
import os, runpy,sys,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
base=runpy.run_path('tests/brass-browser.py')
out=Path('dist/guide')
out.mkdir(parents=True,exist_ok=True)
widths=[int(v) for v in sys.argv[1:]] or [390,1280,320,844,820]
games=os.environ.get('GAME','gomoku reversi brass twilight').split()
errors=[]
script="""async () => {
 const shell=document.querySelector('.lr'), frame=shell.querySelector('iframe'),doc=frame.contentDocument
 const next=shell.querySelector('[data-lr=next]'),card=shell.querySelector('.lr-guide')
 const wait=()=>new Promise(r=>setTimeout(r,8))
 let last='',n=0, stamp=Date.now(), mistakes=[]
 while(n<750){
  if(shell.querySelector('.lr-end'))return {n,mistakes}
  const key=shell.dataset.chapter+'/'+shell.dataset.step
  if(shell.dataset.ready==='error'||Date.now()-stamp>15000)throw Error('stuck after '+last+' at '+key)
  if(last===key||shell.dataset.ready!=='yes'){await wait();continue}
  const node=doc.querySelector('[data-guided]'),act=doc.querySelector('[data-guided=act]')
  const f=frame.getBoundingClientRect(),b=card.getBoundingClientRect()
  function check(condition,why){
   if(!condition)mistakes.push([key,why,card.innerText.slice(0,28)])
  }
  check(b.left>=-1&&b.top>=-1&&b.bottom<=innerHeight+1&&b.right<=innerWidth+1,'guide-out')
  check(document.documentElement.scrollWidth<=innerWidth+1,'page-out')
  check([...card.children].every(c=>c.clientWidth>=c.scrollWidth-1),'guide-overflow')
  const content=card.querySelector('.lr-body')
  if(content.scrollHeight>content.clientHeight+2&&shell.dataset.kind==='act'){
    const action=card.querySelector('.lr-text')
    check(action.getBoundingClientRect().top<content.getBoundingClientRect().bottom-10,'instruction-hidden')
  }
  if(node){
   const box=node.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2
   const glow=shell.querySelector('.lr-ring').getBoundingClientRect()
   check(glow.width>0&&glow.height>0,'missing-spot')
   check(glow.right<=b.left||b.right<=glow.left||glow.bottom<=b.top||b.bottom<=glow.top,'overlap')
   if(act){
    check(node.contains(doc.elementFromPoint(x,y)),'inner-hit')
    check(document.elementFromPoint(x+f.left,y+f.top)===frame,'outer-hit')
   }
  }else{
   check(!['act','tour'].includes(shell.dataset.kind),'missing-target')
   check(Math.abs((b.left+b.right)/2-innerWidth/2)<3,'not-centered')
  }
  if(!act)check(document.elementFromPoint(...((r)=>[r.x+r.width/2,r.y+r.height/2])(next.getBoundingClientRect()))===next,'next-hit')
  if(mistakes.length>40)throw Error(JSON.stringify(mistakes.slice(0,8)))
  last=key;n++;stamp=Date.now()
  if(!act)next.click()
  else if(act.click)act.click()
  else act.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))
 }
 throw Error('did not finish')
}"""
with base['local_server']() as url,sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    for width in widths:
        height={390:844,1280:720,820:1180,320:568,844:390,667:375,1920:1080}[width]
        p=browser.new_page(viewport={'width':width,'height':height},has_touch=width<=1024)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('request',lambda r:errors.append(r.url) if r.method!='GET' else None)
        p.on('console',lambda m:print(m.text[:160]) if m.type=='error' else None)
        for game in games:
            tag=f"{game.replace('/','-')}-{width}"
            try:
                p.goto(url+'/#learn/'+game)
                p.wait_for_selector('.lr[data-ready=yes]')
                p.screenshot(path=out/(tag+'.png'))
                result=p.evaluate(script)
                print(tag,result,flush=True)
                if result['mistakes']:errors.append(tag)
            except Exception as e:
                print(tag,str(e)[:1000],flush=True)
                p.screenshot(path=out/(tag+'-error.png'))
                errors.append(tag)
        p.close()
    browser.close()
assert not errors,errors
