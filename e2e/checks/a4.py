"""A4: a load that fails says so; a saved copy says it is one. The rules are
unit-tested (client/src/loading.test.js); this is the same in a browser, with
the real localStorage and a request that really fails."""
import re
from harness import check, ncards

RESOURCES = re.compile(r'/api/resources(\?|$)')


@check('A4 with the list blocked: the saved copy under "Couldn\'t refresh", and with none the error with Retry', live=False)
def blocked_list(h):
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        assert ncards(page) == 267
        saved = page.evaluate("JSON.parse(localStorage.getItem('saved:resources'))")
        assert len(saved['items']) == 267, len(saved['items'])

        block = lambda route: route.abort()
        s.ctx.route(RESOURCES, block)
        page.reload()
        page.wait_for_selector('.resource-item', timeout=15000)
        assert ncards(page) == 267
        notice = page.locator('.list-notice').inner_text()
        assert notice.startswith("Couldn't refresh · saved"), notice
        assert page.locator('.list-notice').get_by_role('button', name='Retry').count() == 1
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
        assert ncards(page) == 267 and page.locator('.list-notice').count() == 0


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
        assert 'Distances from 64127' in page.locator('.location-bar-settled').inner_text()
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
        assert 'Distances from 64102' in page.locator('.location-bar-settled').inner_text()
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
        assert 'Distances from 64102' in page.locator('.location-bar-settled').inner_text()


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
            assert 'Distances from 64102' in page.locator('.location-bar-settled').inner_text()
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
            page.wait_for_function("document.querySelector('.location-error').innerText.includes('out of date')", timeout=10000)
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
