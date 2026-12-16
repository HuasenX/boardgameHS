"""Offline Chromium exercise of the real table UI. No server or account required."""
import mimetypes
from pathlib import Path
from shutil import which
import sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1] if len(sys.argv)>1 else 'dist/test-screens')
OUT.mkdir(exist_ok=True,parents=True)
DEVICES = [('laptop',1280,720,False),('phone',390,844,True),('sideways',844,390,True),
           ('ipad',820,1180,True),('wide',1920,1080,False)]
# Only the transport is stubbed. Actions use the real turn engine and hidden views.
FIXTURE = """
import {create,play,view,logs} from '/games/twilight.mjs'
let s=create({civilWar:true})
s.hands=[[8,7,31,33,9,10,16,14],[18,20,28,25,35,19,23,26]]
const act=(seat,value,count)=>{s=play(s,seat,{serial:s.serial,value,count})}
window.fetch=async (path,options)=>{
  if(path==='/api/me')return Response.json({user:'测试玩家'})
  if(options.body){
    const {action}=JSON.parse(options.body)
    s=play(s,0,action)
    if(s.phase==='setup' && view(s,1).options.length)act(1,'westgermany',7)
    if(s.phase==='headline' && s.headlines[0])act(1,18)
  }
  return Response.json({room:{id:'TEST01',game:'twilight',seat:0,version:s.serial,status:'playing',
    expiresAt:Date.now()+86400000,players:['测试玩家','对手'],view:view(s,0),logs:logs(s,0)}})
}
await import('/ui/main.js')
"""

def assets(route):
    url=urlparse(route.request.url)
    path=(ROOT/url.path.lstrip('/')).resolve()
    if url.hostname!='board.test' or not path.is_relative_to(ROOT):
        return route.abort()
    if url.path=='/':
        html=(ROOT/'index.html').read_text().replace('/ui/main.js?v=4','/fixture.js')
        return route.fulfill(content_type='text/html; charset=utf-8',body=html)
    if url.path=='/fixture.js':
        return route.fulfill(content_type='text/javascript',body=FIXTURE)
    if not path.is_file():
        return route.fulfill(status=404)
    mime='text/javascript' if path.suffix in ['.mjs','.js'] else mimetypes.guess_type(path)[0]
    return route.fulfill(path=path,content_type=mime)

def run(browser,name,w,h,touch):
    page=browser.new_page(viewport=dict(width=w,height=h),has_touch=touch,is_mobile=touch,locale='zh-CN')
    page.set_default_timeout(3000)
    page.on('pageerror',lambda ex:print('ERROR',ex,flush=True))
    page.route('**/*',assets)
    def press(sel):
        node=page.locator(sel)
        (node.tap if touch else node.click)()
    def shot(tag):
        page.screenshot(path=OUT/f'{name}-{tag}.png',animations='disabled')
    def check():
        # Let ResizeObserver fit the map after rotation or a folding panel.
        page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
        issues=page.evaluate("""()=>{
          const v=document.querySelector('.ts-viewport').getBoundingClientRect()
          const clipped=[...document.querySelectorAll('.ts-match')].filter(el=>{
            const r=el.getBoundingClientRect()
            return r.left<v.left||r.right>v.right||r.top<v.top||r.bottom>v.bottom
          }).map(el=>el.dataset.place)
          // The red badge's separator must stay outside the painted digit.
          for(const badge of document.querySelectorAll('.ts-label i')){
            if(!badge.offsetWidth)continue
            const svg=badge.querySelector('svg'), path=svg.querySelector('path')
            const d=path.getBBox(), stroke=parseFloat(getComputedStyle(path).strokeWidth)/2
            const r=badge.getBoundingClientRect(), s=svg.getBoundingClientRect()
            const label=badge.closest('button').getAttribute('aria-label')
            const scale=r.width/badge.offsetWidth
            const border=parseFloat(getComputedStyle(badge).borderLeftWidth)*scale
            if(!d.width || !d.height || d.x<stroke || d.y<stroke ||
               d.x+d.width+stroke>20 || d.y+d.height+stroke>24 ||
               s.left<r.left+border-.1 || s.right>r.right+.1 || s.top<r.top-.1 || s.bottom>r.bottom+.1 ||
               !label.includes('稳定度 '+svg.textContent))clipped.push(label)
          }
          for(const chip of document.querySelectorAll('.ts-chips > span')){
            if(chip.scrollWidth>chip.clientWidth+1)clipped.push('influence '+chip.textContent)
          }
          if(document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight+1)clipped.push('page')
          return clipped
        }""")
        assert not issues, issues
    try:
        page.goto('https://board.test/#room/TEST01')
        page.locator('.ts-viewport').wait_for()
        shot('start')
        check()
        if page.locator('.ts-quick').is_visible():
            press('.ts-quick [data-country=poland]')
            page.locator('[data-more]').wait_for()
            press('.ts-dismiss')
        press('[data-info=guide]')
        page.locator('.ts-key').wait_for()
        press('.ts-dismiss')
        for key in ['eu','as','af','me','ca','sa','sea','west','east']:
            press('[data-area='+key+']')
            check()
            if key in ['eu','as']:shot(key)
            if key=='eu':assert page.locator('[data-place=canada].ts-match').count()
            if key=='ca':
                assert page.locator('[data-place=mexico].ts-match').count()
                assert page.locator('[data-place=japan].ts-match').count()
                if touch:
                    for x,y in [(h,w),(w,h)]:
                        page.set_viewport_size(dict(width=x,height=y))
                        check()
        press('[data-all-areas]')
        press('[data-area=east]')
        check()
        shot('east')
        press('[data-fold=race]')
        check()
        press('[data-fold=race]')
        press('[data-place=poland]')
        if not page.locator('dialog.ts-modal').is_visible():press('[data-place=poland]')
        for _ in range(5):press('[data-more]')
        press('[data-commit]')
        shot('hand')
        press('.ts-fan [data-card="8"]')
        press('[data-commit]')
        for _ in range(2):press('[data-ack]')
        press('.ts-fan [data-card="7"]')
        shot('card')
        press('[data-commit]:has-text("点行动")')
        press('[data-select]:has-text("影响力")')
        shot('ops')
        check()
        press('[data-retract]')
        press('[data-scores]')
        shot('scores')
        press('.ts-dismiss')
        check()
        print(name,'OK',flush=True)
    except Exception as e:
        shot('error')
        print(name,str(e)[:300],flush=True)
        return False
    finally:
        page.close()
    return True

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        results=[run(browser,*d) for d in DEVICES if len(sys.argv)<3 or d[0] in sys.argv[2:]]
        browser.close()
        assert results and all(results)
