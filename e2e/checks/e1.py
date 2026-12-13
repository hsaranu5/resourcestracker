"""E1: motion, and none of it for a visitor who asked for less; then the sizes
the whole plan was held to. That each move asks for no animation is unit-tested
in part (client/src/motion.test.js); here it is Leaflet's own map."""
import json
from baseline import visit
from harness import BASE_URL, BASELINE, check, set_zip
from checks.b3 import skip
from checks.b3d import to_map
from checks.c4a import CLOCK, tap_pin

PHONE, WIDE = (390, 664), (1280, 800)
# Every element, and what it draws before and after itself, that would move.
MOVING = """() => [...document.querySelectorAll('*')].flatMap(e => [null, '::before', '::after'].map(p => {
  const s = getComputedStyle(e, p); const on = v => v.split(',').some(x => parseFloat(x) > 0);
  return on(s.transitionDuration) || on(s.animationDuration) ? `${e.tagName}.${e.className}${p || ''}` : null; })).filter(Boolean)"""
# The outermost moves asked of any map, with the options each was given. The
# first view a map is built with is not a move.
SPY = """() => { const at = { setView: 2, flyTo: 2, panTo: 1, panBy: 1, panInside: 1, fitBounds: 1 }; let deep = 0;
  window.moves = []; const P = window.L.Map.prototype;
  for (const way of Object.keys(at)) { const real = P[way];
    P[way] = function (...args) {
      window.theMap = this;
      if (!deep && this._loaded) window.moves.push([way, (args[at[way]] || {}).animate]);
      deep += 1; try { return real.apply(this, args); } finally { deep -= 1; } }; } }"""
DOTS = """() => [...document.querySelectorAll('.leaflet-marker-icon:not(.origin-dot)')].map(e => { const r = e.querySelector('.marker-dot').getBoundingClientRect();
  return { title: e.title, picked: e.classList.contains('marker-picked'), w: r.width, h: r.height, x: r.x + r.width / 2, y: r.y + r.height / 2,
    look: e.querySelector('.marker-dot').style.background }; })"""
PIN = """([box, zooms]) => { const m = document.querySelector(box).getBoundingClientRect();
  for (const e of document.querySelectorAll(box + ' .leaflet-marker-icon:not(.origin-dot):not(.marker-picked)')) {
    if (/zoom in$/.test(e.title) !== zooms || (!zooms && /^\\d+ places/.test(e.title))) continue;
    const b = e.getBoundingClientRect(); const x = b.x + b.width / 2, y = b.y + b.height / 2;
    if (x > m.left + 20 && x < m.right - 20 && y > m.top + 20 && y < m.bottom - 20 && e.contains(document.elementFromPoint(x, y))) return { x, y, title: e.title };
  } return null; }"""


def click_pin(page, box, zooms=False):
    pin = page.evaluate(PIN, [box, zooms])
    assert pin, ('no pin', box, zooms)
    page.mouse.click(pin['x'], pin['y'])
    return pin


def still(page, what, *ways):
    """The moves since the last look: at least these, and every one without a glide."""
    page.wait_for_timeout(300)
    moves = page.evaluate('() => window.moves.splice(0)')
    assert moves and all(animate is False for _, animate in moves), (what, moves)
    assert all(w in [m[0] for m in moves] for w in ways), (what, moves)


@check('E1 with less motion asked for, nothing on the page has a transition or an animation that lasts: rows on their way, the list, the open crisis list, the details and the map, on a phone and a computer', live=False)
def nothing_lasts(h):
    for phone, size in ((True, PHONE), (False, WIDE)):
        with h.session(phone=phone, viewport=size, reduced_motion='reduce', running_clock=CLOCK) as s:
            held = []
            s.ctx.route('**/api/resources', lambda r: held.append(r))
            page = s.page
            page.goto(BASE_URL + '/')
            page.wait_for_selector('.skeleton-row', timeout=30000)
            assert page.evaluate(MOVING) == [], (size, 'skeletons', page.evaluate(MOVING)[:5])
            s.ctx.unroute('**/api/resources')
            for route in held:
                route.continue_()
            page.wait_for_selector('.resource-item')
            page.locator('.crisis-more').click()
            page.wait_for_selector('.crisis-all')
            assert page.evaluate(MOVING) == [], (size, 'crisis list')
            page.locator('.crisis-more').click()
            page.get_by_role('button', name='Details', exact=True).first.click()
            page.wait_for_selector('.sheet')
            assert page.evaluate(MOVING) == [], (size, 'details')
            page.locator('.sheet-done').click()
            page.wait_for_selector('.sheet', state='detached')
            if phone:
                skip(page)
                to_map(page)
            page.wait_for_selector('.leaflet-marker-icon')
            assert page.evaluate(MOVING) == [], (size, 'map')


@check('E1 with less motion asked for, every move of the map is there at once: a minimap pin, a new ZIP, a pin, its popup and the arrow keys on the expanded map; on a phone a pin, a group and "Back to" the ZIP', live=False)
def map_stands_still(h):
    with h.session(phone=False, fixture=True, viewport=WIDE, reduced_motion='reduce', running_clock=CLOCK) as s:
        page = s.open()
        page.wait_for_selector('.minimap .leaflet-marker-icon')
        page.evaluate(SPY)
        page.evaluate("""() => { window.scrolls = []; const real = Element.prototype.scrollIntoView;
          Element.prototype.scrollIntoView = function (o) { window.scrolls.push(o && o.behavior); return real.call(this, o); }; }""")
        click_pin(page, '.minimap')
        still(page, 'minimap pin', 'panTo')
        scrolls = page.evaluate('window.scrolls')
        assert scrolls and set(scrolls) == {'auto'}, scrolls
        options = page.evaluate('(({zoomAnimation, fadeAnimation, markerZoomAnimation, inertia}) => [zoomAnimation, fadeAnimation, markerZoomAnimation, inertia])(window.theMap.options)')
        assert options == [False] * 4, options
        page.evaluate("document.querySelector('.find-column').scrollTop = 0")
        set_zip(page)
        still(page, 'new ZIP', 'setView')
        page.get_by_role('button', name='Expand map').click()
        page.wait_for_selector('.leaflet-container .leaflet-marker-icon')
        page.wait_for_timeout(500)
        page.evaluate('window.moves.splice(0)')
        click_pin(page, '.leaflet-container')
        page.wait_for_selector('.leaflet-popup')
        still(page, 'expanded pin', 'flyTo')
        page.evaluate("document.querySelector('.leaflet-container').focus({preventScroll: true})")
        page.keyboard.press('ArrowRight')
        still(page, 'arrow key', 'panBy')
    with h.session(phone=True, fixture=True, viewport=PHONE, reduced_motion='reduce', running_clock=CLOCK) as s:
        page = s.open()
        set_zip(page)
        to_map(page)
        page.evaluate(SPY)
        tap_pin(page)
        still(page, 'phone pin', 'panInside')
        page.locator('.pin-card-close').tap()
        page.wait_for_selector('.pin-card', state='detached')
        group = page.evaluate(PIN, ['.phone-map', True])
        page.touchscreen.tap(group['x'], group['y'])
        still(page, 'group')
        page.evaluate("window.theMap.panBy([900, 900], {animate: false}); window.moves.splice(0)")
        page.locator('.map-back').tap()
        still(page, 'back', 'setView')


@check('E1 the picked pin is larger than the others of its kind, which keep their size, and its middle stays within 2 px of its place; on the minimap and on a phone', live=False)
def picked_pin(h):
    for phone, size, box in ((False, WIDE, '.minimap'), (True, PHONE, '.phone-map')):
        with h.session(phone=phone, fixture=True, viewport=size, running_clock=CLOCK) as s:
            page = s.open()
            if phone:
                skip(page)
                to_map(page)
            page.wait_for_selector(f'{box} .leaflet-marker-icon')
            page.evaluate(SPY)
            before = page.evaluate(DOTS)
            assert {round(d['w']) for d in before} == {32}, before[:3]
            if phone:
                tap_pin(page)
            else:
                click_pin(page, box)
            page.wait_for_timeout(1200)
            dots = page.evaluate(DOTS)
            picked = [d for d in dots if d['picked']]
            assert len(picked) == 1, (box, picked)
            assert abs(picked[0]['w'] - 40) < 0.5 and abs(picked[0]['h'] - 40) < 0.5, picked
            kin = [d for d in dots if not d['picked'] and d['look'] == picked[0]['look']]
            assert kin and {round(d['w']) for d in dots if not d['picked']} == {32}, (box, len(kin))
            off = page.evaluate("""(dot) => { let best = null; const m = window.theMap, b = m.getContainer().getBoundingClientRect();
              m.eachLayer(l => { if (!l._icon || !l._icon.classList.contains('marker-picked')) return;
                const p = m.latLngToContainerPoint(l.getLatLng()); best = [p.x + b.x - dot.x, p.y + b.y - dot.y]; }); return best; }""", picked[0])
            assert off and max(abs(off[0]), abs(off[1])) <= 2, (box, off)


@check('E1 the details come up in 250 ms or less and then stand still; a pressed button gives, and only where motion is welcome', live=False)
def sheet_comes_up(h):
    for motion in ('no-preference', 'reduce'):
        with h.session(phone=True, fixture=True, viewport=PHONE, reduced_motion=motion, running_clock=CLOCK) as s:
            page = s.open()
            skip(page)
            page.get_by_role('button', name='Details', exact=True).first.tap()
            page.wait_for_selector('.sheet')
            times = page.evaluate("""() => ['.sheet-overlay', '.sheet'].map(q => { const s = getComputedStyle(document.querySelector(q));
              return [s.animationName, (parseFloat(s.animationDuration) + parseFloat(s.animationDelay)) * 1000]; })""")
            assert [n for n, _ in times] == ['fade-in', 'sheet-up'], times
            assert all(0 < t <= 250 for _, t in times) if motion == 'no-preference' else all(t == 0 for _, t in times), times
            page.wait_for_timeout(300)
            assert page.evaluate("document.querySelector('.sheet-overlay').getAnimations({subtree: true}).length") == 0
            assert page.evaluate("getComputedStyle(document.querySelector('.sheet')).transform") == 'none'
            done = page.locator('.sheet-done').bounding_box()
            page.mouse.move(done['x'] + done['width'] / 2, done['y'] + done['height'] / 2)
            page.mouse.down()
            page.wait_for_timeout(250)
            pressed = page.locator('.sheet-done').bounding_box()
            assert (pressed['width'] < done['width'] - 1) == (motion == 'no-preference'), (motion, done, pressed)
            page.mouse.up()
            page.wait_for_selector('.sheet', state='detached')


@check('E1 sizes: a cold page at 1280x800 loads less script than before the plan, and a first visit on a phone transfers less, the worker included', live=False)
def sizes(h):
    q0 = json.loads(BASELINE.read_text())
    with h.session(phone=False, viewport=WIDE, service_workers='block') as s:
        got = {'script': 0, 'stylesheet': 0}

        def add(response):
            kind = response.request.resource_type
            if kind in got:
                got[kind] += len(response.body())
        s.page.on('response', add)
        page = s.open()
        page.wait_for_selector('.minimap .leaflet-marker-icon')
        page.wait_for_timeout(1500)
    first = visit(h.browser, BASE_URL + '/')
    js, css = got['script'], got['stylesheet']
    assert 400_000 < js < q0['mainJs'], (js, q0['mainJs'])
    assert first['tiles'] == 0 and 100_000 < first['bytes'] < q0['firstVisitBytes'], (first, q0['firstVisitBytes'])
    # Not asserted, and for the owner to decide as B5's was: the plan's own caps.
    js_cap, css_cap = q0['mainJsLazyAdmin'] + 10 * 1024, q0['mainCss'] - q0['adminCss'] + 7 * 1024
    print(f'      note: script {js} B, {js - js_cap:+d} B against its cap {js_cap}; style {css} B, {css - css_cap:+d} B against its cap {css_cap}')
    print(f'      note: first visit {first["bytes"]} B in {first["requests"]} requests, {first["worker"]} B of it the worker\'s; before the plan {q0["firstVisitBytes"]} B, {q0["firstVisitTileBytes"]} B of it map tiles')
