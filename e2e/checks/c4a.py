"""C4a: the card for a pin tapped on a phone's map. What it says and what it
sends are unit-tested (client/src/pinCard.test.js); these check what only a
browser knows: that the card and the pin are both in view and clear of each
other, where the focus is, and that the map stays. The clock runs, because
Playwright's fixed time stops Leaflet's pan."""
import re
from harness import check, rect, fixture
from checks.b3 import skip, MON_1000
from checks.b3d import FREE_PIN, half, to_map

CLOCK = MON_1000
TUE_1300 = '2026-12-15T13:00:00-06:00'
NAV_TOP = """() => { const n = document.querySelector('.bottom-nav'); const r = n && n.getBoundingClientRect();
  return r && r.height ? r.top : innerHeight; }"""
# The tapped pin, the card, and the map they both stand in.
SEEN = """() => { const r = (e) => { const b = e.getBoundingClientRect(); return {left: b.left, right: b.right, top: b.top, bottom: b.bottom}; };
  const pin = document.querySelectorAll('.marker-picked');
  return {pins: pin.length, pin: r(pin[0].querySelector('.marker-dot')), card: r(document.querySelector('.pin-card')),
    map: r(document.querySelector('.phone-map')), credit: r(document.querySelector('.leaflet-control-attribution'))}; }"""
FOCUS = """() => { const e = document.activeElement; return {tag: e.tagName, id: e.id, title: e.title, text: e.textContent.trim(),
  card: e.closest('.resource-item') ? e.closest('.resource-item').querySelector('h3').textContent : null}; }"""
# Any pin of one place that can be tapped, nearest the bottom edge first: the
# one a card along the bottom would cover.
LOW_PIN = """(not) => { const m = document.querySelector('.phone-map').getBoundingClientRect(); let best = null;
  for (const e of document.querySelectorAll('.leaflet-marker-icon')) {
    if (/^\\d+ places/.test(e.title) || !e.title || e.title === not) continue;
    const b = e.getBoundingClientRect(); const x = b.x + b.width / 2, y = b.y + b.height / 2;
    if (x < 20 || x > innerWidth - 20 || y < m.top + 20 || y > m.bottom - 20) continue;
    if (!e.contains(document.elementFromPoint(x, y))) continue;
    if (!best || y > best.y) best = {x, y, title: e.title};
  }
  return best; }"""
# A point on the map with no pin, button or card over it, or near enough for a
# finger's tap there to go to it instead.
EMPTY = """() => { const m = document.querySelector('.phone-map').getBoundingClientRect();
  for (let y = m.top + 30; y < m.bottom - 30; y += 12) for (let x = 70; x < innerWidth - 20; x += 12) {
    const clear = [[0, 0], [-24, 0], [24, 0], [0, -24], [0, 24], [-18, -18], [18, -18], [-18, 18], [18, 18]].every(([dx, dy]) => {
      const t = document.elementFromPoint(x + dx, y + dy);
      return t && t.closest('.leaflet-container') && !t.closest('.leaflet-marker-icon, .leaflet-control, button, .pin-card'); });
    if (clear) return [x, y];
  }
  return null; }"""
PANE = "() => { const r = document.querySelector('.leaflet-map-pane').getBoundingClientRect(); return [r.x, r.y]; }"
ZOOM = "() => [...document.querySelectorAll('.leaflet-tile')].map(t => +t.src.split('/').slice(-3)[0]).sort().pop()"


def closer(page, times):
    """Zoom in, to where more pins stand for one place each (C4e)."""
    for _ in range(times):
        page.locator('.leaflet-control-zoom-in').tap()
        page.wait_for_timeout(700)


def tap_pin(page, find=LOW_PIN, other=None):
    pin = page.evaluate(find, other) if find == LOW_PIN else page.evaluate(find)
    assert pin, 'no pin to tap'
    page.touchscreen.tap(pin['x'], pin['y'])
    page.wait_for_function("(t) => { const h = document.querySelector('.pin-card h2'); return h && h.textContent === t; }", arg=pin['title'])
    page.wait_for_timeout(700)
    return pin


def both_clear(page, name):
    """The card and its pin are whole, inside the map, and apart."""
    seen = page.evaluate(SEEN)
    card, pin, box = seen['card'], seen['pin'], seen['map']
    assert seen['pins'] == 1, (name, seen)
    for what in (card, pin):
        assert box['left'] - 1 <= what['left'] and what['right'] <= box['right'] + 1, (name, seen)
        assert box['top'] - 1 <= what['top'] and what['bottom'] <= box['bottom'] + 1, (name, seen)
        assert what['bottom'] <= page.evaluate(NAV_TOP) + 1, (name, seen)
    apart = pin['bottom'] <= card['top'] or pin['right'] <= card['left'] or pin['left'] >= card['right'] or pin['top'] >= card['bottom']
    assert apart, (name, seen)
    assert card['bottom'] <= seen['credit']['top'] + 1 or card['right'] <= seen['credit']['left'] + 1, (name, seen)
    assert page.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0, name
    return seen


@check('C4a at 390x664, 360x560, 667x375 and 820x1180 a tap on a pin shows its card and the pin, both whole, apart and above the nav; a second pin does the same; no popup opens and the zoom stays', live=False)
def card_and_pin(h):
    for size in ((390, 664), (360, 560), (667, 375), (820, 1180)):
        with h.session(phone=True, fixture=True, viewport=size, running_clock=CLOCK) as s:
            page = s.open()
            skip(page)
            to_map(page, 1200)
            closer(page, 2)
            zoom = page.evaluate(ZOOM)
            first = tap_pin(page)
            seen = both_clear(page, size)
            for b in page.locator('.pin-card a, .pin-card button').all():
                box = b.bounding_box()
                assert box['height'] >= 43.5 and box['width'] >= 43.5, (size, b.inner_text(), box)
            assert page.locator('.map-gap').count() == 0 and page.locator('.map-back').count() == 0, size
            second = tap_pin(page, other=first['title'])
            assert second['title'] != first['title']
            both_clear(page, (size, 'second'))
            assert page.locator('.leaflet-popup').count() == 0, size
            assert page.evaluate(ZOOM) == zoom, (size, zoom)
            tall = seen['card']['bottom'] - seen['card']['top']
            print(f"C4a card at {size[0]}x{size[1]}: {round(tall)} px tall, map {round(seen['map']['bottom'] - seen['map']['top'])}")


@check('C4a turning the phone with a card open keeps the card and the pin whole and apart', live=False)
def turned(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=CLOCK) as s:
        page = s.open()
        skip(page)
        to_map(page, 1200)
        pin = tap_pin(page)
        for size in ((667, 375), (390, 664)):
            page.set_viewport_size({'width': size[0], 'height': size[1]})
            page.wait_for_timeout(1200)
            assert page.locator('.pin-card h2').inner_text() == pin['title']
            both_clear(page, ('turned', size))


@check('C4a with "dentist" typed, Tue 13:00, The Beehive\'s map card reads "Dental: opens Wed 11 am", as its list card does', live=False)
def searched_service(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=TUE_1300) as s:
        page = s.open()
        skip(page)
        page.locator('.search-input').fill('dentist')
        page.wait_for_timeout(500)
        row = page.locator('.resource-item').filter(has=page.locator('h3', has_text=re.compile('Beehive')))
        assert row.count() == 1
        assert 'Dental: opens Wed 11 am' in row.inner_text(), row.inner_text()
        name = row.locator('h3').inner_text()
        to_map(page, 1200)
        closer(page, 6)
        # The pin itself, wherever it lies: this is about the words.
        page.evaluate("(n) => document.querySelector(`.leaflet-marker-icon[title=\"${CSS.escape(n)}\"]`).click()", name)
        page.wait_for_selector('.pin-card')
        assert page.locator('.pin-card h2').inner_text() == name
        assert 'Dental: opens Wed 11 am' in page.locator('.pin-card').inner_text(), page.locator('.pin-card').inner_text()


@check('C4a the close button, a tap on the empty map and Escape each close the card and leave the map as it lies; focus is on the card\'s name after the tap and on the pin after a close', live=False)
def closing(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=CLOCK) as s:
        page = s.open()
        skip(page)
        to_map(page, 1200)
        for way in ('button', 'empty', 'escape'):
            pin = tap_pin(page)
            at = page.evaluate(FOCUS)
            assert at['tag'] == 'H2' and at['text'] == pin['title'], (way, at)
            before = page.evaluate(PANE)
            if way == 'button':
                page.locator('.pin-card-close').tap()
            elif way == 'empty':
                page.touchscreen.tap(*page.evaluate(EMPTY))
            else:
                page.keyboard.press('Escape')
            page.wait_for_selector('.pin-card', state='detached')
            page.wait_for_timeout(400)
            assert page.locator('.phone-map .leaflet-container').count() == 1, way
            assert page.evaluate(PANE) == before, (way, before, page.evaluate(PANE), pin)
            assert page.locator('.marker-picked').count() == 0, (way, 'picked', pin)
            at = page.evaluate(FOCUS)
            assert at['tag'] != 'BODY', (way, at)
            if way != 'empty':
                assert at['title'] == pin['title'], (way, at)


@check('C4a a drag on the map pans it, with the card open too', live=False)
def drag_pans(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=CLOCK) as s:
        page = s.open()
        skip(page)
        to_map(page, 1200)
        closer(page, 2)
        for step in ('before', 'card'):
            if step == 'card':
                tap_pin(page, FREE_PIN)
            x, y = page.evaluate(EMPTY)
            from_ = page.evaluate(PANE)
            page.mouse.move(x, y)
            page.mouse.down()
            page.mouse.move(x + 60, y + 40, steps=8)
            page.wait_for_timeout(200)
            page.mouse.up()
            page.wait_for_timeout(600)
            to = page.evaluate(PANE)
            assert to[0] - from_[0] >= 50 and to[1] - from_[1] >= 30, (step, from_, to)
        assert page.locator('.pin-card').count() == 1


@check('C4a the card\'s Directions and Call send their kind with the place\'s id, after the pin\'s; Details opens the sheet over the map, and Escape closes only the sheet', live=False)
def sends(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=CLOCK) as s:
        page = s.open()
        skip(page)
        to_map(page, 1200)
        pin = tap_pin(page, FREE_PIN)
        ids = {str(r['id']) for r in fixture() if r['name'] == pin['title']}
        page.evaluate("document.querySelectorAll('.pin-card a').forEach(a => a.addEventListener('click', e => e.preventDefault()))")
        kinds = []
        for word, kind in (('Directions', 'directions'), ('Call', 'call')):
            link = page.locator('.pin-card a', has_text=word)
            if link.count():
                link.tap()
                kinds.append(kind)
        assert 'directions' in kinds, pin
        page.locator('.pin-card button', has_text='Details').tap()
        page.wait_for_selector('.sheet')
        page.keyboard.press('Escape')
        page.wait_for_selector('.sheet', state='detached')
        page.wait_for_timeout(300)
        assert page.locator('.pin-card h2').inner_text() == pin['title']
        s.flush_usage()
        for kind in ['pin'] + kinds:
            labels = [e.get('label') for e in s.events(kind)]
            assert len(labels) == 1 and labels[0] in ids, (kind, labels, ids)


@check('C4a with print media the card is not drawn', live=False)
def printed(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=CLOCK) as s:
        page = s.open()
        skip(page)
        to_map(page, 1200)
        tap_pin(page)
        page.emulate_media(media='print')
        assert page.evaluate("getComputedStyle(document.querySelector('.pin-card')).display") == 'none'


@check('C4a "Show in list" shows the list with the place\'s card whole above the nav and focus on its Details; List instead finds the list where it was', live=False)
def show_in_list(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=CLOCK) as s:
        page = s.open()
        skip(page)
        listed = page.evaluate("[...document.querySelectorAll('.resource-item h3')].slice(0, 40).map(e => e.textContent)")
        to_map(page, 1200)
        # One of the first 40 cards with a pin of its own.
        name = page.evaluate("""(names) => { const pins = [...document.querySelectorAll('.leaflet-marker-icon')].filter(e => !/^\\d+ places/.test(e.title));
          return names.slice(8).find(n => pins.filter(p => p.title === n).length === 1); }""", listed)
        assert name, 'none of the first 40 has a pin of its own'
        pick = "(n) => [...document.querySelectorAll('.leaflet-marker-icon')].find(p => p.title === n).click()"
        page.evaluate(pick, name)
        page.wait_for_selector('.pin-card')
        half(page, 'List').tap()
        page.wait_for_selector('.resource-item', state='visible')
        page.wait_for_timeout(600)
        assert page.evaluate("document.querySelector('.find-column').scrollTop") <= 5

        to_map(page, 1200)
        assert page.locator('.pin-card').count() == 0
        page.evaluate(pick, name)
        page.wait_for_selector('.pin-card')
        page.locator('.pin-card button', has_text='Show in list').tap()
        page.wait_for_selector('.phone-map', state='detached')
        page.wait_for_timeout(600)
        at = page.evaluate(FOCUS)
        assert at['card'] == name and 'Details' in at['text'], (name, at)
        box = page.evaluate("() => { const r = document.activeElement.closest('.resource-item').getBoundingClientRect(); return {top: r.top, bottom: r.bottom}; }")
        assert box['top'] >= rect(page, '.find-column')['top'] - 1 and box['bottom'] <= page.evaluate(NAV_TOP) + 1, box
