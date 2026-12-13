"""B6: the map is its own file. A phone asks for it only when Map is tapped, a
computer asks as soon as the page has drawn, into a box the map's size; a map
that can't arrive says so inside its own space and the list goes on working.
The words and the retry rules are unit-tested (client/src/lazyMap.test.js);
this is the same with real requests, real layout and the real worker.

The map's files are the stable-named chunk (map.<hash>.chunk.js, with its
stylesheet) and the Leaflet code webpack shares between it and the admin page
(<n>.<hash>.chunk.js). Blocking the first is enough to stop the map."""
import re
from harness import ROOT, check, fixture, nall, ncards, rect
from checks.b3 import network, visit, CACHED, wait_for
from checks.b3d import half, FIRST_TOP

MAP_JS = re.compile(r'/static/js/map\.[0-9a-f]+\.chunk\.js')
STATIC = re.compile(r'/static/(js|css)/')
PAGE_OWN = re.compile(r'/static/(js|css)/main\.')
BUILD = ROOT / 'client' / 'build' / 'static'
SENTENCE = "The map couldn't load. The list still works."
OFFLINE_LINE = 'Map needs a connection. The list still works.'
SCRIPT_BYTES = """() => performance.getEntriesByType('resource')
  .filter(e => /\\.js$/.test(new URL(e.name).pathname)).reduce((n, e) => n + e.decodedBodySize, 0)"""
BACKGROUND = "s => getComputedStyle(document.querySelector(s)).backgroundColor"
TOGGLE = 'Toggle light/dark mode'


def static_requests(s):
    """Every /static/ file the page asks for (a list that fills as the page runs)."""
    seen = []
    s.page.on('request', lambda r: seen.append(r.url) if STATIC.search(r.url) else None)
    return seen


def block_map(s):
    block = lambda route: route.abort()
    s.ctx.route(MAP_JS, block)
    return block


def inside(inner, outer):
    return (inner['left'] >= outer['left'] - 1 and inner['right'] <= outer['right'] + 1
            and inner['top'] >= outer['top'] - 1 and inner['bottom'] <= outer['bottom'] + 1)


def holder_words(page):
    return ' '.join(page.locator('.map-holder .map-holder-words').inner_text().split())


@check('B6 at 390x664 a cold load asks for no map file and its script bytes are 140 KB or more below the same page at 1280x800; main.js holds no Leaflet', live=False)
def phone_cold_load(h):
    results = {}
    for name, phone, size in (('phone', True, (390, 664)), ('desktop', False, (1280, 800))):
        with h.session(phone=phone, viewport=size, fixture=True, service_workers='block') as s:
            seen = static_requests(s)
            page = s.open()
            if phone:
                page.wait_for_timeout(2500)
                assert page.locator('.leaflet-container, .map-holder').count() == 0
            else:
                page.wait_for_selector('.minimap .leaflet-container', timeout=30000)
            results[name] = (list(seen), page.evaluate(SCRIPT_BYTES))
    phone_files, phone_bytes = results['phone']
    assert all(PAGE_OWN.search(u) for u in phone_files), phone_files
    desktop_files, desktop_bytes = results['desktop']
    assert any(MAP_JS.search(u) for u in desktop_files), desktop_files
    assert desktop_bytes - phone_bytes >= 140_000, (phone_bytes, desktop_bytes)
    print(f'      script bytes before gzip: phone {phone_bytes}, desktop {desktop_bytes}, '
          f'difference {desktop_bytes - phone_bytes}')
    main = next((BUILD / 'js').glob('main.*.js')).read_text(errors='replace')
    for marker in ('_leaflet_id', 'leaflet-container', 'leaflet-marker-icon', 'divIcon'):
        assert marker not in main, f'{marker!r} is in main.js: Leaflet is still in the page\'s own file'


@check('B6 tapping Map asks for the map once and draws it; a second visit to Map asks for nothing new', live=False)
def tap_map_once(h):
    with h.session(phone=True, viewport=(390, 664), fixture=True, service_workers='block') as s:
        page = s.open()
        page.wait_for_timeout(1000)
        seen = static_requests(s)
        half(page, 'Map').tap()
        page.wait_for_selector('.phone-map .leaflet-container', timeout=30000)
        asked = list(seen)
        assert len([u for u in asked if MAP_JS.search(u)]) == 1, asked
        assert not any(PAGE_OWN.search(u) for u in asked), asked
        assert page.locator('.map-holder').count() == 0
        assert page.locator('.phone-map .leaflet-marker-icon').count() > 0
        half(page, 'List').tap()
        page.wait_for_selector('.phone-map', state='detached')
        half(page, 'Map').tap()
        page.wait_for_selector('.phone-map .leaflet-container', timeout=30000)
        page.wait_for_timeout(500)
        assert seen == asked, (asked, seen)


@check('B6 on a phone the Map side says "Loading map…" while the file comes, in the map\'s space and colour; the file landing moves nothing', live=False)
def phone_loading_words(h):
    with h.session(phone=True, viewport=(390, 664), fixture=True, service_workers='block') as s:
        page = s.open()
        held = []
        s.ctx.route(MAP_JS, lambda route: held.append(route))
        half(page, 'Map').tap()
        page.wait_for_selector('.phone-map .map-holder', timeout=30000)
        status = page.locator('.map-holder [role=status]')
        assert status.inner_text() == 'Loading map…'
        assert status.is_visible()
        waiting = rect(page, '.map-holder')
        outer = rect(page, '.phone-map')
        assert abs(waiting['width'] - outer['width']) <= 1 and abs(waiting['height'] - outer['height']) <= 1, (waiting, outer)
        assert waiting['height'] > 300, waiting
        light = page.evaluate(BACKGROUND, '.map-holder')
        page.wait_for_timeout(500)
        for route in held:
            route.continue_()
        page.wait_for_selector('.phone-map .leaflet-container', timeout=30000)
        landed = rect(page, '.phone-map .leaflet-container')
        for key in ('left', 'top', 'width', 'height'):
            assert abs(landed[key] - waiting[key]) <= 1, (key, waiting, landed)
        assert page.evaluate(BACKGROUND, '.phone-map .leaflet-container') == light, light
        assert page.locator('.map-holder').count() == 0


@check('B6 at 1280x800 with the file delayed 3 s the list shows first and the first card does not move (±1 px) when the map lands; the box is the map\'s size and colour in both themes', live=False)
def desktop_placeholder(h):
    with h.session(phone=False, viewport=(1280, 800), fixture=True, service_workers='block') as s:
        held = []
        s.ctx.route(MAP_JS, lambda route: held.append(route))
        page = s.open()
        assert page.locator('.minimap .map-holder').count() == 1
        assert page.locator('.minimap .leaflet-container').count() == 0
        # Asked for as soon as the page drew: the file is waiting at the route.
        page.wait_for_timeout(300)
        assert len(held) == 1, len(held)
        # Said to a screen reader, not drawn (the minimap is small and the list is the page).
        status = page.locator('.minimap .map-holder [role=status]')
        assert status.text_content() == 'Loading map…' and status.bounding_box()['width'] <= 1
        top = page.evaluate(FIRST_TOP)
        box = rect(page, '.minimap')
        waiting = rect(page, '.minimap .map-holder')
        assert abs(waiting['width'] - (box['width'] - 2)) <= 1 and waiting['height'] > 100, (waiting, box)
        light = page.evaluate(BACKGROUND, '.map-holder')
        page.get_by_role('button', name=TOGGLE).click()
        page.wait_for_timeout(200)
        dark = page.evaluate(BACKGROUND, '.map-holder')
        assert light != dark, (light, dark)
        page.wait_for_timeout(3000)
        assert page.evaluate(FIRST_TOP) == top
        for route in held:
            route.continue_()
        page.wait_for_selector('.minimap .leaflet-container', timeout=30000)
        page.wait_for_timeout(300)
        assert abs(page.evaluate(FIRST_TOP) - top) <= 1, (top, page.evaluate(FIRST_TOP))
        landed = rect(page, '.minimap .leaflet-container')
        for key in ('left', 'top', 'width', 'height'):
            assert abs(landed[key] - waiting[key]) <= 1, (key, waiting, landed)
        assert abs(rect(page, '.minimap')['height'] - box['height']) <= 1
        assert page.evaluate(BACKGROUND, '.minimap .leaflet-container') == dark, dark
        assert s.console_errors == [], s.console_errors


@check('B6 with the file blocked at 1280x800 the sentence and Retry show inside the minimap, the list works, and Retry after unblocking shows the map', live=False)
def desktop_blocked(h):
    with h.session(phone=False, viewport=(1280, 800), fixture=True, service_workers='block') as s:
        block = block_map(s)
        page = s.open()
        page.wait_for_selector('.minimap .map-holder-words', timeout=30000)
        assert holder_words(page) == SENTENCE + ' Retry'
        box = rect(page, '.minimap')
        assert inside(rect(page, '.map-holder-words'), box), (rect(page, '.map-holder-words'), box)
        retry = page.get_by_role('button', name='Retry')
        assert retry.bounding_box()['height'] >= 44
        assert inside(rect(page, '.map-holder-button'), box)
        assert page.locator('.map-offline').count() == 0
        # The list is all there: cards, and a filter that works.
        assert nall(page) == 267, ncards(page)
        page.get_by_role('button', name='Shelter', exact=True).first.click()
        page.wait_for_timeout(500)
        assert nall(page) == len([r for r in fixture() if r['type'] == 'shelter']), ncards(page)
        page.get_by_role('button', name='Shelter', exact=True).first.click()
        s.ctx.unroute(MAP_JS, block)
        retry.click()
        page.wait_for_selector('.minimap .leaflet-container', timeout=30000)
        assert page.locator('.map-holder').count() == 0
        assert page.locator('.minimap .leaflet-marker-icon').count() > 0


@check('B6 on a phone a blocked file says so on the Map side, light and dark, with the view switch still there; a Retry that fails while online says "This page is out of date." with Reload, and Reload brings the map', live=False)
def phone_blocked(h):
    with h.session(phone=True, viewport=(390, 664), fixture=True, service_workers='block') as s:
        block = block_map(s)
        page = s.open()
        half(page, 'Map').tap()
        page.wait_for_selector('.phone-map .map-holder-words', timeout=30000)
        assert holder_words(page) == SENTENCE + ' Retry'
        area = rect(page, '.phone-map')
        assert inside(rect(page, '.map-holder-words'), area) and inside(rect(page, '.map-holder-button'), area)
        assert page.get_by_role('button', name='Retry').bounding_box()['height'] >= 44
        gap, button = rect(page, '.map-gap'), rect(page, '.map-holder-button')
        assert gap is None or gap['top'] >= button['bottom'] or gap['bottom'] <= button['top'], (gap, button)
        assert half(page, 'List').is_visible() and half(page, 'Map').is_visible()
        # Dark: the words keep their contrast on the dark box.
        page.get_by_role('button', name=TOGGLE).click()
        page.wait_for_timeout(200)
        assert page.evaluate(BACKGROUND, '.map-holder') == 'rgb(17, 21, 26)'
        assert page.evaluate("getComputedStyle(document.querySelector('.map-holder-words')).color") == 'rgb(232, 234, 237)'
        # Still blocked, and online: asking again can't work, so the page says it is old.
        page.get_by_role('button', name='Retry').click()
        page.get_by_role('button', name='Reload').wait_for(timeout=30000)
        assert holder_words(page) == 'This page is out of date. Reload'
        assert page.get_by_role('button', name='Reload').bounding_box()['height'] >= 44
        s.ctx.unroute(MAP_JS, block)
        page.get_by_role('button', name='Reload').click()
        page.wait_for_selector('.resource-item', timeout=30000)
        half(page, 'Map').tap()
        page.wait_for_selector('.phone-map .leaflet-container', timeout=30000)


@check('B6 offline, tapping Map on a phone shows B3b\'s line and none of the map\'s own words; back online the sentence and Retry show and Retry draws the map', live=False)
def phone_offline(h):
    with h.session(phone=True, viewport=(390, 664), fixture=True, service_workers='block') as s:
        page = s.open()
        page.wait_for_timeout(500)
        network(s, False)
        page.wait_for_function('navigator.onLine === false')
        half(page, 'Map').tap()
        page.wait_for_selector('.phone-map .map-holder', timeout=30000)
        page.wait_for_selector('.map-offline', timeout=10000)
        page.wait_for_timeout(1500)
        assert page.locator('.map-offline').inner_text() == OFFLINE_LINE
        assert page.locator('.map-holder-words').count() == 0
        assert page.locator('.map-holder [role=status]').count() == 0
        network(s, True)
        page.wait_for_selector('.map-holder-words', timeout=10000)
        assert holder_words(page) == SENTENCE + ' Retry'
        assert page.locator('.map-offline').count() == 0
        page.get_by_role('button', name='Retry').click()
        page.wait_for_selector('.phone-map .leaflet-container', timeout=30000)


@check('B6 B3e\'s worker keeps the map files: after opening the Map side, two online reloads with the build unchanged leave them in the cache and ask for neither the ZIP table nor asset-manifest.json', live=False)
def worker_keeps_map(h):
    with h.session(phone=True, viewport=(390, 664), fixture=True) as s:
        page = visit(s)
        half(page, 'Map').tap()
        page.wait_for_selector('.phone-map .leaflet-container', timeout=30000)
        mine = lambda names: [n for n in names if re.search(r'/static/(js|css)/(map\.|\d+\.)', n)]
        wait_for(page, lambda: any(MAP_JS.search(n) for n in page.evaluate(CACHED)), 'the map file in the cache')
        kept = mine(page.evaluate(CACHED))
        assert any(MAP_JS.search(n) for n in kept) and any(n.endswith('.css') for n in kept), kept
        asked = []
        s.ctx.on('request', lambda r: asked.append(r.url) if re.search(r'asset-manifest\.json|/kc-zips\.', r.url) else None)
        for _ in range(2):
            page.reload()
            page.wait_for_selector('.resource-item', timeout=30000)
            page.wait_for_function('navigator.serviceWorker.controller')
            page.wait_for_timeout(1500)
            half(page, 'Map').tap()
            page.wait_for_selector('.phone-map .leaflet-container', timeout=30000)
            page.wait_for_timeout(500)
            assert mine(page.evaluate(CACHED)) == kept, (kept, mine(page.evaluate(CACHED)))
        assert asked == [], asked
