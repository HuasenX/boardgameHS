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
s.hands=[[8,7,22,33,9,10,16,14],[18,20,28,25,35,19,23,26]]
const seat=['?us','?norad'].includes(location.search)?1:0
const act=(seat,value,count)=>{s=play(s,seat,{serial:s.serial,value,count})}
if(location.search==='?norad'){
  s.hands=[[8,46,22,33,9,10,16,14],[106,20,28,25,35,19,23,26]]
  act(0,'poland',6)
  act(1,'canada',2)
  act(1,'westgermany',5)
  act(0,8)
  act(1,106)
  act(0,'event:46')
  act(0,2)
}
if(location.search==='?salt'){
  s.hands=[[8,43,22,33,9,10,16,14],[106,20,28,25,35,19,23,26]]
  s.discard=[7,5,30,32,13,17,24,103,58,61,44]
  act(0,'poland',6)
  act(1,'westgermany',7)
  act(0,8)
  act(1,106)
  act(0,'event:43')
}
window.fetch=async (path,options)=>{
  if(path==='/api/me')return Response.json({user:'测试玩家'})
  s=JSON.parse(localStorage.getItem('game'))||s
  if(options.body){
    const {action}=JSON.parse(options.body)
    s=play(s,seat,action)
    if(location.search!=='?two' && s.queue[0]?.type==='event' && s.queue[0]?.id===22 && s.wait?.seat===1)act(1,'romania')
    if(s.phase==='setup' && view(s,1).options.length)act(1,'westgermany',7)
    if(s.phase==='headline' && s.headlines[0])act(1,18)
    localStorage.setItem('game',JSON.stringify(s))
  }
  return Response.json({room:{id:'TEST01',game:'twilight',seat,version:s.serial,status:'playing',
    expiresAt:Date.now()+86400000,players:['测试玩家','对手'],view:view(s,seat),logs:logs(s,seat)}})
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
    context=browser.new_context(viewport=dict(width=w,height=h),has_touch=touch,is_mobile=touch,locale='zh-CN')
    context.set_default_timeout(4500)
    page=context.new_page()
    page.on('pageerror',lambda ex:print('ERROR',ex,flush=True))
    context.route('**/*',assets)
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
          const bar=document.querySelector('.ts-areas').getBoundingClientRect()
          for(const tool of document.querySelectorAll('.ts-areas button,.ts-areas input')){
            const r=tool.getBoundingClientRect()
            if(r.right>bar.right+1||r.left<bar.left-1)clipped.push('toolbar '+tool.outerHTML.slice(0,60))
          }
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
        two=name=='laptop'
        page.goto('https://board.test/'+('?two' if two else '')+'#room/TEST01')
        page.locator('.ts-viewport').wait_for()
        shot('start')
        check()
        # One click must open a legal country from the full board without
        # changing scale. Exercise native mouse clicks and touch taps.
        def camera():
            return page.locator('.ts-paper').evaluate('el=>el.style.transform')
        def twice(sel):
            node=page.locator(sel)
            if touch:
                box=node.bounding_box()
                for _ in range(2):
                    page.touchscreen.tap(box['x']+box['width']/2,box['y']+box['height']/2)
            else:
                node.dblclick()
        tile='[data-place=poland]'
        full=camera()
        press(tile)
        page.locator('[data-more]').wait_for()
        assert '波兰' in page.locator('.ts-details').inner_text()
        assert camera()==full
        shot('select')
        press('.ts-dismiss')
        twice(tile)
        page.wait_for_timeout(350)
        assert not page.locator('dialog.ts-modal').is_visible()
        assert camera()!=full, 'double tap did not zoom'
        assert page.locator('[data-all-areas]').is_checked()
        shot('detail')
        twice(tile)
        page.wait_for_timeout(350)
        assert camera()==full, 'second double tap did not restore the overview'
        assert not page.locator('dialog.ts-modal').is_visible()
        check()
        press(tile)
        press('[data-commit]')
        page.locator('[data-undo]').wait_for()
        check()
        assert page.locator('[data-place=poland] .ts-f0').inner_text()=='1'
        assert camera()==full, 'placement moved the map'
        press('[data-undo]')
        page.locator('[data-undo]').wait_for(state='detached')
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
        press('[data-place=romania]')
        page.locator('dialog.ts-country-menu').wait_for()
        press('[data-commit]')
        press('[data-place=poland]')
        page.locator('dialog.ts-country-menu').wait_for()
        for _ in range(4):press('[data-more]')
        press('[data-commit]')
        shot('hand')
        press('.ts-fan [data-card="8"]')
        press('[data-commit]')
        page.locator('[data-ack]').wait_for()
        assert page.locator('dialog .ts-receipt').count()==2
        press('[data-ack]')
        press('.ts-fan [data-card="7"]')
        shot('card')
        press('[data-operation=influence]')
        shot('ops')
        check()
        press('[data-retract]')
        press('[data-scores]')
        shot('scores')
        press('.ts-dismiss')
        check()
        press('.ts-fan [data-card="22"]')
        shot('order')
        press('[data-commit]:has-text("先结算对方事件")')
        if two:
            page.locator('.ts-prompt:has-text("等待对手")').wait_for()
            assert not page.locator('[data-event-ack]').count()
            other=context.new_page()
            other.goto('https://board.test/?us#room/TEST01')
            other.locator('[data-ack]').wait_for()
            assert other.locator('dialog .ts-receipt').count()==2
            other.locator('[data-ack]').click()
            other.locator('[data-area=east]').click()
            other.locator('[data-place=romania]').click()
            other.locator('dialog.ts-country-menu').wait_for()
            other.screenshot(path=OUT/f'{name}-opponent.png',animations='disabled')
            other.locator('[data-commit]').click()
            other.locator('.ts-prompt:has-text("等待对手")').wait_for()
            other.close()
            page.bring_to_front()
        page.locator('[data-event-ack]').wait_for()
        if two:
            page.reload()
            page.locator('[data-event-ack]').wait_for()
        shot('event')
        receipt=page.locator('.ts-receipt').inner_text()
        assert '罗马尼亚' in receipt and '0 → 1' in receipt, receipt
        assert not page.locator('.ts-commands').is_visible()
        press('[data-event-ack]')
        shot('continue')
        if two:
            page.reload()
            page.locator('.ts-commands').wait_for()
            assert not page.locator('[data-event-ack]').count()
            press('[data-replay-event]')
            assert '罗马尼亚' in page.locator('.ts-receipt').inner_text()
            press('.ts-dismiss')
        press('.ts-commands [data-select]:has-text("放置影响力")')
        assert not page.locator('[data-event-ack]').is_visible()
        check()
        print(name,'OK',flush=True)
    except Exception as e:
        shot('error')
        print(name,str(e)[:300],flush=True)
        return False
    finally:
        context.close()
    return True

def preview_cards(browser,name,w,h,touch):
    context=browser.new_context(viewport=dict(width=w,height=h),has_touch=touch,is_mobile=touch,locale='zh-CN')
    context.set_default_timeout(3500)
    context.route('**/*',assets)
    page=context.new_page()
    page.goto('https://board.test/?salt#room/TEST01')
    page.locator('[data-ack]').wait_for()
    assert page.locator('dialog .ts-receipt').count()==2
    page.locator('[data-ack]').click()
    tip=page.locator('.ts-hover-card')
    session=context.new_cdp_session(page) if touch else None
    def inspect(selector,title):
        item=page.locator(selector).first
        item.scroll_into_view_if_needed()
        if touch:
            box=item.bounding_box()
            point={'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}
            session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[point]})
        else:
            item.hover()
        tip.wait_for()
        assert title in tip.inner_text(),(name,title,tip.inner_text())
        assert tip.evaluate("""el=>{
            const r=el.getBoundingClientRect()
            return el.scrollHeight<=el.clientHeight+1 && r.left>=0 && r.top>=0 &&
                r.right<=innerWidth && r.bottom<=innerHeight && getComputedStyle(el).pointerEvents==='none'
        }"""),(name,title)
        if item.get_attribute('data-effect') is not None:
            assert '泥潭' in tip.inner_text() and not tip.locator('.ts-picture').count()
            assert tip.bounding_box()['width']<=285 and tip.bounding_box()['height']<200
            if item.get_attribute('data-alert') is not None:
                assert '可加 1 点' in tip.inner_text()
                page.screenshot(path=OUT/f'{name}-effect.png')
        if title=='五年计划':
            assert tip.bounding_box()['y']+tip.bounding_box()['height']<=page.locator('.ts-prompt').bounding_box()['y']
            page.screenshot(path=OUT/f'{name}-preview.png')
        if touch:
            session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
            tip.wait_for(state='detached')
            assert not page.locator('.ts-query').is_visible()
    inspect('.ts-commands [data-card="7"]','社会主义政府')
    inspect('.ts-commands [data-card="5"]','五年计划')
    inspect('.ts-current','限制战略武器谈判')
    if not touch:
        inspect('.ts-intelligence [data-card="106"]','北美防空司令部')
        inspect('.ts-logs [data-read-card="8"]','菲德尔')
        page.mouse.move(2,2)
        assert not tip.count()
    page.locator('[data-info=piles]:visible').first.click()
    inspect('dialog .ts-tags [data-card="7"]','社会主义政府')
    inspect('dialog .ts-tags [data-card="106"]:not([data-effect])','可跨回合反复触发')
    inspect('dialog [data-effect][data-card="106"]','泥潭')
    page.locator('dialog .ts-dismiss').click()
    page.locator('[data-info=logs]:visible').first.click()
    inspect('dialog [data-read-card="8"]','菲德尔')
    page.locator('dialog .ts-dismiss').click()
    item=page.locator('.ts-commands [data-card="7"]')
    (item.tap if touch else item.click)()
    assert '社会主义政府' in page.locator('dialog .ts-detailcard').inner_text()
    assert page.locator('dialog [data-commit]').count()==1
    page.goto('https://board.test/?norad#room/TEST01')
    page.locator('[data-ack]').wait_for()
    assert page.locator('dialog .ts-receipt').count()==2
    page.locator('[data-ack]').click()
    page.locator('.ts-turn-info:has-text("北美防空司令部")').wait_for()
    if touch:
        page.locator('.ts-compact-tool[data-alert]').tap()
        assert page.locator('dialog.ts-modal').evaluate('el=>el.scrollTop===0')
        assert page.locator('dialog [data-alert]').bounding_box()['y']<h-40
    scope='dialog' if touch else '.ts-intelligence'
    selector=scope+' [data-effect][data-alert][data-card="106"]'
    inspect(selector,'可加 1 点')
    page.locator(selector).click()
    assert page.locator('dialog .ts-detailcard .ts-picture').count()
    page.locator('dialog .ts-dismiss').click()
    page.locator('.ts-commands button:has-text("放弃")').click()
    page.locator('.ts-effect-line:has-text("放弃加点")').wait_for()
    assert not page.locator('[data-alert][data-card="106"]').count()
    context.close()
    print(name,'card previews OK',flush=True)


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        devices=[d for d in DEVICES if len(sys.argv)<3 or d[0] in sys.argv[2:]]
        for device in devices:preview_cards(browser,*device)
        results=[run(browser,*d) for d in devices]
        browser.close()
        assert results and all(results)
