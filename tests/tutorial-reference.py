"""Exercise lookup, return and worked examples on the actual tutorial board."""
from pathlib import Path
import runpy, shutil
from playwright.sync_api import sync_playwright

out = Path('dist/guide')
out.mkdir(parents=True, exist_ok=True)
with runpy.run_path('tests/brass-browser.py')['local_server']() as url, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    for w,h in [(390,844),(844,390),(1280,720)]:
        p=browser.new_page(viewport={'width':w,'height':h},has_touch=True,locale='zh-CN')
        writes=[]
        p.on('request',lambda r:writes.append(r.url) if r.method!='GET' else None)
        def wait(n,k):
            p.locator(f'.lr[data-ready=yes][data-chapter="{n}"][data-step="{k}"]').wait_for()
        def choose(n):
            p.locator('.lr-bar select').select_option(str(n))
            wait(n,0)
        def tap(action):
            p.locator('[data-lr='+action+']').tap()
        def snap(name):
            p.screenshot(path=out/f'{name}-{w}.png')
        p.goto(url+'/#learn/twilight')
        wait(0,0)
        choose(4)
        assert '2 ×' in p.locator('.lr-math').inner_text()
        snap('coup-rule')
        tap('terms')
        d=p.locator('.lr-reference')
        assert d.is_visible() and '事件修正' in d.inner_text()
        assert d.locator('summary',has_text='政变').count()
        d.locator('input').fill('占领')
        assert '≥' in d.inner_text()
        snap('control-lookup')
        d.locator('input').fill('政变')
        assert '2 × 稳定度' in d.locator('details').first.inner_text()
        tap('return')
        wait(4,0)
        for i in range(5):
            if p.locator('[data-lr=next]').is_visible():
                tap('next')
            else:
                p.frame_locator('iframe').locator('[data-guided=act]').tap()
            wait(4,i+1)
        snap('coup-outcome')
        assert '4 + 3 + 0' in p.locator('.lr-math').inner_text()
        tap('terms')
        p.keyboard.press('Escape')
        assert not d.is_visible()
        wait(4,5)
        p.reload()
        wait(4,5)
        tap('prev')
        wait(4,4)
        assert '最低' in p.locator('.lr-rule').inner_text()
        p.goto(url+'/#learn/twilight/cards')
        wait(0,0)
        choose(10)
        p.frame_locator('iframe').locator('[data-guided=act]').tap()
        wait(10,1)
        tap('terms')
        assert '日本' in d.locator('.lr-explain').inner_text()
        assert d.evaluate('d=>d.scrollWidth <= d.clientWidth+1')
        snap('war-card')
        tap('return')
        wait(10,1)
        p.frame_locator('iframe').locator('[data-guided=act]').tap()
        wait(10,2)
        tap('terms')
        assert '美国领先 1 分' in d.locator('.lr-explain').inner_text()
        assert '苏联领先 1 分' in d.locator('.lr-explain').inner_text()
        snap('war-score')
        tap('return')
        assert not writes
        p.close()
        print(w,'reference, calculation, restore and return OK',flush=True)
    browser.close()
