"""C2: the map keeps its view, and the list its place when the map is expanded
or put back. When the page asks the map to move, and that a pan renders
nothing, are unit-tested (client/src/mapKeeps.test.js); here the map is real.
The clock runs: Leaflet times its glides and its tiles' fading by it, so under
a fixed time neither ever ends."""
import json
import math
from harness import ROOT, check, pause, set_zip
from checks.b3 import CLOCK
from checks.c1 import PINS, community, find, same_pins, scroll_to
from checks.c5a import COLUMN, LIST

OLATHE = {'latitude': 38.8814, 'longitude': -94.8191, 'accuracy': 10}
ZIP_TABLE_NOTE = "a ZIP's centre is the mean of the places listed in it (App's buildZipCentroids)"

# The zoom and the centre, read from where the loaded tiles stand: a tile's
# address is z/x/y, and its corner's place on screen gives the rest.
VIEW = r"""() => { const m = [...document.querySelectorAll('.leaflet-container')].find(e => e.offsetParent);
  const b = m.getBoundingClientRect();
  for (const t of m.querySelectorAll('.leaflet-tile-loaded')) {
    const a = t.src.match(/\/(\d+)\/(\d+)\/(\d+)(@2x)?\.png/); if (!a) continue;
    const r = t.getBoundingClientRect(); const n = 2 ** Number(a[1]);
    const x = (Number(a[2]) + (b.left + b.width / 2 - r.left) / r.width) / n;
    const y = (Number(a[3]) + (b.top + b.height / 2 - r.top) / r.height) / n;
    return { zoom: Number(a[1]), lng: x * 360 - 180, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI }; }
  return null; }"""
# The first card fully in view under whatever stays at the scroller's top, and
# how far under it stands.
FIRST = """s => { const box = document.querySelector(s); const head = box.querySelector('.find-head');
  const top = head ? head.getBoundingClientRect().bottom : box.getBoundingClientRect().top;
  for (const c of box.querySelectorAll('.resource-item')) { const r = c.getBoundingClientRect();
    if (r.top >= top - 1) return { name: c.querySelector('h3').textContent, off: r.top - top, scroll: box.scrollTop }; }
  return null; }"""


def km(view, lat, lng):
    return math.hypot((view['lat'] - lat) * 111.2, (view['lng'] - lng) * 111.2 * math.cos(math.radians(lat)))


def px(a, b, zoom):
    """How far apart two centres are on screen at this zoom."""
    per_degree = 256 * 2 ** zoom / 360
    return max(abs(a['lng'] - b['lng']) * per_degree,
               abs(a['lat'] - b['lat']) * per_degree / math.cos(math.radians(a['lat'])))


def drag(page, dx, dy):
    """Drag the map that is on screen, from a spot with no pin under it."""
    x, y = page.evaluate("""() => { const m = [...document.querySelectorAll('.leaflet-container')].find(e => e.offsetParent);
      const b = m.getBoundingClientRect();
      for (let y = b.top + b.height * 0.3; y < b.bottom - 60; y += 12) for (let x = b.left + b.width * 0.3; x < b.right - 60; x += 12)
        if (!document.elementFromPoint(x, y).closest('.leaflet-marker-icon, .leaflet-control, .leaflet-popup, button')) return [x, y];
      return null; }""")
    page.mouse.move(x, y)
    page.mouse.down()
    for n in range(1, 9):
        page.mouse.move(x + dx * n / 8, y + dy * n / 8)
        pause(page, 0.03)
    pause(page, 0.3)   # a held finger: no glide after the drag
    page.mouse.up()
    pause(page, 0.6)


def side(page, name):
    page.get_by_role('button', name=name, exact=True).click()
    if name == 'Map':
        page.wait_for_selector('.phone-map .leaflet-tile-loaded')
    else:
        page.wait_for_selector('.phone-map', state='detached')
    pause(page, 0.5)


@check('C2 at 390x664 Map -> drag -> List -> Map keeps the centre within 1 px and the zoom; a ZIP typed on the list opens the Map on it at zoom 12', live=False)
def phone_view(h):
    with h.session(fixture=True, running_clock=CLOCK) as s:
        page = s.open()
        side(page, 'Map')
        opened = page.evaluate(VIEW)
        page.locator('.leaflet-control-zoom-in').click()
        pause(page, 0.8)
        drag(page, -90, 60)
        left = page.evaluate(VIEW)
        assert left['zoom'] == 13 and px(opened, left, 13) > 50, (opened, left)
        side(page, 'List')
        side(page, 'Map')
        back = page.evaluate(VIEW)
        assert back['zoom'] == 13 and px(left, back, 13) <= 1, (left, back)
        side(page, 'List')
        set_zip(page, '64127')
        side(page, 'Map')
        there = page.evaluate(VIEW)
        spots = [r for r in json.loads((ROOT / 'design/research/2026-12-11-smoothness/qa/fixtures/resources-2026-12-12.json').read_text())
                 if (r.get('zip_code') or '').strip()[:5] == '64127' and r.get('latitude') is not None]
        lat = sum(r['latitude'] for r in spots) / len(spots)
        lng = sum(r['longitude'] for r in spots) / len(spots)
        assert there['zoom'] == 12 and km(there, lat, lng) <= 1, (ZIP_TABLE_NOTE, there, lat, lng)


@check('C2 at 1280x800 zoom 13 and the dragged centre survive Expand map, Back to list and a tab switch', live=False)
def computer_view(h):
    with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK, events=[], posts=[]) as s:
        page = s.open()
        page.wait_for_selector('.minimap .leaflet-tile-loaded')
        page.locator('.leaflet-control-zoom-in').click()
        pause(page, 0.8)
        drag(page, -80, 40)
        stood = page.evaluate(VIEW)
        assert stood['zoom'] == 13, stood
        for name in ('Expand map', 'Back to list'):
            page.get_by_role('button', name=name).click()
            pause(page, 1.2)
            now = page.evaluate(VIEW)
            assert now['zoom'] == 13 and px(stood, now, 13) <= 1, (name, stood, now)
        pins = page.evaluate(PINS)
        community(page)
        find(page)
        pause(page, 0.4)
        same_pins(pins, page.evaluate(PINS), 'tab switch')


@check('C2 at 1280x800 the first card fully in view stays first (within 8 px) through Expand map and Back to list, and the top stays the top; focus goes to the new button', live=False)
def list_place(h):
    with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK) as s:
        page = s.open()

        def press(name, becomes):
            page.get_by_role('button', name=name).click()
            pause(page, 0.6)
            assert becomes in page.evaluate('document.activeElement.textContent'), (name, page.evaluate('document.activeElement.outerHTML')[:200])

        press('Expand map', 'Back to list')
        assert page.evaluate(FIRST, LIST)['scroll'] == 0
        press('Back to list', 'Expand map')
        assert page.evaluate(FIRST, COLUMN)['scroll'] == 0

        scroll_to(page, COLUMN, 3000)
        pause(page, 0.4)
        before = page.evaluate(FIRST, COLUMN)
        press('Expand map', 'Back to list')
        after = page.evaluate(FIRST, LIST)
        assert after['name'] == before['name'] and abs(after['off']) <= 8, (before, after)
        # On from there, past the first 40 cards.
        scroll_to(page, LIST, after['scroll'] + 9000)
        pause(page, 0.4)
        before = page.evaluate(FIRST, LIST)
        press('Back to list', 'Expand map')
        after = page.evaluate(FIRST, COLUMN)
        assert after['name'] == before['name'] and abs(after['off']) <= 8, (before, after)


@check('C2 with a downtown Food card picked, a device fix in Olathe leaves the map within 1 km of it and no unlisted card outlined; with a ZIP, a drag survives a wider radius and All', live=False)
def picked_card(h):
    for expanded in (False, True):
        with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK, geolocation=OLATHE) as s:
            page = s.open()
            if expanded:
                page.get_by_role('button', name='Expand map').click()
            page.wait_for_selector('.leaflet-marker-icon')
            page.locator('.chip', has_text='Food').click()
            pause(page, 0.3)
            page.locator('.resource-item', has=page.locator('.address')).first.click()
            pause(page, 1.2)
            page.get_by_role('button', name='Use my location').click()
            page.wait_for_selector('.location-bar-settled, .found-line button')
            late = page.get_by_role('button', name='Show nearest first')
            if late.count():
                late.click()
            pause(page, 1.5)
            now = page.evaluate(VIEW)
            assert km(now, OLATHE['latitude'], OLATHE['longitude']) <= 1, (expanded, now)

        with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK) as s:
            page = s.open()
            set_zip(page, '64127')
            if expanded:
                page.get_by_role('button', name='Expand map').click()
            page.wait_for_selector('.leaflet-marker-icon')
            page.locator('.chip', has_text='Food').click()
            pause(page, 0.3)
            page.locator('.resource-item', has=page.locator('.address')).first.click()
            pause(page, 1.5)
            for _ in range(2 if expanded else 1):
                drag(page, -200, 0)   # far enough to leave an open popup behind
            stood = page.evaluate(VIEW)
            for change in (lambda: page.locator('.radius-select').select_option('25'),
                           lambda: page.locator('.chip', has_text='All').first.click()):
                change()
                pause(page, 1.2)
                now = page.evaluate(VIEW)
                assert now['zoom'] == stood['zoom'] and px(stood, now, stood['zoom']) <= 1, (expanded, stood, now)
            assert page.locator('.resource-item.selected').count() == 1
