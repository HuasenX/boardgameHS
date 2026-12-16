"""Exercise the group lobby against the Worker with two isolated browser accounts."""
import json, base64, subprocess
from pathlib import Path
from shutil import which
from playwright.sync_api import sync_playwright

out=Path('dist/group-screens')
out.mkdir(exist_ok=True,parents=True)
worker=subprocess.Popen(['node','tests/foundry/worker-fixture.mjs'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
def route(r):
    q=r.request
    assert q.url.startswith('https://board.test/')
    worker.stdin.write(json.dumps(dict(url=q.url,method=q.method,headers=q.all_headers(),body=q.post_data))+'\n')
    worker.stdin.flush()
    response=json.loads(worker.stdout.readline())
    r.fulfill(status=response['status'],headers=response['headers'],body=base64.b64decode(response['data']))
errors=[]
def user(browser,name,w,h):
    c=browser.new_context(viewport=dict(width=w,height=h),is_mobile=w<800,has_touch=w<800)
    c.route('**/*',route)
    c.set_default_timeout(7500)
    p=c.new_page()
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.goto('https://board.test/')
    p.locator('[data-do=register]').click()
    p.fill('[name=name]',name)
    p.fill('[name=password]','example-test-pass')
    p.click('dialog [type=submit]')
    p.locator('[data-do=account]').wait_for()
    return p
def snap(p,tag):
    p.screenshot(path=out/(tag+'.png'),full_page=True)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),tag
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        a=user(browser,'蓝港',1280,720)
        b=user(browser,'白帆',390,844)
        a.click('[data-do="details:foundry"]')
        a.click('dialog [data-do="create:foundry"]')
        a.select_option('[name=capacity]','4')
        a.click('dialog [type=submit]')
        a.locator('#groupLobby').wait_for()
        assert a.is_disabled('[data-do=begin]')
        a.click('[data-do="addBot:3"]')
        a.locator('[data-do="removeBot:3"]').wait_for()
        b.goto(a.url)
        b.locator('[data-do^="accept:"]').click()
        b.locator('#groupLobby').wait_for()
        assert not b.locator('[data-do=begin]').count()
        snap(b,'phone-wait')
        a.locator('.groupSeat:has-text("白帆")').wait_for()
        a.click('[data-do="addBot:2"]')
        a.locator('[data-do=begin]:enabled').wait_for()
        snap(a,'laptop-wait')
        a.click('[data-do=begin]')
        a.click('[data-foundry-action=both]:enabled')
        b.locator('[data-foundry-action=both]:enabled').wait_for()
        b.reload()
        b.locator('[data-foundry-action=both]:enabled').wait_for()
        snap(b,'phone-game')
        b.click('[data-foundry-action=both]')
        b.locator('.tf-header:has-text("第 2 / 6 轮")').wait_for()
        b.click('[data-foundry-action=fleet]:enabled')
        a.locator('[data-foundry-action=fleet]:enabled').wait_for()
        snap(a,'laptop-game')
        assert not errors,errors
        browser.close()
        print('Group lobby, two accounts, mixed AI, refresh and turn rotation OK')
finally:
    worker.stdin.close()
    worker.wait(timeout=10)
