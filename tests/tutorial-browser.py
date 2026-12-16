"""Exercise all lessons without accounts or live writes. Run from the project root."""
from pathlib import Path
import json, runpy, shutil, subprocess
from playwright.sync_api import sync_playwright

base = runpy.run_path('tests/brass-browser.py')
out = Path('dist/teaching')
out.mkdir(exist_ok=True, parents=True)
script = """import {games} from './games/index.mjs'
const plans={}
for(const id of Object.keys(games).filter(k=>k!=='poles')){
  const m=await import('./ui/learn-'+id+'.js')
  plans[id]=m.lessons.flatMap(c=>c.steps.map(s=>s.answer))
}
console.log(JSON.stringify(plans))"""
answers = json.loads(subprocess.check_output(['node','--input-type=module','-e',script]))
errors, mutations = [], []
with base['local_server']() as url, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    for width,height in [(390,844),(1280,720),(320,568),(844,390),(820,1180)]:
        page = browser.new_page(viewport={'width':width,'height':height}, has_touch=width<=1024, locale='zh-CN')
        page.set_default_timeout(7000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda r:mutations.append(r.url) if r.method!='GET' else None)
        page.goto(url)
        page.wait_for_load_state('networkidle')
        for game,solution in answers.items():
            page.locator(f'.gameCard [data-do="learn:{game}"]').click()
            page.wait_for_selector('[data-lesson="'+game+'"]')
            def fits():
                return page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
            assert fits(), (game,width,'initial')
            page.screenshot(path=out/f'{game}-{width}.png',full_page=True)
            first=solution[0]
            page.locator(f'button[data-pick="{1 if first==0 else 0}"]').first.click()
            assert page.locator('.lr-retry').count()
            for i,answer in enumerate(solution):
                if i==2 and width not in (390,1280):
                    break
                assert page.locator('.lr').get_attribute('data-step')==str(i)
                assert fits(),(game,width,i)
                target=page.locator(f'.lr-scene [data-pick="{answer}"]').first
                if not target.count():
                    target=page.locator(f'.lr-options [data-pick="{answer}"]')
                if width<=1024:target.tap()
                else:target.click()
                page.wait_for_selector('.lr-success')
                assert fits(),(game,width,i,'success')
                if i==0:
                    page.screenshot(path=out/f'{game}-{width}-result.png',full_page=True)
                if i==1 and width in (390,1280):
                    page.reload()
                    page.wait_for_selector('.lr[data-step="1"] .lr-success')
                page.locator('.lr-advance').click()
            if width in (390,1280):
                page.wait_for_selector('.lr-end')
            page.locator('.lr a[href="#home"]').click()
            page.wait_for_selector('.gameCard')
        page.locator('.gameCard [data-do="learn:twilight"]').click()
        page.locator('a[href="#learn/twilight/cards"]').first.click()
        page.locator('.lr-jump').select_option("105")
        page.wait_for_selector('[data-step="105"]')
        assert fits()
        page.get_by_role('button', name='不能，等级没有变化').click()
        page.wait_for_selector('.lr-success')
        assert '跨回合' in page.locator('.lr-feedback').inner_text()
        assert fits()
        page.screenshot(path=out/f'cards-{width}.png',full_page=True)
        page.locator('a[href="#learn/twilight"]').click()
        page.wait_for_selector('[data-course="twilight"]')
        assert page.locator('progress').get_attribute('max')=='43'
        print(width,'OK',flush=True)
        page.close()
    browser.close()
assert not errors, errors
assert not mutations, mutations
print('Steps', {k:len(v) for k,v in answers.items()})
