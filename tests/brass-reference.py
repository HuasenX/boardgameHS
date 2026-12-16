"""Tap through Brass's lesson, simulate changes and verify they're local."""
import runpy,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path('dist/guide')
out.mkdir(parents=True,exist_ok=True)
with runpy.run_path('tests/brass-browser.py')['local_server']() as url,sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    for w,h in [(390,844),(844,390),(1280,720)]:
        page=browser.new_page(viewport={'width':w,'height':h},has_touch=True,locale='zh-CN')
        errors=[]
        page.on('request',lambda r:errors.append(r.url) if r.method!='GET' else None)
        page.on('pageerror',lambda e:errors.append(str(e)))
        def wait(chapter,step):
            page.locator(f'.lr[data-ready=yes][data-chapter="{chapter}"][data-step="{step}"]').wait_for()
        def choose(chapter):
            page.locator('.lr-bar select').select_option(str(chapter))
            wait(chapter,0)
        def button(name):
            return page.locator(f'[data-lr="{name}"]')
        def step_to(chapter,start,end):
            for i in range(start,end):
                wait(chapter,i)
                if button('next').is_visible():button('next').tap()
                else:page.frame_locator('iframe').locator('[data-guided=act]').tap()
            wait(chapter,end)
        def snapshot(name):
            page.screenshot(path=out/f'brass-{name}-{w}.png')
        page.goto(url+'/#learn/brass')
        wait(0,0)
        choose(4)
        button('terms').tap()
        popup=page.locator('.lr-reference')
        def trial(action):
            popup.locator('[data-sim='+action+']').tap()
        def output():
            return popup.locator('output').inner_text()
        assert '第 33 格' in output()
        trial('loan')
        assert '退 7 格' in output() and '第 26 格' in output()
        assert popup.evaluate('d=>d.scrollWidth<=d.clientWidth+1')
        snapshot('loan')
        trial('one')
        assert '收 £9' in output()
        trial('reset')
        assert '第 33 格' in output()
        popup.locator('input[type=search]').fill('翻面')
        assert '最后一份资源' in popup.locator('details[open]:visible').first.inner_text()
        button('return').tap()
        wait(4,0)
        step_to(4,0,5)
        assert '第 26 格' in page.frame_locator('iframe').locator('.bp-summary').inner_text()
        choose(1)
        step_to(1,0,10)
        button('terms').tap()
        assert '第 10 格' in output()
        trial('five')
        assert '第 15 格' in output() and '收 £3' in output()
        rail=popup.locator('.lr-rail')
        assert '10 格' in rail.inner_text() and '15 格' in rail.inner_text()
        top=popup.locator('.lr-reference-top').bounding_box()
        assert rail.bounding_box()['y']>=top['y']+top['height']-1
        snapshot('income')
        button('return').tap()
        step_to(1,10,12)
        assert '现金 £5' in page.frame_locator('iframe').locator('.bp-summary').inner_text()
        snapshot('flip')
        page.reload()
        wait(1,12)
        choose(10)
        step_to(10,0,15)
        snapshot('score')
        assert '65 分' in page.locator('.lr-math').inner_text()
        step_to(10,15,16)
        assert '65 分' in page.frame_locator('iframe').locator('.bp-result').inner_text()
        snapshot('tie')
        assert not errors,errors
        print(w,'loan, search, income, reload and scoring OK',flush=True)
        page.close()
    browser.close()
