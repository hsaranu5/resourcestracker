"""C4d: a pin for several services at one address lists them as rows. What a
tap sends and where the focus goes are unit-tested too
(client/src/pinCard.test.js); these check the box the rows stand in: its
height, its scroll and that the pin stays clear of it. 717 E 31st Street has
four services, three of them named TLFRC."""
from harness import check, fixture
from checks.b3 import skip
from checks.b3d import to_map
from checks.c4a import CLOCK, both_clear

SHARED = """() => { const e = [...document.querySelectorAll('.leaflet-marker-icon')].find(e => /places at 717 E 31st/.test(e.title));
  const b = e.getBoundingClientRect(); return {x: b.x + b.width / 2, y: b.y + b.height / 2, title: e.title}; }"""
BOX = """() => { const r = (e) => { const b = e.getBoundingClientRect(); return {top: b.top, bottom: b.bottom, height: b.height}; };
  const list = document.querySelector('.pin-places-list');
  return {card: r(document.querySelector('.pin-places')), head: r(document.querySelector('.pin-places h2')), list: r(list),
    scrolls: list.scrollHeight - list.clientHeight, rows: [...list.querySelectorAll('.pin-place')].map(r), screen: innerHeight}; }"""


def names(page):
    return page.locator('.pin-place-name').all_inner_texts()


@check('C4d at 390x664 a pin for an address with three services lists three rows and sends no pin; the second row shows its card and sends pin with its id, and Details the same one', live=False)
def three_rows(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=CLOCK) as s:
        page = s.open()
        skip(page)
        page.locator('.search-input').fill('TLFRC')
        page.wait_for_timeout(500)
        to_map(page, 1200)
        pin = page.evaluate(SHARED)
        assert pin['title'].startswith('3 places'), pin
        page.touchscreen.tap(pin['x'], pin['y'])
        page.wait_for_selector('.pin-places')
        page.wait_for_timeout(700)
        rows = names(page)
        assert len(rows) == 3 and all('TLFRC' in n for n in rows), rows
        assert page.locator('.pin-place .badge').count() == 3
        both_clear(page, 'three rows')
        s.flush_usage()
        assert s.events('pin') == [] and s.events('open') == [], (s.events('pin'), s.events('open'))
        page.locator('.pin-place').nth(1).tap()
        page.wait_for_selector('.pin-places', state='detached')
        page.wait_for_timeout(700)
        assert page.locator('.pin-card h2').inner_text() == rows[1]
        both_clear(page, 'the second row')
        page.locator('.pin-card button', has_text='etails').tap()
        page.wait_for_selector('.sheet')
        s.flush_usage()
        want = [str(r['id']) for r in fixture() if r['name'] == rows[1]]
        assert len(want) == 1, want
        for kind in ('pin', 'open', 'detail'):
            assert [e.get('label') for e in s.events(kind)] == want, (kind, s.events(kind), want)


@check('C4d with four rows the card is at most 40 % of the screen tall, at 390x664, 360x560 and 667x375; its rows are 44 px or more and scroll under the heading, down to the last', live=False)
def capped(h):
    for size in ((390, 664), (360, 560), (667, 375)):
        with h.session(phone=True, fixture=True, viewport=size, running_clock=CLOCK) as s:
            page = s.open()
            skip(page)
            # Only these four, so no neighbour's pin joins theirs (C4e).
            page.locator('.search-input').fill('717 E 31st')
            page.wait_for_timeout(500)
            to_map(page, 1200)
            # The pin itself, wherever it lies: this is about the box.
            page.evaluate("[...document.querySelectorAll('.leaflet-marker-icon')].find(e => /places at 717 E 31st/.test(e.title)).click()")
            page.wait_for_selector('.pin-places')
            page.wait_for_timeout(700)
            assert len(names(page)) == 4, names(page)
            both_clear(page, size)
            box = page.evaluate(BOX)
            print(f"C4d rows at {size[0]}x{size[1]}: card {round(box['card']['height'])} px, {box['scrolls']} px to scroll")
            assert box['card']['height'] <= 0.4 * box['screen'] + 0.5, (size, box)
            assert all(r['height'] >= 43.5 for r in box['rows']), (size, box)
            assert box['scrolls'] > 0, (size, box)
            page.evaluate("document.querySelector('.pin-places-list').scrollTop = 9999")
            after = page.evaluate(BOX)
            assert after['head'] == box['head'], (size, after)
            assert after['rows'][-1]['bottom'] <= after['list']['bottom'] + 1, (size, after)
            assert page.evaluate("document.querySelector('.phone-list').hidden"), size
