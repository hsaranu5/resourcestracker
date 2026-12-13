"""A4: a load that fails says so; a saved copy says it is one. The rules are
unit-tested (client/src/loading.test.js); this is the same in a browser, with
the real localStorage and a request that really fails."""
import re
from harness import check, nall, ncards, rect

RESOURCES = re.compile(r'/api/resources(\?|$)')


@check('A4 with the list blocked: the saved copy under "Offline · saved", and with none the error with Retry', live=False)
def blocked_list(h):
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        assert nall(page) == 267
        saved = page.evaluate("JSON.parse(localStorage.getItem('saved:resources'))")
        assert len(saved['items']) == 267, len(saved['items'])

        block = lambda route: route.abort()
        s.ctx.route(RESOURCES, block)
        page.reload()
        page.wait_for_selector('.resource-item', timeout=15000)
        assert nall(page) == 267
        # The places say it in the count's slot (B3b), as "Offline · saved".
        notice = page.locator('.found-line').inner_text()
        assert notice.startswith('Offline · saved'), notice
        assert page.locator('.found-line').get_by_role('button', name='Retry').count() == 1
        assert page.evaluate("JSON.parse(localStorage.getItem('saved:resources')).savedAt") == saved['savedAt']

        page.evaluate("localStorage.clear()")
        page.reload()
        page.wait_for_selector('.list-error', timeout=15000)
        text = page.locator('.list-error').inner_text()
        assert "Couldn't load the list of places." in text, text
        assert 'No resources match' not in page.locator('body').inner_text()

        s.ctx.unroute(RESOURCES, block)
        page.locator('.list-error').get_by_role('button', name='Retry').click()
        page.wait_for_selector('.resource-item', timeout=15000)
        assert nall(page) == 267 and page.locator('.found-line').count() == 0


ZIP_CHUNK = re.compile(r'/static/js/kc-zips\.[0-9a-f]+\.chunk\.js')


def submit_zip(page, zip_code):
    if page.locator('#zip-input').count() == 0:
        page.get_by_role('button', name='Enter a ZIP').click()
    page.locator('#zip-input').fill(zip_code)
    page.locator('#zip-input').press('Enter')


@check('A4b a ZIP sent before the list arrives waits under "Checking…", then becomes the origin', live=False)
def zip_waits_for_the_list(h):
    from harness import FIXTURE
    FIXTURE_BODY = FIXTURE.read_text()
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        held = []
        s.ctx.route(RESOURCES, lambda route: held.append(route))
        page = s.open(wait='.location-bar')
        submit_zip(page, '64127')
        page.wait_for_selector('.location-checking')
        assert page.locator('.location-checking').inner_text().strip() == 'Checking 64127…'
        assert 'No resources listed' not in page.locator('body').inner_text()
        assert len(held) == 1, len(held)
        held[0].fulfill(status=200, content_type='application/json', body=FIXTURE_BODY)
        page.wait_for_selector('.location-bar-settled', timeout=10000)
        assert 'Near 64127' in page.locator('.location-bar-settled').inner_text()
        assert 'No resources listed' not in page.locator('body').inner_text()
        waited = page.locator('.resource-item .distance').first.inner_text()
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        submit_zip(page, '64127')
        page.wait_for_selector('.location-bar-settled', timeout=10000)
        assert page.locator('.resource-item .distance').first.inner_text() == waited


@check('A4b the ZIP table is its own file: none on a cold load or for 64127, loaded for 64102; blocked, "Couldn\'t check"', live=False)
def zip_table_on_demand(h):
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        asked = []
        s.page.on('request', lambda r: asked.append(r.url) if ZIP_CHUNK.search(r.url) else None)
        page = s.open()
        submit_zip(page, '64127')
        page.wait_for_selector('.location-bar-settled', timeout=10000)
        assert asked == [], asked
        page.get_by_role('button', name='Change').click()
        submit_zip(page, '64102')
        page.wait_for_selector('.location-bar-settled', timeout=10000)
        assert 'Near 64102' in page.locator('.location-bar-settled').inner_text()
        assert len(asked) == 1, asked
        assert page.locator('.resource-item .distance').first.inner_text().endswith('mi')
        page.get_by_role('button', name='Change').click()
        submit_zip(page, '99999')
        page.wait_for_selector('.location-error')
        assert 'No resources listed in 99999' in page.locator('.location-error').inner_text()
    with h.session(fixture=True, service_workers='block', clock='2026-12-14T16:00:00+00:00') as s:
        block = lambda route: route.abort()
        s.ctx.route(ZIP_CHUNK, block)
        page = s.open()
        submit_zip(page, '64102')
        page.wait_for_selector('.location-error', timeout=10000)
        text = page.locator('.location-error').inner_text()
        assert "Couldn't check 64102." in text and 'No resources listed' not in text, text
        assert page.locator('#zip-input').input_value() == '64102'
        s.ctx.unroute(ZIP_CHUNK, block)
        page.locator('.location-error').get_by_role('button', name='Retry').click()
        page.wait_for_selector('.location-bar-settled', timeout=10000)
        assert 'Near 64102' in page.locator('.location-bar-settled').inner_text()


def zip_chunk_path():
    import json
    from harness import ROOT
    files = json.loads((ROOT / 'client' / 'build' / 'asset-manifest.json').read_text())['files']
    return next(v for k, v in files.items() if k.startswith('kc-zips') and v.endswith('.js'))


def stand_in(path, how):
    """Make the local stand-in answer one path oddly (e2e/serve.js)."""
    import urllib.request, urllib.parse
    from harness import BASE_URL
    urllib.request.urlopen(BASE_URL + '/__e2e/answer?' + urllib.parse.urlencode({'path': path, 'as': how})).read()


def with_worker(s):
    """Open the page and wait until the service worker controls it, with no copy of the table in its cache."""
    page = s.open()
    page.wait_for_function('navigator.serviceWorker && navigator.serviceWorker.controller', timeout=15000)
    page.evaluate("""async (path)=>{for(const k of await caches.keys()){const c=await caches.open(k);await c.delete(path)}}""",
                  zip_chunk_path())
    return page


@check('A4c the table answered once with the page (200 text/html): "Couldn\'t check", and Retry sets it', live=False)
def chunk_answered_with_the_page(h):
    path = zip_chunk_path()
    with h.session(clock='2026-12-14T16:00:00+00:00') as s:
        page = with_worker(s)
        stand_in(path, 'page-once')
        try:
            submit_zip(page, '64102')
            page.wait_for_selector('.location-error', timeout=10000)
            text = page.locator('.location-error').inner_text()
            assert "Couldn't check 64102." in text, text
            kept = page.evaluate("""async (path)=>{for(const k of await caches.keys()){const r=await (await caches.open(k)).match(path);
                if(r) return r.headers.get('content-type')} return null}""", path)
            assert kept is None or 'html' not in kept, 'the worker stored the page as the script: %s' % kept
            page.locator('.location-error').get_by_role('button', name='Retry').click()
            page.wait_for_selector('.location-bar-settled', timeout=10000)
            assert 'Near 64102' in page.locator('.location-bar-settled').inner_text()
        finally:
            stand_in(path, 'file')


@check('A4c the table gone for good (404): Retry says "This page is out of date." with Reload, and nothing reloads', live=False)
def chunk_gone(h):
    path = zip_chunk_path()
    with h.session(clock='2026-12-14T16:00:00+00:00') as s:
        page = with_worker(s)
        stand_in(path, '404')
        try:
            loads = []
            page.on('framenavigated', lambda f: loads.append(f.url))
            submit_zip(page, '64102')
            page.wait_for_selector('.location-error', timeout=10000)
            assert "Couldn't check 64102." in page.locator('.location-error').inner_text()
            page.locator('.location-error').get_by_role('button', name='Retry').click()
            # The row is empty for a moment while Retry asks again.
            page.wait_for_function("document.querySelector('.location-error')?.innerText.includes('out of date')", timeout=10000)
            assert page.locator('.location-error').get_by_role('button', name='Reload').count() == 1
            page.wait_for_timeout(1000)
            assert loads == [], loads
            assert page.locator('#zip-input').input_value() == '64102'
        finally:
            stand_in(path, 'file')


@check('A4c a missing file under /static/ is a 404 and /admin is still the page (the stand-in follows vercel.json)', live=False)
def missing_static_is_404(h):
    import urllib.request, urllib.error
    from harness import BASE_URL
    try:
        urllib.request.urlopen(BASE_URL + '/static/js/none.js')
        raise AssertionError('/static/js/none.js answered 200')
    except urllib.error.HTTPError as e:
        assert e.code == 404, e.code
    with urllib.request.urlopen(BASE_URL + '/admin') as r:
        assert r.status == 200 and 'text/html' in r.headers.get('Content-Type', '')


# ---- A4d: a request that never answers -------------------------------------
# The rules are unit-tested (client/src/slow.test.js). Here the list request
# is held by a route that never answers until the check says so, and the
# page's clock is moved on with page.clock.fast_forward().

HANG_CLOCK = '2026-12-14T16:00:00+00:00'
COMMUNITY = re.compile(r'/api/community/')


def shorter_list():
    """The fixture without its last ten places: an answer that differs from
    the saved copy, so the swap can be seen."""
    import json
    from harness import FIXTURE
    return json.dumps(json.loads(FIXTURE.read_text())[:-10])


def answer(route, body):
    route.fulfill(status=200, content_type='application/json', body=body)


def saved_at(page):
    return page.evaluate("(JSON.parse(localStorage.getItem('saved:resources')) || {}).savedAt || null")


def body_text(page):
    return page.locator('body').inner_text()


def hang(s, pattern=RESOURCES):
    """Hold every request that matches. The ones still held when the page
    closes are aborted then, so no handler is left waiting."""
    held = []
    s.ctx.route(pattern, lambda route: held.append(route))

    def let_go(_):
        for route in held:
            try:
                route.abort()
            except Exception:
                pass   # answered already
    s.page.on('close', let_go)
    return held


@check('A4d a list that hangs, with a saved copy: its cards under "Still loading · saved" at 5 s; an untouched page takes the answer', live=False)
def hang_with_saved_copy(h):
    with h.session(fixture=True, running_clock=HANG_CLOCK) as s:
        page = s.open()
        assert nall(page) == 267
        first = saved_at(page)
        page.clock.fast_forward('02:00:00')
        held = hang(s)
        page.reload()
        page.wait_for_selector('.location-bar')
        seen = []
        for step in (0, 2000, 1900):
            if step:
                page.clock.fast_forward(step)
            seen.append((ncards(page), 'No resources match' in body_text(page)))
        # Nothing before 4 s, and never "No resources match".
        assert seen == [(0, False)] * 3, seen
        page.clock.fast_forward(1100)   # 5 s
        page.wait_for_selector('.resource-item', timeout=5000)
        assert nall(page) == 267
        notice = page.locator('.found-line').inner_text()
        assert notice.startswith('Still loading · saved 2 hours ago'), notice
        assert page.locator('.found-line').get_by_role('button', name='Retry').count() == 1
        assert 'No resources match' not in body_text(page)
        # The copy on screen is not saved again.
        assert saved_at(page) == first, (saved_at(page), first)
        page.clock.fast_forward(1000)   # 6 s
        assert len(held) == 1, len(held)
        answer(held[0], shorter_list())
        page.wait_for_function("document.querySelectorAll('.resource-item').length === 257", timeout=5000)
        assert page.locator('.found-line').count() == 0
        assert saved_at(page) != first


@check('A4d after a scroll the answer moves nothing: no card shifts, the line becomes "Show the updated list", a tap brings it', live=False)
def hang_then_scroll(h):
    with h.session(fixture=True, running_clock=HANG_CLOCK) as s:
        page = s.open()
        first = saved_at(page)
        held = hang(s)
        page.reload()
        page.wait_for_selector('.location-bar')
        page.clock.fast_forward(5000)
        page.wait_for_selector('.resource-item', timeout=5000)
        page.evaluate("document.querySelector('.find-column').scrollTop = 600")
        page.wait_for_function("document.querySelector('.find-column').scrollTop === 600")
        page.wait_for_timeout(200)
        tops = "[...document.querySelectorAll('.resource-item')].slice(0, 12).map(e => [e.querySelector('h3').textContent, e.getBoundingClientRect().top])"
        before = page.evaluate(tops)
        slot_before = rect(page, '.found-count')
        answer(held[0], shorter_list())
        page.get_by_role('button', name='Show the updated list').wait_for(timeout=5000)
        after = page.evaluate(tops)
        assert [n for n, _ in after] == [n for n, _ in before]
        moved = [(n, a, b) for (n, a), (_, b) in zip(before, after) if abs(a - b) > 1]
        assert not moved, moved
        assert page.evaluate("document.querySelector('.find-column').scrollTop") == 600
        assert nall(page) == 267
        # The line became a button in the same slot (B3b), so the slot didn't move.
        slot_after = rect(page, '.found-count')
        assert abs(slot_after['top'] - slot_before['top']) <= 1 and abs(slot_after['height'] - slot_before['height']) <= 1, (slot_before, slot_after)
        # The server has answered, so the copy on the device is the new one.
        assert saved_at(page) != first
        page.get_by_role('button', name='Show the updated list').tap()
        page.wait_for_function("document.querySelectorAll('.resource-item').length === 257", timeout=5000)
        assert page.locator('.found-line').count() == 0


@check('A4d with nothing saved: "This is taking long." and Retry at 9 s; Retry sends a second request whose answer fills the list', live=False)
def hang_with_nothing_saved(h):
    from harness import FIXTURE
    with h.session(running_clock=HANG_CLOCK) as s:
        held = hang(s)
        page = s.open(wait='.location-bar')
        page.clock.fast_forward(7500)
        assert page.locator('.list-notice').count() == 0
        assert 'Loading places' in body_text(page)
        page.clock.fast_forward(1500)   # 9 s
        page.wait_for_selector('.list-notice', timeout=5000)
        assert page.locator('.list-notice').inner_text().startswith('This is taking long.')
        text = body_text(page)
        assert 'Loading places' in text and 'No resources match' not in text
        page.locator('.list-notice').get_by_role('button', name='Retry').tap()
        page.wait_for_function("true")
        for _ in range(20):
            if len(held) == 2:
                break
            page.wait_for_timeout(100)
        assert len(held) == 2, len(held)
        answer(held[1], FIXTURE.read_text())
        page.wait_for_selector('.resource-item', timeout=5000)
        assert nall(page) == 267 and page.locator('.list-notice').count() == 0


@check('A4d an answer at 1 s never shows the line', live=False)
def answer_in_time(h):
    from harness import FIXTURE
    with h.session(fixture=True, running_clock=HANG_CLOCK) as s:
        page = s.open()
        held = hang(s)
        page.reload()
        page.wait_for_selector('.location-bar')
        page.evaluate("""() => { window.__lines = 0; new MutationObserver(() => {
            if (document.querySelector('.list-notice, .list-error, .found-line')) window.__lines += 1;
        }).observe(document.body, { childList: true, subtree: true }); }""")
        page.clock.fast_forward(1000)
        answer(held[0], FIXTURE.read_text())
        page.wait_for_selector('.resource-item', timeout=5000)
        for step in (3500, 5000, 60000):
            page.clock.fast_forward(step)
            assert page.locator('.list-notice, .list-error, .found-line').count() == 0
        assert page.evaluate("window.__lines") == 0


@check('A4d after 61 s the request counts as failed: "Offline · saved" with a saved copy, the error without one', live=False)
def hang_for_a_minute(h):
    with h.session(fixture=True, running_clock=HANG_CLOCK) as s:
        page = s.open()
        hang(s)
        page.reload()
        page.wait_for_selector('.location-bar')
        page.clock.fast_forward(5000)
        page.wait_for_selector('.resource-item', timeout=5000)
        page.clock.fast_forward(56000)
        page.wait_for_function("(document.querySelector('.found-line') || {textContent: ''}).textContent.startsWith('Offline · saved')", timeout=5000)
        assert nall(page) == 267

        page.evaluate("localStorage.clear()")
        page.reload()
        page.wait_for_selector('.location-bar')
        page.clock.fast_forward(61000)
        page.wait_for_selector('.list-error', timeout=5000)
        text = page.locator('.list-error').inner_text()
        assert "Couldn't load the list of places." in text, text
        assert 'This is taking long.' not in body_text(page)


@check('A4d Events and Posts that hang say "This is taking long." with Retry at 9 s', live=False)
def community_hangs(h):
    with h.session(fixture=True, running_clock=HANG_CLOCK) as s:
        held = hang(s, COMMUNITY)
        page = s.open()
        page.locator('.bottom-nav button', has_text='Community').tap()
        page.get_by_text('Loading events').wait_for(timeout=5000)
        page.clock.fast_forward(9000)
        notice = page.locator('.list-notice')
        notice.wait_for(timeout=5000)
        assert notice.inner_text().startswith('This is taking long.'), notice.inner_text()
        assert notice.get_by_role('button', name='Retry').count() == 1
        asked = len(held)
        notice.get_by_role('button', name='Retry').tap()
        for _ in range(20):
            if len(held) > asked:
                break
            page.wait_for_timeout(100)
        assert len(held) == asked + 1, (asked, len(held))

        page.get_by_role('button', name='Posts').tap()
        page.wait_for_selector('.posts-container')
        page.clock.fast_forward(9000)
        notice = page.locator('.posts-container .list-notice')
        notice.wait_for(timeout=5000)
        assert notice.inner_text().startswith('This is taking long.'), notice.inner_text()
        assert notice.get_by_role('button', name='Retry').count() == 1
        assert 'No posts yet' not in body_text(page)


@check('A4d ZIP 64127 sent while the list hangs is applied from the saved copy', live=False)
def zip_while_the_list_hangs(h):
    with h.session(fixture=True, running_clock=HANG_CLOCK) as s:
        page = s.open()
        hang(s)
        page.reload()
        page.wait_for_selector('.location-bar')
        submit_zip(page, '64127')
        page.wait_for_selector('.location-checking')
        assert page.locator('.location-checking').inner_text().strip() == 'Checking 64127…'
        page.clock.fast_forward(5000)
        page.wait_for_selector('.location-bar-settled', timeout=5000)
        assert 'Near 64127' in page.locator('.location-bar-settled').inner_text()
        assert 'Checking' not in body_text(page)
        assert page.locator('.found-line').inner_text().startswith('Still loading · saved')
        assert page.locator('.resource-item .distance').first.inner_text().endswith('mi')
