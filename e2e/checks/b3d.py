"""B3d: the List | Map switch on phones. Rules and rendered text are unit-tested
(client/src/phoneView.test.js); these check what only a browser knows: tiles,
layout, scrolling, real taps. A check that opens a popup runs with no frozen
clock, because Playwright's fixed time stops Leaflet's pan and flight."""
import re
from harness import check, rect, fixture
from checks.b3 import skip, chip, MON_1000, SUN_2200

VIEW = "[role=group][aria-label=View]"
TILES = re.compile(r'https://tile\.openstreetmap\.org/')

COLUMN_SCROLL = "document.querySelector('.find-column').scrollTop"
SIDEWAYS = """() => ({page: document.documentElement.scrollWidth - innerWidth,
  column: document.querySelector('.find-column').scrollWidth - document.querySelector('.find-column').clientWidth})"""
# A pin in the middle of the map that nothing lies over, and that stands alone.
FREE_PIN = """() => { const m = document.querySelector('.phone-map').getBoundingClientRect();
  for (const e of document.querySelectorAll('.leaflet-marker-icon')) {
    if (e.querySelector('.marker-count')) continue;
    const b = e.getBoundingClientRect(); const x = b.x + b.width / 2, y = b.y + b.height / 2;
    if (x > 80 && x < innerWidth - 80 && y > m.top + 150 && y < m.bottom - 150) {
      const t = document.elementFromPoint(x, y);
      if (e.contains(t)) return {x, y, title: e.title};
    } }
  return null; }"""
FIRST_TOP = "document.querySelector('.resource-item').getBoundingClientRect().top"


def half(page, name):
    return page.get_by_role('button', name=name, exact=True)


def count(page):
    return page.locator('.found-count').inner_text().strip()


def tiles_seen(s):
    seen = []
    s.page.on('request', lambda r: seen.append(r.url) if TILES.match(r.url) else None)
    return seen


def to_map(page, wait=600, touch=True):
    (half(page, 'Map').tap if touch else half(page, 'Map').click)()
    page.wait_for_selector('.phone-map .leaflet-container')
    page.wait_for_timeout(wait)


@check('B3d at 390x664 a cold load requests no tile and has no map; the minimap is gone and the first card stands higher than before (596)', live=False)
def cold_load(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        seen = tiles_seen(s)
        page = s.open()
        skip(page)
        page.wait_for_timeout(1500)
        assert seen == [], seen
        assert page.locator('.leaflet-container').count() == 0
        assert page.locator('.minimap').count() == 0
        assert page.get_by_role('button', name='Expand map').count() == 0
        top = page.evaluate(FIRST_TOP)
        assert top < 596 - 100, top
        print('B3d first card top at 390x664, All, location skipped: ' + str(round(top)) + ' (596 with the minimap)')


@check('B3d the switch is a group "View" of List and Map, 44 px tall, both halves at least 60 px wide, aria-pressed on each; the chosen half is a pale tint with a 3 px accent line, not filled', live=False)
def switch_look(h):
    for theme in ('light', 'dark'):
        with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
            s.ctx.add_init_script(f"try{{localStorage.setItem('theme','{theme}')}}catch(e){{}}")
            page = s.open()
            skip(page)
            group = page.locator(VIEW)
            assert group.count() == 1
            buttons = group.locator('button')
            assert [buttons.nth(i).inner_text() for i in range(2)] == ['List', 'Map']
            for i in range(2):
                box = buttons.nth(i).bounding_box()
                assert abs(box['height'] - 44) <= 1 and box['width'] >= 60, box
            assert [buttons.nth(i).get_attribute('aria-pressed') for i in range(2)] == ['true', 'false']
            look = page.evaluate("""() => { const css = (e) => getComputedStyle(e);
              const on = css(document.querySelector('.view-half-on'));
              const off = css([...document.querySelectorAll('.view-half')].find(e => !e.classList.contains('view-half-on')));
              const probe = document.createElement('i'); document.body.appendChild(probe);
              probe.style.background = css(document.documentElement).getPropertyValue('--card-hover'); const tint = css(probe).backgroundColor;
              probe.style.background = css(document.documentElement).getPropertyValue('--accent'); const accent = css(probe).backgroundColor;
              probe.remove();
              return {onBg: on.backgroundColor, onText: on.color, line: on.boxShadow, offBg: off.backgroundColor, offLine: off.boxShadow, tint, accent,
                text: css(document.body).color}; }""")
            assert look['onBg'] == look['tint'], look
            assert look['offBg'] == 'rgba(0, 0, 0, 0)', look
            assert look['accent'] in look['line'] and '3px' in look['line'] and 'inset' in look['line'], look
            assert look['onBg'] != look['accent'], look
            assert look['onText'] == look['text'], look
            assert look['accent'] not in look['offLine'], look
            to_map(page)
            assert [buttons.nth(i).get_attribute('aria-pressed') for i in range(2)] == ['false', 'true']
    print('B3d the chosen half: tint var(--card-hover), words in the text colour, 3 px inset accent line (light and dark)')


@check('B3d tapping Map: a map whose top is the view row\'s bottom and whose bottom is the nav\'s top (+-2 px), at least 350 px tall at 390x664, with tiles requested; search, chips, location rows and the takeaway button are hidden', live=False)
def map_fills(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        seen = tiles_seen(s)
        page = s.open()
        skip(page)
        assert seen == []
        to_map(page, 1000)
        assert len(seen) > 0
        row = rect(page, '.view-row')
        box = rect(page, '.phone-map')
        nav = rect(page, '.bottom-nav')
        assert abs(box['top'] - row['bottom']) <= 2, (box, row)
        assert abs(box['bottom'] - nav['top']) <= 2, (box, nav)
        assert box['height'] >= 350, box
        head = rect(page, '.find-head')
        assert abs(box['top'] - head['bottom']) <= 2, (box, head)
        for sel in ('.search-input', '.chip-row', '.radius-row', '.takeaway-button', '.resource-item'):
            assert page.locator(sel).first.is_visible() is False, sel
        assert page.locator('.find-column').evaluate('e => e.scrollHeight - e.clientHeight') <= 1
        print('B3d map at 390x664: top ' + str(round(box['top'])) + ', bottom ' + str(round(box['bottom'])) + ', ' + str(round(box['height'])) + ' px tall, nav ' + str(round(nav['top'])))


@check('B3d at 820x1180 (no nav) the map ends at the bottom of the screen, and the switch, count and takeaway button share one row', live=False)
def tablet(h):
    with h.session(phone=False, fixture=True, viewport=(820, 1180), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        assert page.locator(VIEW).count() == 1 and page.locator('.minimap').count() == 0
        row_checks(page, (820, 1180))
        to_map(page, 1000, touch=False)
        box = rect(page, '.phone-map')
        assert abs(box['bottom'] - 1180) <= 2, box
        assert abs(box['top'] - rect(page, '.find-head')['bottom']) <= 2
        assert rect(page, '.bottom-nav') is None or page.locator('.bottom-nav').is_hidden()


@check('B3d at 390x664 a tap on a single place\'s pin opens a popup inside the map with its name, Call, Directions and Details, each 44 px tall; Call sends call with its id, and Details opens the sheet', live=False)
def popup(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        to_map(page, 1200)
        pin = page.evaluate(FREE_PIN)
        assert pin, 'no free pin'
        places = [r for r in fixture() if r['name'] == pin['title'] and r.get('phone')]
        assert places, pin
        page.touchscreen.tap(pin['x'], pin['y'])
        page.wait_for_selector('.leaflet-popup .popup-action')
        page.wait_for_timeout(1500)
        pop = rect(page, '.leaflet-popup-content-wrapper')
        mp = rect(page, '.phone-map')
        assert mp['top'] - 1 <= pop['top'] and pop['bottom'] <= mp['bottom'] + 1 and 0 <= pop['left'] and pop['right'] <= 390, (pop, mp)
        assert page.locator('.leaflet-popup h3').inner_text() == pin['title']
        names = page.locator('.leaflet-popup .popup-action').all_inner_texts()
        assert [n.strip() for n in names] == ['Call', 'Directions', 'Details'], names
        for i in range(3):
            assert abs(page.locator('.leaflet-popup .popup-action').nth(i).bounding_box()['height'] - 44) <= 1
        page.locator('.popup-call').evaluate("e => e.addEventListener('click', ev => ev.preventDefault(), {once: true})")
        page.locator('.popup-call').tap()
        page.locator('.popup-details').tap()
        page.wait_for_selector('.sheet')
        assert pin['title'] in page.locator('.sheet').inner_text()
        s.flush_usage()
        calls = [e['label'] for e in s.events('call')]
        assert calls and calls[-1] in {str(p['id']) for p in places}, (calls, places)
        assert [e for e in s.events('pin')], 'the pin tap was not recorded'


@check('B3d with the list scrolled to 250, Map and back to List gives scrollTop 250 (+-5), and the cards are the same', live=False)
def keeps_scroll(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        page.evaluate(f"{COLUMN_SCROLL} = 250")
        page.wait_for_timeout(200)
        before = page.evaluate(COLUMN_SCROLL)
        assert abs(before - 250) <= 1, before
        # The head scrolls away with the list, so at 250 part of the row is still
        # in view (the head is 280 px tall): the tap goes on that part.
        row = rect(page, '.view-row')
        col = rect(page, '.find-column')
        seen_top = max(row['top'], col['top'])
        assert row['bottom'] - seen_top >= 24, (row, col)
        names = page.evaluate("[...document.querySelectorAll('.resource-item h3')].map(h => h.textContent).join('|')")
        map_half = rect(page, f'{VIEW} button', 1)
        page.touchscreen.tap(map_half['left'] + map_half['width'] / 2, (seen_top + row['bottom']) / 2)
        page.wait_for_selector('.phone-map .leaflet-container')
        page.wait_for_timeout(600)
        half(page, 'List').tap()
        page.wait_for_timeout(300)
        after = page.evaluate(COLUMN_SCROLL)
        assert abs(after - 250) <= 5, after
        assert page.evaluate("[...document.querySelectorAll('.resource-item h3')].map(h => h.textContent).join('|')") == names


@check('B3d with Food chosen the Map side counts "N Food", with Open now "N Food open now" in full, at 360x640 with both halves at least 60 px wide', live=False)
def map_count_names_category(h):
    with h.session(phone=True, fixture=True, viewport=(360, 640), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        chip(page, 'Food').click()
        page.wait_for_timeout(300)
        listed = int(count(page).split()[0])
        to_map(page)
        text = count(page)
        assert re.fullmatch(r'\d+ Food', text), text
        assert 0 < int(text.split()[0]) <= listed
        for i in range(2):
            assert page.locator(f'{VIEW} button').nth(i).bounding_box()['width'] >= 60
        half(page, 'List').tap()
        page.locator('.chip-switch').click()
        page.wait_for_timeout(300)
        to_map(page)
        text = count(page)
        assert re.fullmatch(r'\d+ Food open now', text), text
        slot = page.evaluate("""() => { const e = document.querySelector('.found-count'); const t = e.firstElementChild;
          return {box: e.scrollWidth - e.clientWidth, row: document.documentElement.scrollWidth - innerWidth, t: t.getBoundingClientRect().right,
                  r: document.querySelector('.view-row').getBoundingClientRect().right}; }""")
        assert slot['box'] <= 0 and slot['row'] <= 0 and slot['t'] <= slot['r'], slot
        for i in range(2):
            assert page.locator(f'{VIEW} button').nth(i).bounding_box()['width'] >= 60


@check('B3d with Crisis the Map side reads "0 Crisis" and "22 aren\'t on the map · See the list", the tap shows the 22 cards with focus on List; Shelter adds up to the list; at Sun 22:00 with Open now the count is 0 and the button 17; a filter with every place drawn has no button', live=False)
def unmapped(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        chip(page, 'Crisis').click()
        page.wait_for_timeout(300)
        to_map(page)
        assert count(page) == '0 Crisis', count(page)
        gap = page.locator('.map-gap')
        assert gap.inner_text().strip() == "22 aren't on the map · See the list", gap.inner_text()
        box = gap.bounding_box()
        assert abs(box['height'] - 44) <= 1, box
        mp = rect(page, '.phone-map')
        assert mp['top'] <= box['y'] and box['y'] + box['height'] <= mp['bottom'], (box, mp)
        gap.tap()
        page.wait_for_timeout(300)
        assert page.locator('.resource-item').count() == 22
        assert page.evaluate("document.activeElement.textContent") == 'List'
        assert page.locator('.leaflet-container').count() == 0

        chip(page, 'Shelter').click()
        page.wait_for_timeout(300)
        listed = int(count(page).split()[0])
        to_map(page)
        drawn = int(count(page).split()[0])
        others = int(re.match(r'(\d+) ', page.locator('.map-gap').inner_text()).group(1))
        assert drawn + others == listed and drawn > 0 and others > 0, (drawn, others, listed)
        # A search for one mapped place: every place it leaves has a pin.
        half(page, 'List').tap()
        chip(page, 'All').click()
        page.locator('.search-input').fill('Bishop Sullivan')
        page.wait_for_timeout(300)
        to_map(page)
        assert page.locator('.map-gap').count() == 0, count(page)
        assert count(page).startswith('1 ') or int(count(page).split()[0]) >= 1, count(page)
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=SUN_2200) as s:
        page = s.open()
        skip(page)
        page.locator('.chip-switch').click()
        page.wait_for_timeout(300)
        to_map(page)
        assert count(page) == '0 places open now', count(page)
        assert page.locator('.map-gap').inner_text().strip() == "17 aren't on the map · See the list", page.locator('.map-gap').inner_text()


def row_checks(page, size):
    """The switch, the count and the takeaway button on one row; nothing sideways; both halves wide."""
    boxes = page.evaluate("""() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect();
        return {top: b.top, bottom: b.bottom, left: b.left, right: b.right, mid: (b.top + b.bottom) / 2}; };
      return {sw: r('.view-switch'), count: r('.found-count'), take: r('.takeaway-button')}; }""")
    mids = [boxes[k]['mid'] for k in ('sw', 'count', 'take')]
    assert max(mids) - min(mids) <= 12, (size, boxes)
    assert boxes['sw']['right'] <= boxes['count']['left'] + 1 and boxes['count']['right'] <= boxes['take']['left'] + 1, (size, boxes)
    assert boxes['take']['right'] <= size[0], (size, boxes)
    for i in range(2):
        assert page.locator(f'{VIEW} button').nth(i).bounding_box()['width'] >= 60, size
    over = page.evaluate(SIDEWAYS)
    assert over['page'] <= 0 and over['column'] <= 0, (size, over)
    box = page.locator('.found-count').evaluate("e => e.scrollWidth - e.clientWidth")
    assert box <= 0, (size, box)


@check('B3d at Mon 10:00 at 320x568 and 360x640, with Open now off and on and with 12 ticked, the switch, count and takeaway button share one row, both halves at least 60 px wide, nothing sideways', live=False)
def one_row(h):
    got = {}
    for size in ((320, 568), (360, 640)):
        with h.session(phone=True, fixture=True, viewport=size, clock=MON_1000) as s:
            page = s.open()
            skip(page)
            row_checks(page, size)
            page.locator('.chip-switch').click()
            page.wait_for_timeout(300)
            row_checks(page, size)
            page.locator('.chip-switch').click()
            page.wait_for_timeout(300)
            for i in range(12):
                page.locator('.resource-item input[type=checkbox]').nth(i).check()
            page.wait_for_timeout(200)
            assert page.locator('.takeaway-button').inner_text().strip() == 'Take 12'
            assert page.locator('.takeaway-button').get_attribute('aria-label') == 'Take 12 with me'
            row_checks(page, size)
            page.locator('.chip-switch').click()
            page.wait_for_timeout(300)
            row_checks(page, size)
            # Under 360 px the icon goes and the count drops "now" (under a chip that says it).
            narrowest = size[0] < 360
            icon = page.evaluate("getComputedStyle(document.querySelector('.takeaway-button svg')).display")
            assert (icon == 'none') == narrowest, (size, icon)
            shown = page.locator('.found-count').evaluate("e => e.innerText.trim()")
            assert re.fullmatch(r'\d+ open' if narrowest else r'\d+ open now', shown), (size, shown)
            got[size] = shown
    print('B3d the list side count with Open now on: ' + str(got))


@check('B3d the takeaway button on a phone reads "Take list" beside a list icon, its name starts with those words, and a tap opens the takeaway', live=False)
def take_list(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        button = page.locator('.takeaway-button')
        assert button.inner_text().strip() == 'Take list'
        assert button.get_attribute('aria-label') == 'Take list with me'
        assert button.locator('svg').count() == 1
        assert abs(button.bounding_box()['height'] - 44) <= 1
        button.tap()
        page.wait_for_selector('.takeaway')


@check('B3d resizing 820x1180 to 1180x820 shows the minimap, and back shows List (from the Map side too)', live=False)
def across_the_line(h):
    with h.session(phone=False, fixture=True, viewport=(820, 1180), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        to_map(page, touch=False)
        assert page.locator('.leaflet-container').count() == 1
        page.set_viewport_size({'width': 1180, 'height': 820})
        page.wait_for_selector('.minimap')
        assert page.locator(VIEW).count() == 0
        assert page.get_by_role('button', name='Expand map').count() == 1
        page.set_viewport_size({'width': 820, 'height': 1180})
        page.wait_for_selector(VIEW)
        assert page.locator(f'{VIEW} button').nth(0).get_attribute('aria-pressed') == 'true'
        assert page.locator('.leaflet-container').count() == 0
        assert page.locator('.resource-item').first.is_visible()


@check('B3d at 1280x800 the minimap, Expand map and Back to list work as before, with no switch and the printer button', live=False)
def desktop_unchanged(h):
    with h.session(phone=False, fixture=True, viewport=(1280, 800), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        assert page.locator(VIEW).count() == 0
        assert page.locator('.minimap .leaflet-container').count() == 1
        assert page.locator('.takeaway-button').inner_text().strip() == 'Take a list with me'
        page.get_by_role('button', name='Expand map').click()
        page.wait_for_selector('.main-container .map-container .leaflet-container')
        assert page.locator('.minimap').count() == 0
        page.get_by_role('button', name='Back to list').click()
        page.wait_for_selector('.minimap .leaflet-container')
        assert page.locator('.resource-item').first.is_visible()


@check('B3d the Map tap sends tab with map_view, and the List tap nothing of its own', live=False)
def map_tab_event(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        to_map(page)
        half(page, 'List').tap()
        s.flush_usage()
        labels = [e.get('label') for e in s.events('tab')]
        assert labels.count('map_view') == 1, labels


@check('B3d the Map side keeps the zoom buttons clear of the switch and the attribution readable; the dark map keeps the switch and the button legible', live=False)
def map_chrome(h):
    for theme in ('light', 'dark'):
        with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
            s.ctx.add_init_script(f"try{{localStorage.setItem('theme','{theme}')}}catch(e){{}}")
            page = s.open()
            skip(page)
            to_map(page, 800)
            gap = rect(page, '.map-gap')
            attribution = rect(page, '.leaflet-control-attribution')
            assert attribution and gap['bottom'] <= attribution['top'] + 1, (gap, attribution)
            zoom = rect(page, '.leaflet-control-zoom')
            assert zoom['top'] >= rect(page, '.phone-map')['top']
            colours = page.evaluate("""() => [getComputedStyle(document.querySelector('.map-gap')).color,
              getComputedStyle(document.querySelector('.map-gap')).backgroundColor]""")
            assert colours[0] != colours[1], colours
