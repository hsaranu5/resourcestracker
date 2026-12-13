"""C1: both tabs stay mounted. What each visit asks for, the category kept and
expired posts are unit-tested (client/src/keepTabs.test.js); here the list's
scroll, the map and the tiles are real, and so is the way back on a failure."""
import json
import re
from harness import check, pause
from checks.b3 import CLOCK
from checks.c5a import COLUMN, LIST

EVENTS = re.compile(r'/api/community/events(\?|$)')
# Where five pins stand on the screen, by name: the same places at the same
# points means the same centre and the same zoom.
PINS = """() => Object.fromEntries([...document.querySelectorAll('.leaflet-marker-icon')]
  .filter(e => e.offsetParent).slice(0, 5).map(e => { const r = e.getBoundingClientRect(); return [e.title, [r.x, r.y]]; }))"""
# Points of the map, on a 40 px grid, that no loaded tile covers.
BLANK = """() => { const m = document.querySelector('.leaflet-container').getBoundingClientRect();
  const tiles = [...document.querySelectorAll('.leaflet-tile-loaded')].map(t => t.getBoundingClientRect());
  let blank = 0;
  for (let x = m.left + 1; x < m.right; x += 40) for (let y = m.top + 1; y < m.bottom; y += 40)
    if (!tiles.some(t => x >= t.left && x <= t.right && y >= t.top && y <= t.bottom)) blank += 1;
  return {blank, tiles: tiles.length, width: m.width}; }"""


def tab(page, name):
    page.locator('.bottom-nav button:visible, .header button:visible').filter(has_text=name).first.click()


def community(page):
    tab(page, 'Community')
    page.wait_for_selector('.segmented')


def find(page):
    tab(page, 'Find')
    page.wait_for_selector('.resource-item')


def scroll_to(page, selector, top):
    """Down in steps, as a finger goes, so the list loads what it passes."""
    for _ in range(40):
        at = page.evaluate("([s, t]) => { const e = document.querySelector(s); e.scrollTop = t; return e.scrollTop; }", [selector, top])
        if at == top:
            return
        pause(page, 0.15)
    raise AssertionError(f'{selector} never reached {top}, stands at {at}')


def same_pins(before, after, what):
    assert before and before.keys() == after.keys(), (what, before, after)
    for name, (x, y) in before.items():
        assert abs(after[name][0] - x) <= 1 and abs(after[name][1] - y) <= 1, (what, name, before[name], after[name])


@check('C1 Find -> Community -> Find keeps the list scroll within 5 px at 390x664 and 1280x800 (opening layout and split), and the computer map its centre and zoom', live=False)
def keeps_place(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, viewport=size, events=[], posts=[]) as s:
            page = s.open()
            asked = []
            page.on('request', lambda r: asked.append(r.url) if '/api/community/' in r.url else None)
            for scroller in ((COLUMN,) if phone else (COLUMN, LIST)):
                if scroller == LIST:
                    page.get_by_role('button', name='Expand map').click()
                    page.wait_for_selector('.main-container .leaflet-marker-icon')
                    pause(page, 0.5)
                scroll_to(page, scroller, 3000)
                if not phone:
                    page.locator('.leaflet-control-zoom-in').click()
                    pause(page, 0.8)
                    before = page.evaluate(PINS)
                pause(page, 0.3)
                stood = page.evaluate("s => document.querySelector(s).scrollTop", scroller)
                assert abs(stood - 3000) <= 5, stood
                for _ in range(2):
                    # On a phone the list's bar stands where the nav was that deep (C4c).
                    if phone:
                        page.locator('.list-bar button', has_text='Search & filters').tap()
                        page.wait_for_selector('.list-bar', state='detached')
                    community(page)
                    pause(page, 0.4)
                    find(page)
                    pause(page, 0.4)
                    now = page.evaluate("s => document.querySelector(s).scrollTop", scroller)
                    assert abs(now - stood) <= 5, f'{size} {scroller}: {stood} -> {now}'
                    assert page.locator('.list-bar').count() == (1 if phone else 0)
                if not phone:
                    same_pins(before, page.evaluate(PINS), scroller)
            visits = 2 if phone else 4
            if phone:
                # Another question in between: the list is at its top.
                page.locator('.list-bar button', has_text='Search & filters').tap()
                page.locator('.chip', has_text='Food').tap()
                pause(page, 0.5)
                community(page)
                pause(page, 0.4)
                find(page)
                pause(page, 0.4)
                assert page.evaluate("s => document.querySelector(s).scrollTop", scroller) == 0
                visits += 1
            assert len(asked) == visits and all(EVENTS.search(u) for u in asked), asked


@check('C1 at 1280x800 the window resized while on Community leaves no blank tile on return, and a page first opened there draws its map', live=False)
def resized_away(h):
    with h.session(phone=False, fixture=True, viewport=(1100, 700), events=[], posts=[]) as s:
        page = s.open()
        page.get_by_role('button', name='Expand map').click()
        page.wait_for_selector('.main-container .leaflet-tile-loaded')
        pause(page, 0.8)
        was = page.evaluate(BLANK)
        assert was['blank'] == 0, was
        community(page)
        page.set_viewport_size({'width': 1600, 'height': 1000})
        pause(page, 0.5)
        find(page)
        pause(page, 1.5)
        now = page.evaluate(BLANK)
        assert now['blank'] == 0 and now['width'] > was['width'] + 300, (was, now)

    # Community opened before the map's own file has arrived: it is built hidden.
    with h.session(phone=False, fixture=True, viewport=(1280, 800), events=[], posts=[]) as s:
        held = []
        s.ctx.route(re.compile(r'/static/js/map\.[0-9a-f]+\.chunk\.js'), lambda route: held.append(route))
        page = s.open()
        community(page)
        for _ in range(50):
            if held:
                break
            pause(page, 0.1)
        for route in held:
            route.continue_()
        page.wait_for_selector('.leaflet-container', state='attached')
        pause(page, 0.5)
        find(page)
        pause(page, 1.5)
        now = page.evaluate(BLANK)
        assert now['blank'] == 0 and now['tiles'] > 0, now


@check('C1 events shown on the first visit stay on the second, under "Couldn\'t refresh · loaded", when the server answers 500 and when it never answers', live=False)
def stays_on_failure(h):
    rows = [{'id': f'e{n}', 'title': title, 'organization': 'Test Org', 'category': 'food', 'status': 'scheduled',
             'startsAt': '2026-12-15T16:00:00+00:00', 'endsAt': None, 'description': '', 'latitude': lat, 'longitude': lng}
            for n, title, lat, lng in ((1, 'Downtown meal', 39.0997, -94.5786), (2, 'Olathe pantry', 38.8814, -94.8191))]
    for hangs, words in ((False, "Couldn't refresh · loaded"), (True, 'Still loading · loaded')):
        with h.session(fixture=True, clock=CLOCK) as s:
            s.ctx.route(EVENTS, lambda r: r.fulfill(
                status=200, content_type='application/json', body=json.dumps({'count': 2, 'events': rows})))
            page = s.open()
            community(page)
            page.wait_for_selector('.event-card')
            find(page)
            s.ctx.unroute(EVENTS)
            s.ctx.route(EVENTS, (lambda r: None) if hangs else (lambda r: r.fulfill(status=500, body='{}')))
            community(page)
            assert page.locator('.event-card:visible').count() == 2
            assert 'Loading' not in page.locator('body').inner_text()
            notice = page.locator('.events-wrap .list-notice')
            notice.wait_for(timeout=7000)
            if hangs:
                pause(page, 1)
            assert notice.inner_text().startswith(words), notice.inner_text()
            assert [t.strip() for t in page.locator('.event-card:visible h3').all_inner_texts()] == ['Downtown meal', 'Olathe pantry']
