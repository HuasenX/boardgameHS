"""Try the real targets with a browser, without creating an account or room.
Default runs the complete base courses on phone and laptop, plus three sizes.
Pass 'cards' to walk the 110-card track. Set WIDTH or GAME to focus a run."""
from pathlib import Path
import os, sys, runpy, shutil
from playwright.sync_api import sync_playwright

base=runpy.run_path('tests/brass-browser.py')
out=Path('dist/teaching')
out.mkdir(exist_ok=True,parents=True)
errors=[]
courses=['twilight/cards'] if 'cards' in sys.argv else ['gomoku','reversi','brass','twilight']
sizes=[(390,844),(1280,720),(320,568),(844,390),(820,1180)]
with base['local_server']() as url,sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    for w,h in sizes:
        if os.getenv('WIDTH') and str(w)!=os.getenv('WIDTH'):continue
        if 'cards' in sys.argv and w!=390:continue
        page=browser.new_page(viewport={'width':w,'height':h},has_touch=w<=1024,locale='zh-CN')
        page.set_default_timeout(40000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:print(m.text[:160]) if m.type=='error' else None)
        page.on('request',lambda r:errors.append(r.url) if r.method!='GET' else None)
        def wait(c,i):
            page.wait_for_selector(f'.lr[data-ready=yes][data-chapter="{c}"][data-step="{i}"], .lr[data-ready=error]')
            assert page.locator('.lr[data-ready=error]').count()==0,(game,c,i)
        def tap(b):
            if w<=1024:b.tap(timeout=16000)
            else:b.click(timeout=16000)
        for game in courses:
            if os.getenv('GAME') and game!=os.getenv('GAME'):continue
            label=game.replace('/','-')+'-'+str(w)
            page.goto(url+'/#learn/'+game)
            c=i=0
            try:
                wait(0,0)
                n=page.locator('.lr option').count()
                first=True
                while c<n:
                    wait(c,i)
                    if i==0:
                        steps=int(page.locator('.lr progress').get_attribute('max'))
                        if c==0 or c==105:
                            page.screenshot(path=out/f'{label}-{c}.png')
                        if c%10==0 or n<20: print(label,c,steps,flush=True)
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
                    frame=page.frame_locator('.lr iframe')
                    assert frame.locator('#table > *').count()
                    if i==1 and first and w in (390,1280):
                        first=False
                        tap(page.locator('[data-lr=peek]'))
                        assert not page.locator('.lr-guide').is_visible()
                        assert not page.locator('.lr-shade').is_visible()
                        assert page.locator('.lr iframe').evaluate('f=>f.inert')
                        tap(page.locator('[data-lr=peek]'))
                        wait(c,i)
                        assert page.locator('.lr-guide').is_visible()
                        assert page.locator('.lr-ring').is_visible()
                        tap(page.locator('[data-lr=prev]'))
                        wait(0,0)
                        i=0
                        continue
                    if i==2 and c==0 and w in (390,1280):
                        page.reload()
                        wait(c,i)
                        page.screenshot(path=out/f'{label}-resume.png')
                    if page.locator('[data-lr=next]').is_visible():
                        tap(page.locator('[data-lr=next]'))
                    else:
                        target=frame.locator('[data-guided=act]')
                        assert target.count()==1
                        tap(target)
                    i+=1
                    if i==steps:
                        c+=1
                        i=0
                    if w not in (390,1280) and (i>=5 or c):break
                if c==n:
                    page.locator('.lr-end [data-do^=ai]').wait_for()
                    tap(page.locator('[data-lr=again]'))
                    wait(0,0)
                print(label,'OK',flush=True)
            except Exception:
                print(label,'chapter',c,'step',i,'errors',errors,flush=True)
                print(page.locator('.lr-bar').inner_text()[-220:])
                page.screenshot(path=out/f'{label}-failed.png')
                raise
        page.close()
    browser.close()
assert not errors,errors
