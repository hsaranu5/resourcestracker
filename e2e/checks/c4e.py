"""C4e: pins that would overlap are one pin, with their number. The grouping at
every zoom, and what a tap picks, sends and focuses, are unit-tested
(client/src/pinGroups.test.js); here the pins have a size and the map a real zoom."""
from harness import check, fixture, pause
from checks.b3 import skip
from checks.b3d import to_map
from checks.c2 import VIEW, drag
from checks.c4a import CLOCK

# Every pin of the map on screen: its name, its middle and the box of its dot.
PINS = """() => { const m = [...document.querySelectorAll('.leaflet-container')].find(e => e.offsetParent);
  const b = m.getBoundingClientRect();
  return [...m.querySelectorAll('.leaflet-marker-icon:not(.origin-dot)')].map(e => { const r = e.querySelector('.marker-dot').getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    return { title: e.title, n: +(e.title.match(/^(\\d+) places/) || [0, 1])[1], zooms: / zoom in$/.test(e.title), own: e.classList.contains('marker-picked'),
      x, y, left: r.left, right: r.right, top: r.top, bottom: r.bottom,
      free: x > b.left && x < b.right && y > b.top && y < b.bottom && e.contains(document.elementFromPoint(x, y)) }; }); }"""
ZOOM_IN = '.leaflet-control-zoom-in'


def zoom_of(page):
    return page.evaluate(VIEW)['zoom']


def apart(page, name):
    """Every pin has a name, and no two lie over each other but a picked one."""
    pins = page.evaluate(PINS)
    assert pins and all(p['title'].strip() for p in pins), (name, len(pins))
    rest = [p for p in pins if not p['own']]
    for i, a in enumerate(rest):
        for b in rest[i + 1:]:
            over = a['left'] < b['right'] and b['left'] < a['right'] and a['top'] < b['bottom'] and b['top'] < a['bottom']
            assert not over, (name, a, b)
    return pins


def densest(page):
    groups = [p for p in page.evaluate(PINS) if p['zooms'] and p['free']]
    return max(groups, key=lambda p: p['n']) if groups else None


@check('C4e at 390x664 no two pins overlap and each has a name, at zoom 12 and at every one up to the closest; on a computer the small map and the expanded one the same', live=False)
def none_overlap(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=CLOCK) as s:
        page = s.open()
        skip(page)
        to_map(page, 1200)
        assert zoom_of(page) == 12
        for zoom in range(12, 19):
            pins = apart(page, zoom)
            print(f'C4e zoom {zoom}: {len(pins)} pins')
            if zoom < 18:
                page.locator(ZOOM_IN).tap()
                pause(page, 1)
                assert zoom_of(page) == zoom + 1
    with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK) as s:
        page = s.open()
        pause(page, 1)
        apart(page, 'minimap')
        page.get_by_role('button', name='Expand map').click()
        page.wait_for_selector('.map-container .leaflet-marker-icon')
        pause(page, 1)
        apart(page, 'expanded')


@check('C4e at 390x664 and 667x375 a tap on a group goes closer, shows no card and sends no pin; tapping the densest each time ends at a place\'s card or a list of them within four taps', live=False)
def taps(h):
    for size in ((390, 664), (667, 375)):
        with h.session(phone=True, fixture=True, viewport=size, running_clock=CLOCK) as s:
            page = s.open()
            skip(page)
            to_map(page, 1200)
            trail = []
            while True:
                group = densest(page)
                if not group:
                    break
                before = zoom_of(page)
                page.touchscreen.tap(group['x'], group['y'])
                pause(page, 1.2)
                trail.append((group['n'], zoom_of(page)))
                assert trail[-1][1] > before, (size, trail)
                assert page.locator('.pin-card').count() == 0, (size, trail)
                apart(page, (size, trail))
                assert len(trail) <= 4, (size, trail)
            s.flush_usage()
            assert s.events('pin') == [] and s.events('open') == [], (size, s.events('pin'))
            print(f'C4e taps at {size[0]}x{size[1]}, (places, zoom after): {trail}')
            last = next(p for p in page.evaluate(PINS) if p['free'])
            page.touchscreen.tap(last['x'], last['y'])
            page.wait_for_selector('.pin-card')


@check('C4e at 1280x800 a place picked in the list has its own pin on the small map, and the pin it was in counts one fewer', live=False)
def picked_alone(h):
    with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK) as s:
        page = s.open()
        pause(page, 1)
        spots = {}
        for r in sorted((r for r in fixture() if r.get('latitude') is not None), key=lambda r: r['id']):
            spots.setdefault((f"{r['latitude']:.4f}", f"{r['longitude']:.4f}"), []).append(r['name'])
        alone = {names[0] for names in spots.values() if len(names) == 1}
        before = page.evaluate(PINS)
        titles = {p['title'] for p in before}
        cards = page.evaluate("[...document.querySelectorAll('.resource-item h3')].map(e => e.textContent)")
        name = next(n for n in cards if n in alone and n not in titles and cards.count(n) == 1)
        page.locator('.resource-item').filter(has=page.get_by_role('heading', name=name, exact=True)).locator('h3').click()
        pause(page, 1.5)
        after = page.evaluate(PINS)
        assert [p['n'] for p in after if p['title'] == name] == [1], name
        assert sum(p['n'] for p in after) == sum(p['n'] for p in before), name
        print(f'C4e picked: {name}, {len(before)} pins, then {len(after)}')


@check('C4e at 1280x800 Enter on a focused group goes closer and leaves the focus on a pin in view; a drag changes no pin', live=False)
def keyboard(h):
    with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK) as s:
        page = s.open()
        page.get_by_role('button', name='Expand map').click()
        page.wait_for_selector('.map-container .leaflet-marker-icon')
        pause(page, 1)
        before = zoom_of(page)
        group = densest(page)
        page.evaluate("(t) => [...document.querySelectorAll('.map-container .leaflet-marker-icon')].find(e => e.title === t).focus()", group['title'])
        page.keyboard.press('Enter')
        pause(page, 1.5)
        assert zoom_of(page) > before
        at = page.evaluate("""() => { const e = document.activeElement, r = e.getBoundingClientRect(), m = document.querySelector('.map-container').getBoundingClientRect();
          return { pin: e.classList.contains('leaflet-marker-icon'), title: e.title, seen: r.left >= m.left && r.right <= m.right && r.top >= m.top && r.bottom <= m.bottom }; }""")
        assert at['pin'] and at['title'] and at['seen'], at
        assert page.locator('.leaflet-popup').count() == 0
        page.evaluate("window.__pins = [...document.querySelectorAll('.leaflet-marker-icon')]")
        drag(page, -120, 60)
        same = page.evaluate("() => { const now = [...document.querySelectorAll('.leaflet-marker-icon')]; return now.length === window.__pins.length && now.every((e, i) => e === window.__pins[i]); }")
        assert same


@check('C4e the number on a pin for several kinds is white on near-black in the light theme and the dark one', live=False)
def number_reads(h):
    for theme in ('light', 'dark'):
        with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=CLOCK) as s:
            s.ctx.add_init_script(f"localStorage.setItem('theme', '{theme}')")
            page = s.open()
            skip(page)
            to_map(page, 1200)
            assert page.evaluate("document.documentElement.dataset.theme") == theme
            seen = page.evaluate("""() => [...document.querySelectorAll('.marker-mixed')].map(e => {
              const c = getComputedStyle(e); return [c.color, c.backgroundColor, e.textContent].join(' / '); })""")
            assert seen and all(x.startswith('rgb(255, 255, 255) / rgb(26, 26, 26) / ') for x in seen), (theme, seen[:3])
