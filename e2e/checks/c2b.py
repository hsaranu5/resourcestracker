"""C2b: a dot where the visitor is, the phone's way back to it, and the divider.
The clock runs, as in C2: the map's glides end by it."""
import json
from harness import ROOT, check, pause, set_zip
from checks.b3 import CLOCK
from checks.c1 import BLANK
from checks.c2 import VIEW, drag, km, side

HERE = {'latitude': 39.0912, 'longitude': -94.5601, 'accuracy': 10}
# The dot's name, and how far its middle is from the middle of the map.
DOT = """() => { const m = [...document.querySelectorAll('.leaflet-container')].find(e => e.offsetParent).getBoundingClientRect();
  return [...document.querySelectorAll('.origin-dot')].map(d => { const r = d.getBoundingClientRect();
    return { name: d.getAttribute('aria-label'), role: d.getAttribute('role'), tab: d.tabIndex,
      dx: r.x + r.width / 2 - m.x - m.width / 2, dy: r.y + r.height / 2 - m.y - m.height / 2 }; }); }"""


def zip_centre(code):
    spots = [r for r in json.loads((ROOT / 'design/research/2026-12-11-smoothness/qa/fixtures/resources-2026-12-12.json').read_text())
             if (r.get('zip_code') or '').strip()[:5] == code and r.get('latitude') is not None]
    return sum(r['latitude'] for r in spots) / len(spots), sum(r['longitude'] for r in spots) / len(spots)


def one_dot(page, name, off=2):
    dots = page.evaluate(DOT)
    assert len(dots) == 1, dots
    d = dots[0]
    assert d['name'] == name and d['role'] == 'img' and d['tab'] == -1, d
    assert abs(d['dx']) <= off and abs(d['dy']) <= off, d


@check('C2b at 390x664 with ZIP 64127 "Back to 64127" shows only once the dot is off the screen, is 44 px or more, and a tap goes back to the ZIP; after Skip no drag shows it', live=False)
def way_back(h):
    with h.session(fixture=True, running_clock=CLOCK) as s:
        page = s.open()
        set_zip(page, '64127')
        side(page, 'Map')
        back = page.get_by_role('button', name='Back to 64127')
        one_dot(page, 'ZIP 64127')
        assert back.count() == 0
        for _ in range(2):
            drag(page, -200, 0)
        box = back.bounding_box()
        assert box['width'] >= 44 and box['height'] >= 44, box
        assert box['x'] > 195 and box['x'] + box['width'] <= 390, box
        back.click()
        pause(page, 1)
        assert back.count() == 0
        now = page.evaluate(VIEW)
        assert now['zoom'] == 12 and km(now, *zip_centre('64127')) <= 1, now
        assert page.evaluate("document.activeElement.classList.contains('leaflet-container')")
    with h.session(fixture=True, running_clock=CLOCK) as s:
        page = s.open()
        page.get_by_role('button', name='Skip', exact=True).click()
        side(page, 'Map')
        for _ in range(3):
            drag(page, -200, 0)
        assert page.locator('.origin-dot').count() == 0 and page.locator('.map-back').count() == 0


@check('C2b a device location has one dot named "You are here", on a computer too and without the button there; a tap on a pin under the dot picks the pin', live=False)
def dot(h):
    with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK, geolocation=HERE) as s:
        page = s.open()
        page.get_by_role('button', name='Use my location').click()
        page.wait_for_selector('.origin-dot')
        pause(page, 1)
        one_dot(page, 'You are here')
        drag(page, -200, 0)
        drag(page, -200, 0)
        assert page.locator('.map-back').count() == 0
    place = next(r for r in json.loads((ROOT / 'design/research/2026-12-11-smoothness/qa/fixtures/resources-2026-12-12.json').read_text())
                 if r.get('latitude') is not None and r['name'].startswith('Swope Health West'))
    there = {'latitude': place['latitude'], 'longitude': place['longitude'], 'accuracy': 10}
    with h.session(fixture=True, running_clock=CLOCK, geolocation=there) as s:
        page = s.open()
        page.get_by_role('button', name='Use my location').click()
        page.wait_for_selector('.location-bar-settled')
        side(page, 'Map')
        # As close as it goes, where each address has its own pin (C4e).
        for _ in range(6):
            page.locator('.leaflet-control-zoom-in').click()
            pause(page, 0.6)
        # Each step doubles the part of a pixel the map's middle was off by.
        one_dot(page, 'You are here', off=12)
        at = page.evaluate("() => { const r = document.querySelector('.origin-dot').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }")
        page.mouse.click(*at)
        page.wait_for_selector('.pin-card')
        # Two clinics share this pin, so it lists both (C4d).
        assert sorted(page.locator('.pin-place-name').all_inner_texts()) == ['Swope Health West', 'Vibrant Health - Central Clinic']


@check('C2b at 1280x800 a 200 px drag of the divider leaves no blank tile', live=False)
def divider(h):
    with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK) as s:
        page = s.open()
        page.get_by_role('button', name='Expand map').click()
        page.wait_for_selector('.leaflet-tile-loaded')
        pause(page, 1)
        bar = page.locator('.divider').bounding_box()
        x, y = bar['x'] + bar['width'] / 2, bar['y'] + 300
        for to in (x + 200, x):
            page.mouse.move(page.locator('.divider').bounding_box()['x'] + bar['width'] / 2, y)
            page.mouse.down()
            page.mouse.move(to, y, steps=10)
            pause(page, 0.2)
            page.mouse.up()
            pause(page, 1)
            assert abs(page.locator('.divider').bounding_box()['x'] + bar['width'] / 2 - to) <= 6
            seen = page.evaluate(BLANK)
            assert seen['blank'] == 0 and seen['tiles'] > 0, (to, seen)
