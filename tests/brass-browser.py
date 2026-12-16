"""Real Chromium, local Worker and temporary SQLite. Requires Python Playwright.

    python3 tests/brass-browser.py
    python3 tests/brass-browser.py --all

The smoke test creates 2-, 3- and 4-seat waiting rooms, then plays a complete
four-seat game with bots. --all adds complete two- and three-seat games.
No live accounts or databases are used. Only visible UI controls submit moves.
"""
import argparse
import os
import shutil
import socket
import subprocess
import tempfile
from collections import Counter
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SCREENS = ROOT / 'dist/brass-screens'
DEVICES = [
    ('laptop', 1280, 720, '铸铁工坊'),
    ('phone', 390, 844, '特伦特河畔斯托克陶瓷厂'),
    ('tablet', 820, 1180, '沃里克'),
    ('landscape', 844, 390, '兰开夏'),
]
GAME = '.bb-game[data-serial]'
FEED = '#action-feed[open]'


@contextmanager
def local_server():
    """Use an ephemeral directory even for server-side relative paths."""
    with tempfile.TemporaryDirectory(prefix='brass-browser-') as tmp:
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        env = {**os.environ, 'DB_FILE': str(Path(tmp) / 'test.sqlite'), 'NODE_ENV': 'production'}
        process = subprocess.Popen(
            ['node', str(ROOT / 'server/local.mjs'), '--host', '127.0.0.1', '--port', str(port)],
            env=env, cwd=tmp, stdout=subprocess.PIPE, text=True)
        try:
            assert f'localhost:{port}' in process.stdout.readline(), 'Local server failed to start'
            yield f'http://127.0.0.1:{port}'
        finally:
            process.terminate()
            process.wait(timeout=10)


def click(page, selector):
    item = page.locator(selector).first
    if page.viewport_size['width'] <= 1024:
        item.tap()
    else:
        item.click()


def wait(page, selector):
    page.locator(selector).first.wait_for()


def screenshot(page, name):
    page.screenshot(path=SCREENS / f'{name}.png', animations='disabled')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), name


def check_board(page):
    # Slot, merchant and link symbols must be clickable at their visual
    # centers, even on phones. Text and underlying line strokes may overlap.
    page.evaluate('() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
    blocked = page.evaluate("""() => {
      const targets = document.querySelectorAll(
        '.bmb-hit[data-edge] > g,.bmb-hit[data-slot],.bmb-hit[data-merchant]')
      if (targets.length < 70) return ['incomplete board']
      return [...targets].flatMap(el => {
        const r = el.getBoundingClientRect()
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        const expected = el.closest('[data-bmb]')
        return hit?.closest('[data-bmb]') === expected ? [] : [expected.getAttribute('aria-label')]
      })
    }""")
    assert not blocked, (page.viewport_size, blocked)


def register(browser, url, device, errors):
    name, width, height, user = device
    context = browser.new_context(viewport={'width': width, 'height': height},
                                  has_touch=width <= 1024, is_mobile=width <= 1024,
                                  locale='zh-CN')
    context.set_default_timeout(12500)
    page = context.new_page()
    page.on('pageerror', lambda exc: errors.append(f'{name} {exc}'))
    page.goto(url)
    click(page, '[data-do=register]')
    page.fill('[name=name]', user)
    page.fill('[name=password]', 'test-only-brass')
    click(page, '#dialog [type=submit]')
    wait(page, '[data-do=account]')
    return page


def new_game(page, url, capacity, solo=False, intro=False):
    page.goto(url)
    click(page, '[data-do="details:brass"]')
    action = 'ai' if solo else 'create'
    click(page, f'#dialog [data-do="{action}:brass"]')
    page.select_option('#dialog [name=capacity]', str(capacity))
    assert page.input_value('#dialog [name=brassMode]') == 'standard'
    if intro:
        page.select_option('#dialog [name=brassMode]', 'intro')
    click(page, '#dialog [type=submit]')
    wait(page, GAME if solo else '#groupLobby')


def join(page, address):
    page.goto(address)
    click(page, '[data-do^="accept:"]')
    wait(page, '#groupLobby')
    assert not page.locator('[data-do=begin]').count()


def read_room(page):
    # Independent read using the browser account's own session. Never write
    # through this channel, nor bypass the server's seat/visibility checks.
    return page.evaluate("""async () => {
      const r=await fetch('/api/rooms/'+location.hash.split('/')[1])
      if (!r.ok) throw Error('Could not read room: '+r.status)
      return (await r.json()).room
    }""")


def check_private(room):
    view, seat = room['view'], room['seat']
    assert isinstance(view['deck'], int)
    for i, player in enumerate(view['players']):
        assert isinstance(player['hand'], list if seat == i else int), (seat, i)
        assert isinstance(player['discard'], int)


def wait_version(page, room):
    wait(page, f'{GAME}[data-serial="{room["view"]["serial"]}"]')


def receipt_numbers(page):
    return page.locator(f'{FEED} [data-receipt]').evaluate_all(
        'rows => rows.map(row => Number(row.dataset.receipt))')


def accept_feed(page):
    click(page, FEED + ' [data-feed-accept]')
    page.locator(FEED).wait_for(state='hidden')


def check_read_after_reload(page, room):
    page.reload()
    wait_version(page, room)
    wait(page, '[data-bb=replay]')
    assert not page.locator(FEED).count(), 'Already acknowledged actions replayed on reload'
    assert read_room(page) == room, 'Reload changed the visible room'


def acknowledge(page, room, last=0, *, seat=None, capture=None, reload_unread=False):
    # Public receipt numbers are identical across seats. Mixed games can
    # receive several updates before the spectator returns to their tab.
    wait_version(page, room)
    seat = room['seat'] if seat is None else seat
    entries = room['view']['receipts']
    fresh = [entry for entry in entries if entry['number'] > last]
    expected = [entry['number'] for entry in fresh]
    assert expected == sorted(set(expected)), expected
    if any(entry['actor'] != seat for entry in fresh):
        latest = f'{FEED} [data-receipt="{expected[-1]}"]'
        wait(page, latest)
        if reload_unread:
            page.reload()
            wait_version(page, room)
            wait(page, latest)
        assert receipt_numbers(page) == expected, 'Missing, duplicate or out-of-order feedback'
        assert not page.locator('#brass-ledger[open]').count(), 'Settlement overtook unread actions'
        if capture and len(expected) > 1:
            screenshot(page, capture + '-feed')
        accept_feed(page)
    else:
        assert not page.locator(FEED).count(), 'Own action raised a blocking dialog'
        if fresh:
            wait(page, '#action-toast')
    return expected[-1] if fresh else last


def replay(page, room, name, locate=False):
    click(page, '[data-bb=replay]')
    wait(page, FEED + ' [data-receipt]')
    numbers = [entry['number'] for entry in room['view']['receipts']]
    assert receipt_numbers(page) == numbers[::-1], 'History must show all actions newest first'
    screenshot(page, name + '-replay')
    if locate:
        click(page, FEED + ' [data-feed-map]')
        wait(page, '[data-bmb-back]')
        assert not page.locator(FEED).count()
        screenshot(page, name + '-locate')
        click(page, '[data-bmb-back]')
        wait(page, FEED)
        assert receipt_numbers(page) == numbers[::-1]
        assert read_room(page) == room, 'Locating an action must not advance the game'
    accept_feed(page)


def waiting(pages, url, capacity):
    host = pages[0]
    new_game(host, url, capacity)
    assert host.is_disabled('[data-do=begin]')
    join(pages[1], host.url)
    wait(host, '.groupSeat:has-text("特伦特河畔")')
    if capacity == 3:
        click(host, '[data-do="addBot:2"]')
        wait(host, '[data-do=begin]:enabled')
        click(host, '[data-do="removeBot:2"]')
        wait(host, '[data-do=begin]:disabled')
        click(host, '[data-do="addBot:2"]')
    if capacity == 4:
        join(pages[2], host.url)
        join(pages[3], host.url)
        wait(host, '[data-do=begin]:enabled')
        click(pages[2], '[data-do^="leave:"]')
        click(pages[2], '#dialog [type=submit]')
        pages[2].wait_for_url('**/#mine')
        wait(host, '[data-do="addBot:2"]')
        assert host.is_disabled('[data-do=begin]')
        join(pages[2], host.url)
        wait(pages[1], '.groupStatus:has-text("4 / 4")')
        screenshot(pages[1], 'phone-wait')
    humans = pages[:2] if capacity == 3 else pages[:capacity]
    wait(host, '[data-do=begin]:enabled')
    click(host, '[data-do=begin]')
    seen = []
    for i, p in enumerate(humans):
        wait(p, GAME)
        room = read_room(p)
        assert room['seat'] == i and room['capacity'] == capacity
        assert room['bots'] == ([2] if capacity == 3 else [])
        check_private(room)
        seen.append(acknowledge(p, room))
        if capacity == 4:
            screenshot(p, DEVICES[i][0] + '-table')
            check_board(p)
            click(p, '[data-bmb-zoom="1.4"]')
            wait(p, '.bmb-enlarged')
            click(p, '[data-bmb-zoom="0"]')
            p.locator('.bmb-enlarged').wait_for(state='detached')
    room = read_room(host)
    if capacity == 2:
        # A private in-progress choice must not advance the shared version.
        actor = humans[room['view']['turn']]
        observer = humans[1 - room['view']['turn']]
        before = read_room(observer)
        click(actor, '[data-card]:enabled')
        click(actor, '[data-kind=loan]')
        assert actor.locator('[data-submit]').is_enabled()
        assert read_room(observer) == before
        click(actor, '[data-bb=back]')
        assert actor.locator('[data-card][aria-pressed=true]').count() == 1
        click(actor, '[data-card][aria-pressed=true]')
        assert read_room(observer) == before
    # Play through every human's first turn. Each tab must learn of its turn
    # via normal room synchronization; no injected click or UI state.
    for i in range(len(humans)):
        seat = room['view']['turn']
        current = humans[seat]
        seen[seat] = acknowledge(current, room, seen[seat], seat=seat,
                                 capture=DEVICES[seat][0], reload_unread=capacity == 2 and i == 1)
        room = move(current, room, 'pass')
        assert room['view']['receipts'][-1]['number'] > seen[seat]
        seen[seat] = acknowledge(current, room, seen[seat])
    for seat, p in enumerate(humans):
        acknowledge(p, room, seen[seat], seat=seat, capture=DEVICES[seat][0])
        visible = read_room(p)
        assert visible['logs'] == room['logs']
        assert visible['view']['receipts'] == room['view']['receipts']
        if capacity == 4 and seat < 2:
            replay(p, visible, DEVICES[seat][0])
            check_read_after_reload(p, visible)
    print(f'{capacity} seats: lobby, start, first turns and public records OK', flush=True)


def close_panel(page):
    click(page, '#brass-ledger [data-bp=close]')
    page.locator('#brass-ledger').wait_for(state='hidden')


def move(page, previous, kind, capture=None):
    wait(page, '.bb-game[data-active=true]')
    if page.locator(GAME).get_attribute('data-phase') == 'act':
        click(page, f'[data-kind="{kind}"]:enabled')
    if capture:
        screenshot(page, capture)
        # Exercise direct board selection in addition to the list fallback.
        target = {'build': '.bmb-legal[data-slot]', 'network': '.bmb-legal[data-edge] > g'}.get(kind)
        if target and page.locator(target).count():
            click(page, target)
    # Complete any prompted location/industry/source choices, then discard.
    # Each iteration re-resolves the current controls after DOM replacement.
    for _ in range(12):
        if page.locator('[data-submit]:enabled:visible').count():
            break
        if page.locator('[data-option]:enabled:visible').count():
            click(page, '[data-option]:enabled:visible')
        else:
            click(page, '[data-card]:enabled:not([aria-pressed=true]):visible')
    else:
        raise AssertionError(f'No submit after choosing {kind}')
    with page.expect_response(lambda r: r.request.method == 'POST' and r.url.endswith('/play')) as sent:
        click(page, '[data-submit]:enabled')
    response = sent.value
    assert response.ok, (kind, response.status, response.text())
    packet = response.json()
    room = packet['room']
    if 'prefix' in packet:
        assert packet['prefix']['length'] == len(previous['logs'])
        room['logs'] = previous['logs'] + room['logs']
        prior = previous['view']['receipts']
        last = prior[-1]['number'] if prior else 0
        assert packet['prefix']['last'] == last
        delta = room['view']['receipts']
        assert delta and all(entry['number'] > last for entry in delta)
        room['view']['receipts'] = prior + delta
    wait_version(page, room)
    return room


def choose(page, view, used):
    """Favor as-yet untested actions; then sell and repeat economic actions."""
    if view['phase'] == 'liquidate':
        return 'liquidate'
    buttons = page.locator('[data-kind]:enabled:visible')
    kinds = buttons.evaluate_all('els => els.map(el => el.dataset.kind)')
    if view['phase'] == 'sell':
        return 'sell'
    preferred = ['build', 'loan', 'network', 'scout', 'develop', 'sell', 'pass']
    for kind in preferred:
        if not used[kind] and kind in kinds:
            return kind
    if 'sell' in kinds:
        return 'sell'
    if 'loan' in kinds and view['players'][0]['money'] < 10:
        return 'loan'
    for kind in ('build', 'network', 'develop', 'scout', 'loan', 'pass'):
        if kind in kinds:
            return kind
    raise AssertionError(f'No available action for this phase: {kinds}')


def preview_check(page, url, capacity, caption):
    new_game(page, url, capacity, solo=True)
    room = read_room(page)
    acknowledge(page, room)
    click(page, '[data-kind=loan]')
    click(page, '.bb-forecast summary')
    assert page.locator('.bb-delta span').count() == capacity
    assert '余 £47' in page.locator('.bb-forecast summary').inner_text()
    screenshot(page, f'{caption}-preview')
    click(page, '[data-bb=reset]')
    assert read_room(page) == room, 'Local forecast changed the shared room'


def complete(page, url, capacity, intro=False):
    label = 'intro' if intro else str(capacity)
    new_game(page, url, capacity, solo=True, intro=intro)
    assert ('教学' in page.locator('.bb-age').inner_text()) == intro
    room = read_room(page)
    assert room['bots'] == list(range(1, capacity))
    check_private(room)
    seen = acknowledge(page, room)
    if capacity == 2:
        size = page.viewport_size
        for width, height in ((320, 568), (667, 375)):
            page.set_viewport_size({'width': width, 'height': height})
            check_board(page)
            screenshot(page, f'small-{width}')
        page.set_viewport_size(size)
    for section in ('mat', 'market', 'scores', 'logs'):
        click(page, f'[data-panel={section}]:visible')
        wait(page, '#brass-ledger[open]')
        screenshot(page, f'{label}-{section}')
        if section == 'mat' and page.locator('[data-bp=gallery]').count():
            click(page,'[data-bp=gallery]')
            board=page.locator('[data-bp=zoom] img')
            board.wait_for()
            page.wait_for_function("document.querySelector('[data-bp=zoom] img').naturalWidth > 0")
            assert board.evaluate('img=>img.naturalWidth')==1936
            screenshot(page, f'{label}-gallery')
            click(page, '[data-bp=zoom]')
            wait(page, '.bp-magnified')
            click(page, '[data-bp=mat]')
            wait(page,'.bp-track')
        close_panel(page)

    used = Counter()
    counts = Counter()
    captured_batch = False
    while room['status'] == 'playing':
        view = room['view']
        assert view['turn'] == 0 and sum(used.values()) < 100
        if sum(used.values()) == 5:
            check_read_after_reload(page, room)
            replay(page, room, f'{label}-turn', locate=True)
        era = view['era']
        if view['phase'] == 'act':
            counts[era] += 1
        kind = choose(page, view, used)
        capture = f'{label}-{kind}' if not used[kind] else None
        used[kind] += 1
        updated = move(page, room, kind, capture)
        assert updated['version'] == room['version'] + 1, 'Multiple commits from one submit'
        assert updated['view']['serial'] > view['serial']
        check_private(updated)
        assert updated['view']['receipts'][-1]['number'] > seen
        batch = updated['view']['receipts'][-1]['number'] - seen
        capture = f'{label}-opponents' if batch > 1 and not captured_batch else None
        seen = acknowledge(page, updated, seen, capture=capture)
        captured_batch = captured_batch or bool(capture)
        room = updated
        if room['view']['era'] != era or room['status'] == 'finished':
            wait(page, '#brass-ledger[open]')
            assert '现在结算的预估' not in page.locator('#brass-ledger').inner_text()
            if intro:
                assert page.locator('.bp-intro summary').count() == capacity
                assert '教学局只玩运河时代' in page.locator('#brass-ledger').inner_text()
                page.locator('.bp-intro summary').first.click()
                screenshot(page, 'intro-settlement')
            else:
                screenshot(page, f'{label}-{era}-settlement')
            assert len(room['view']['settlements']) == (1 if era == 'canal' else 2)
            click(page, '#brass-ledger [data-bp=accept]')
            page.locator('#brass-ledger').wait_for(state='hidden')
            screenshot(page, f'{label}-{era}-after')
            check_board(page)
            print(f'{capacity} seats {era}: {counts[era]} regular actions', flush=True)
    assert room['status'] == 'finished' and room['result']
    rounds = 12 - capacity
    expected = {'canal': 2 * rounds - 1}
    if not intro:
        expected['rail'] = 2 * rounds
    assert counts == expected, counts
    assert used['network'] and used['build'], used
    click(page, '[data-panel=logs]:visible')
    wait(page, '#brass-ledger[open]')
    entries = page.locator('.bp-record > div > span').all_text_contents()
    assert entries == room['logs'][::-1], 'Visible log lost, duplicated or reordered an entry'
    close_panel(page)
    check_read_after_reload(page, room)
    print(f'{capacity} seats finished via UI: {dict(used)}', flush=True)


def run(browser, url, all_sizes):
    errors = []
    pages = []
    try:
        for device in DEVICES:
            pages.append(register(browser, url, device, errors))
        for capacity in (2, 3, 4):
            waiting(pages, url, capacity)
        for i, page in enumerate(pages):
            preview_check(page, url, [4, 2, 3, 4][i], DEVICES[i][0])
            page.goto(url)
        complete(pages[0], url, 4)
        if all_sizes:
            complete(pages[1], url, 2)
            complete(pages[2], url, 3)
            complete(pages[3], url, 2, intro=True)
        assert not errors, errors
    except Exception:
        for p, device in zip(pages, DEVICES):
            p.screenshot(path=SCREENS / f'{device[0]}-failure.png')
        if errors:
            print('Browser errors:', errors, flush=True)
        raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--all', action='store_true', help='play through each player count')
    args = parser.parse_args()
    SCREENS.mkdir(exist_ok=True, parents=True)
    with local_server() as base, sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=shutil.which('chromium'))
        try:
            run(chromium, base, args.all)
        finally:
            chromium.close()
