"""Real local rooms. Use the normal UI for every mutation, inspect each seat via GET."""
import runpy
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

base = runpy.run_path('tests/brass-browser.py')
out = Path('dist/in-game')
out.mkdir(parents=True,exist_ok=True)
errors = []

def practice(page, trigger, index, label):
    before=base['read_room'](page)
    progress="""() => Object.entries(localStorage).filter(([k])=>k.startsWith('guided-v3:'))"""
    old=page.evaluate(progress)
    writes=[]
    def track(req):
        if req.method!='GET':writes.append(req.url)
    page.on('request',track)
    base['click'](page,trigger)
    dialog=page.locator('#quick-drill')
    dialog.locator('.lr[data-ready=yes]').wait_for()
    assert int(dialog.locator('.lr').get_attribute('data-chapter'))==index
    assert dialog.evaluate('d=>d.clientWidth+1>=d.scrollWidth')
    frame=page.frame_locator('#quick-drill iframe')
    for n in range(25):
        if frame.locator('[data-guided=act]').count():
            frame.locator('[data-guided=act]').click()
            dialog.locator(f'.lr[data-ready=yes][data-step="{n+1}"]').wait_for()
            break
        base['click'](page,'#quick-drill [data-lr=next]')
        dialog.locator(f'.lr[data-ready=yes][data-step="{n+1}"]').wait_for()
    else:raise AssertionError('missing table action')
    page.screenshot(path=out/(label+'.png'))
    base['click'](page,'#quick-drill [data-lr=back]')
    dialog.wait_for(state='detached')
    page.remove_listener('request',track)
    assert not writes
    assert old==page.evaluate(progress)
    assert before==base['read_room'](page)
    print(label,'practice OK',flush=True)

def open_ai(page,url,game):
    page.goto(url)
    base['click'](page,f'[data-do="details:{game}"]')
    base['click'](page,f'#dialog [data-do="ai:{game}"]')
    if game in ['twilight','brass']:
        base['click'](page,'#dialog [type=submit]')
    page.wait_for_selector('#table > *')

with base['local_server']() as url, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    for name,w,h,user in [('phone',390,844,'体验手机'),('laptop',1280,720,'体验电脑')]:
        page=base['register'](browser,url,(name,w,h,user),errors)
        page.set_default_timeout(45000)
        click=lambda s:base['click'](page,s)
        try:
            for game in ['reversi','gomoku']:
                open_ai(page,url,game)
                click('[data-guard]')
                click('.cg-legal[data-cell="112"]' if game=='gomoku' else '.cg-legal')
                selection=page.locator('.cg-preview').inner_text()
                assert '预览' in selection
                click('[data-do="rules:'+game+'"]')
                practice(page,'[data-do="drill:'+game+'"]',0,name+'-'+game)
                click('#dialog [data-do=close]')
                assert page.locator('.cg-preview').inner_text()==selection
                click('.cg-status [data-commit]')
                page.locator('.cg-match[data-ply="2"]').wait_for()
                page.screenshot(path=out/(name+'-'+game+'-move.png'))
                room=base['read_room'](page)
                assert len(room['view']['moves'])==2
                page.reload()
                page.locator('.cg-match[data-ply="2"]').wait_for()
                assert base['read_room'](page)==room
            open_ai(page,url,'brass')
            base['acknowledge'](page,base['read_room'](page))
            click('.bb-card[data-card="0"]')
            click('[data-kind=loan]')
            click('[data-bb=guide]')
            practice(page,'[data-do="drill:brass:4"]',4,name+'-brass')
            click('[data-bp=close]')
            assert page.locator('[data-submit]').is_enabled()
            open_ai(page,url,'twilight')
            click('[data-info=guide]')
            practice(page,'[data-do="drill:twilight"]',0,name+'-twilight')
            click('.ts-dismiss')
            click('[data-info=piles]:visible')
            click('.ts-modal summary:has-text("全部卡牌")')
            click('.ts-modal details [data-card="106"]')
            practice(page,'[data-do="drillCard:twilight:106"]',105,name+'-card106')
            click('.ts-dismiss')
            page.goto(url+'/#mine')
            page.locator('.entry.is-next').first.wait_for()
            assert page.locator('.entry.is-next').count()==4
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            page.screenshot(path=out/(name+'-mine.png'))
        except Exception:
            page.screenshot(path=out/(name+'-error.png'))
            print('Page errors',errors)
            raise
        page.context.close()
    browser.close()
assert not errors,errors
