"""B3: the list under the filters. B3a: the count and its screen-reader line,
the empty state and its wider-radius offer, the outside-the-area state, Enter
in the search box, and the Events chips. The rules are unit-tested
(client/src/empty.test.js); these check layout, focus and real taps."""
import os
import re
from harness import check, rect, set_zip, card, fixture, nall, ncards, search, show_all, FIXTURE, BASE_URL
from checks.b1 import hold, RESOURCES

CLOCK = '2026-12-14T16:00:00+00:00'
TOPEKA = {'latitude': 39.05, 'longitude': -95.68, 'accuracy': 20}

FIRST_TOP = """() => { const c = document.querySelector('.resource-item');
  return c ? c.getBoundingClientRect().top : null; }"""
LEAD_BUTTONS = "() => [...document.querySelectorAll('.list-lead button')].map(b => b.textContent.trim())"
ACTIVE = """() => { const a = document.activeElement;
  return {tag: a.tagName, id: a.id, cls: a.className, text: a.textContent.trim().slice(0, 40)}; }"""
PLACED = "() => [...document.querySelectorAll('.resource-item')].filter(c => !c.querySelector('.badge-phone')).length"


def top(page):
    return page.evaluate(FIRST_TOP)


def count(page):
    return page.locator('.found-count').inner_text().strip()


def chip(page, name):
    return page.locator('.find-controls .chip', has_text=name)


def set_radius(page, mi):
    page.locator('.find-controls .radius-select').select_option(str(mi))


def radius(page):
    return page.locator('.find-controls .radius-select').input_value()


def phone_or_desktop(h, **kw):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        yield phone, size, h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK, **kw)


@check('B3a tapping Food, Health, then All leaves the first card where it was (± 1 px) at 390 and 1280', live=False)
def chips_leave_the_card(h):
    got = {}
    for phone, size, session in phone_or_desktop(h):
        with session as s:
            page = s.open()
            page.get_by_role('button', name='Skip').click()
            page.wait_for_selector('.location-bar-settled')
            page.wait_for_timeout(300)
            before = top(page)
            tops = []
            for name in ('Food', 'Health', 'All'):
                chip(page, name).click()
                page.wait_for_timeout(250)
                tops.append(top(page))
            got[size] = (before, tops)
            assert all(abs(t - before) <= 1 for t in tops), (size, before, tops)
            assert count(page) == '267 found', count(page)
    print('B3a record first card top before chips, then after Food, Health, All: ' + str(got))


@check('B3a the count keeps its width and height, and the row its height, from "267 found" to "0 found" and while the list loads', live=False)
def count_slot(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, viewport=size, clock=CLOCK) as s:
            held = hold(s, RESOURCES)
            page = s.open(wait='.skeleton-row')
            assert count(page) == '', count(page)
            assert 'found' not in page.locator('.radius-row').inner_text()
            loading = rect(page, '.found-count')
            loading_row = rect(page, '.radius-row')
            held[0].fulfill(status=200, content_type='application/json', body=FIXTURE.read_text())
            page.wait_for_selector('.resource-item')
            page.wait_for_timeout(300)
            assert count(page) == '267 found'
            full = rect(page, '.found-count')
            page.locator('.search-input').fill('zzzz')
            page.wait_for_timeout(200)
            assert count(page) == '0 found'
            none = rect(page, '.found-count')
            # The slot's own size never changes. (Where it sits along the row
            # follows the takeaway button's label, which is not the count's.)
            for label, c in (('loading', loading), ('267', full), ('0', none)):
                assert abs(c['width'] - full['width']) <= 0.5, (size, label, c, full)
                assert abs(c['height'] - full['height']) <= 0.5, (size, label, c, full)
            assert abs(full['top'] - none['top']) <= 0.5
            assert abs(rect(page, '.radius-row')['height'] - loading_row['height']) <= 0.5


@check('B3a the status line is a hidden role=status that holds the count within 1.5 s of a chip tap, and typing "shelter" at 100 ms a letter changes it once', live=False)
def status_line(h):
    with h.session(fixture=True, clock=CLOCK) as s:
        page = s.open()
        status = page.locator('.count-status')
        assert status.get_attribute('role') == 'status'
        assert 'visually-hidden' in status.get_attribute('class')
        box = status.bounding_box()
        assert box is None or (box['width'] <= 1.5 and box['height'] <= 1.5), box
        page.wait_for_timeout(1200)
        assert status.inner_text() == '267 found'
        chip(page, 'Food').click()
        new = count(page)
        assert new != '267 found'
        page.wait_for_timeout(1500)
        assert status.inner_text() == new, (status.inner_text(), new)
        chip(page, 'Food').click()     # back to All
        page.wait_for_timeout(1300)
        assert status.inner_text() == '267 found'
        page.evaluate("""() => { window.__said = [document.querySelector('.count-status').textContent];
          new MutationObserver(() => window.__said.push(document.querySelector('.count-status').textContent))
            .observe(document.querySelector('.count-status'), {childList: true, characterData: true, subtree: true}); }""")
        page.locator('.search-input').click()
        page.keyboard.type('shelter', delay=100)
        page.wait_for_timeout(1500)
        said = page.evaluate('window.__said')
        assert said[0] == '267 found' and len(said) == 2 and said[1] == count(page), (said, count(page))


@check('B3a the empty states: Clear filters after ZIP 64127 and a search with no match at 5 mi, and the offer of a wider radius', live=False)
def clear_and_offer(h):
    for phone, size, session in phone_or_desktop(h):
        with session as s:
            page = s.open()
            set_zip(page, '64127')
            full = count(page)
            chip(page, 'Food').click()
            set_radius(page, 5)
            page.locator('.search-input').fill('edgerton')
            page.wait_for_timeout(300)
            assert page.locator('.resource-item').count() == 0
            assert 'No food place matches within 5 mi.' in page.locator('.list-lead').inner_text()
            assert page.evaluate(LEAD_BUTTONS) == ['Clear filters'], page.evaluate(LEAD_BUTTONS)
            btn = page.get_by_role('button', name='Clear filters')
            assert btn.bounding_box()['height'] >= 44 - 0.5
            btn.click()
            page.wait_for_timeout(300)
            assert page.locator('.search-input').input_value() == ''
            assert 'chip-active' in chip(page, 'All').get_attribute('class')
            assert radius(page) == '10'
            assert count(page) == full, (count(page), full)
            assert page.locator('.list-lead').count() == 0
            assert 'Near 64127' in page.locator('.location-bar-settled').inner_text()
            # Radius 1 and a search that matches only farther away.
            set_radius(page, 1)
            page.locator('.search-input').fill('conservancy')
            page.wait_for_timeout(300)
            assert page.evaluate(LEAD_BUTTONS) == ['Show 1 within 10 mi', 'Clear filters'], page.evaluate(LEAD_BUTTONS)
            shot = os.environ.get('E2E_SHOT_DIR')
            if shot and phone:
                page.screenshot(path=os.path.join(shot, 'b3-offer.png'))
            offer = page.get_by_role('button', name='Show 1 within 10 mi')
            assert offer.bounding_box()['height'] >= 44 - 0.5
            offer.click()
            page.wait_for_timeout(300)
            assert radius(page) == '10'
            assert page.locator('.resource-item').count() == 1
            assert 'onservancy' in page.locator('.resource-item h3').inner_text()
            assert page.locator('.list-lead').count() == 0
            # With no match at 25 mi only Clear filters shows.
            set_radius(page, 1)
            page.locator('.search-input').fill('edgerton')
            page.wait_for_timeout(300)
            assert page.evaluate(LEAD_BUTTONS) == ['Clear filters']


@check('B3a closest matches stand under the wider-radius offer: offer, "Closest matches:", then the cards', live=False)
def offer_then_closest(h):
    with h.session(fixture=True, clock=CLOCK) as s:
        page = s.open()
        set_zip(page, '64127')
        set_radius(page, 1)
        page.locator('.search-input').fill('family conservancy')
        page.wait_for_timeout(300)
        order = page.evaluate("""() => [...document.querySelectorAll('.list-lead, .search-notes, .resource-item')]
          .map(n => n.classList.contains('resource-item') ? 'card' : n.className.split(' ')[0])""")
        assert order[:2] == ['list-lead', 'search-notes'] and set(order[2:]) == {'card'}, order
        assert page.evaluate(LEAD_BUTTONS) == ['Show 1 within 10 mi']
        assert 'Closest matches:' in page.locator('.search-notes').inner_text()
        lead, notes = rect(page, '.list-lead'), rect(page, '.search-notes')
        assert lead['bottom'] <= notes['top'] + 0.5, (lead, notes)


@check('B3a ZIP 66062 and Shelter at 10 mi: the sentence and the 25 mi button, then the phone lines, and a tap shows the shelters; ZIP 64127 has neither', live=False)
def shelter_phone_only(h):
    with h.session(fixture=True, clock=CLOCK) as s:
        page = s.open()
        set_zip(page, '66062')
        chip(page, 'Shelter').click()
        page.wait_for_timeout(300)
        assert 'No shelter listed within 10 mi.' in page.locator('.list-lead').inner_text()
        assert page.evaluate(LEAD_BUTTONS) == ['Show 18 within 25 mi', 'Clear filters']
        lead, head = rect(page, '.list-lead'), rect(page, '.list-group-head')
        assert lead['bottom'] <= head['top'] + 0.5, (lead, head)
        assert page.evaluate(PLACED) == 0 and page.locator('.resource-item').count() == 7
        page.get_by_role('button', name='Show 18 within 25 mi').click()
        page.wait_for_timeout(300)
        assert page.evaluate(PLACED) == 18
        assert page.locator('.list-lead').count() == 0
    with h.session(fixture=True, clock=CLOCK) as s:
        page = s.open()
        set_zip(page, '64127')
        chip(page, 'Shelter').click()
        page.wait_for_timeout(300)
        assert page.locator('.list-lead').count() == 0
        assert 'listed within' not in page.locator('body').inner_text()


def in_topeka(h):
    s = h.session(fixture=True, clock=CLOCK, geolocation=TOPEKA)
    page = s.open()
    page.get_by_role('button', name='Use my location').click()
    page.wait_for_selector('.location-bar-settled', timeout=10000)
    page.wait_for_timeout(300)
    return s, page


@check('B3a with the device in Topeka the list starts with the outside-the-area sentence (All and Food) and "Show all places" gives the full list with no distances', live=False)
def outside_area(h):
    s, page = in_topeka(h)
    with s:
        for name in (None, 'Food'):
            if name:
                chip(page, name).click()
                page.wait_for_timeout(300)
            text = page.locator('.list-lead').inner_text()
            assert 'That location is outside the Kansas City area.' in text, text
            assert page.evaluate(LEAD_BUTTONS) == ['Show all places', 'Enter a ZIP']
            for b in page.locator('.list-lead button').all():
                assert b.bounding_box()['height'] >= 44 - 0.5
            assert page.locator('.list-group-head').count() == 1
            lead, head = rect(page, '.list-lead'), rect(page, '.list-group-head')
            assert lead['bottom'] <= head['top'] + 0.5
            assert page.evaluate(PLACED) == 0 and page.locator('.resource-item').count() > 0
        shot = os.environ.get('E2E_SHOT_DIR')
        if shot:
            page.screenshot(path=os.path.join(shot, 'b3-outside.png'))
        chip(page, 'Food').click()     # back to All
        page.get_by_role('button', name='Show all places').click()
        page.wait_for_timeout(300)
        assert count(page) == '267 found', count(page)
        assert page.locator('.distance').count() == 0
        assert 'No distances' in page.locator('.location-bar-settled').inner_text()
        assert page.locator('.list-lead').count() == 0


@check('B3a outside the area, "Enter a ZIP" puts the cursor in the ZIP field; a device in the middle of the area never shows the sentence', live=False)
def outside_area_zip(h):
    s, page = in_topeka(h)
    with s:
        page.get_by_role('button', name='Enter a ZIP').click()
        page.wait_for_selector('#zip-input')
        a = page.evaluate(ACTIVE)
        assert a['id'] == 'zip-input', a
        assert page.locator('.list-lead').count() == 0
    with h.session(fixture=True, clock=CLOCK, geolocation={'latitude': 39.0997, 'longitude': -94.5786, 'accuracy': 20}) as s:
        page = s.open()
        page.get_by_role('button', name='Use my location').click()
        page.wait_for_selector('.location-bar-settled', timeout=10000)
        page.wait_for_timeout(300)
        assert 'outside the Kansas City area' not in page.locator('body').inner_text()


@check('B3a at 390x664, typing "food" and pressing Enter leaves focus off the search box and the first card where it was (± 1 px); on a computer the focus stays', live=False)
def enter_blurs(h):
    with h.session(fixture=True, clock=CLOCK, viewport=(390, 664)) as s:
        page = s.open()
        box = page.locator('.search-input')
        box.click()
        page.keyboard.type('food')
        page.wait_for_timeout(400)
        before = top(page)
        assert 'search-input' in page.evaluate(ACTIVE)['cls']
        page.keyboard.press('Enter')
        page.wait_for_timeout(300)
        a = page.evaluate(ACTIVE)
        assert 'search-input' not in a['cls'], a
        after = top(page)
        print(f'B3a record first card top before Enter {before}, after {after}')
        assert abs(after - before) <= 1, (before, after)
        assert box.input_value() == 'food'
    with h.session(phone=False, fixture=True, clock=CLOCK, viewport=(1280, 800)) as s:
        page = s.open()
        page.locator('.search-input').click()
        page.keyboard.type('food')
        page.keyboard.press('Enter')
        page.wait_for_timeout(200)
        assert 'search-input' in page.evaluate(ACTIVE)['cls']


def event(n, category, start='2026-12-15T16:00:00+00:00'):
    return {'id': f'e{n}', 'title': f'Pop-up {n}', 'organization': 'Test Org', 'category': category,
            'startsAt': start, 'endsAt': None, 'status': 'scheduled', 'description': ''}


@check('B3a with zero events Events shows its sentence and no chips; with one event the chips show, also under a category it is not in', live=False)
def events_chips(h):
    for events, chips in (([], False), ([event(1, 'food')], True)):
        with h.session(fixture=True, clock=CLOCK, events=events) as s:
            page = s.open()
            page.locator('.bottom-nav button', has_text='Community').tap()
            page.wait_for_selector('.events-wrap')
            page.wait_for_timeout(500)
            assert page.locator('.events-wrap .chip-row').count() == (1 if chips else 0)
            if not chips:
                assert 'No upcoming events' in page.locator('.events-wrap').inner_text()
            else:
                assert page.locator('.event-card').count() == 1
                page.locator('.events-wrap .chip', has_text='Shelter').click()
                page.wait_for_timeout(200)
                assert 'No upcoming events' in page.locator('.events-wrap').inner_text()
                assert page.locator('.events-wrap .chip-row').count() == 1


# ---------------------------------------------------------------- B3b

FITS = """() => {
  const slot = document.querySelector('.found-count');
  const line = slot.querySelector('.found-line');
  const s = slot.getBoundingClientRect();
  const l = line.getBoundingClientRect();
  return {slotH: s.height, slotLeft: s.left, slotRight: s.right, lineH: l.height, lineLeft: l.left,
          lineRight: l.right, view: document.documentElement.clientWidth,
          role: slot.getAttribute('role'), text: line.textContent.trim()};
}"""
BASE_MAP_LINE = 'Map needs a connection. The list still works.'


def fits_the_slot(box, where):
    assert box['role'] == 'status', (where, box)
    # Two lines at most, inside the slot, inside the screen.
    assert box['lineH'] <= 28.5 and box['slotH'] <= 28.5, (where, box)
    assert box['lineLeft'] >= box['slotLeft'] - 0.5 and box['lineRight'] <= box['slotRight'] + 0.5, (where, box)
    assert box['slotRight'] <= box['view'] + 0.5, (where, box)


PHONE_SIZES = ((True, (390, 664)), (True, (360, 740)), (False, (1280, 800)))
SLOT_ROW = """() => { const s = document.querySelector('.found-count').getBoundingClientRect();
  const v = document.querySelector('.view-switch'); return {height: s.height, top: s.top, switchBottom: v ? v.getBoundingClientRect().bottom : null}; }"""


def moved_by_the_row(phone, before, after, row, where):
    """B4: on a phone the offline line takes a row of its own under the switch, and the first card
    moves down by that row's height (± 1 px); on a computer it sits in the count's place, ± 1 px."""
    if phone:
        assert row['top'] >= row['switchBottom'] - 1, ('own row', where, row)
        assert abs(after - before - row['height']) <= 1, (where, before, after, row['height'])
    else:
        assert abs(after - before) <= 1, (where, before, after)


@check('B3b offline after load: "Offline · list loaded" in the count slot with role=status, within two lines; on a phone it takes its own row and the first card moves down by that row (± 1 px) at 390x664 and 360x740, on a computer it stays where it was (± 1 px) at 1280, asking, skipped and with a ZIP', live=False)
def offline_line(h):
    got = {}
    for phone, size in PHONE_SIZES:
        for state in ('asking', 'skipped', 'zip'):
            with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
                page = s.open()
                if state == 'skipped':
                    page.get_by_role('button', name='Skip').click()
                    page.wait_for_selector('.location-bar-settled')
                elif state == 'zip':
                    set_zip(page, '64127')
                page.wait_for_timeout(300)
                before, row = top(page), rect(page, '.radius-row')['height']
                assert page.locator('.found-line').count() == 0
                s.ctx.set_offline(True)
                page.wait_for_selector('.found-line', timeout=3000)
                page.wait_for_timeout(300)
                box = page.evaluate(FITS)
                assert 'list loaded' in box['text'] and box['text'].startswith('Offline · '), box
                fits_the_slot(box, (size, state))
                assert page.locator('.found-count .found-line').get_by_role('button', name='Retry').count() == 1
                after = top(page)
                # B3d: on a phone the line is long for the room beside the switch and the
                # takeaway button, so it takes a row of its own under them (B4 made this exact).
                moved_by_the_row(phone, before, after, page.evaluate(SLOT_ROW), (size, state))
                assert abs(rect(page, '.radius-row')['height'] - row) <= 1, (size, state)
                # The count is gone while the line stands, not left beside it.
                assert 'found' not in page.locator('.found-count').inner_text()
                got[(size[0], state)] = (before, after, box['lineH'])
    print('B3b first card top before and after going offline, and the line height: ' + str(got))


@check('B3b with a saved copy and /api/resources failing on load: "Offline · saved" in the same slot; a phone gives it its own row and the first card moves down by that row (± 1 px) at 390x664 and 360x740, 1280 keeps the first card top (± 1 px)', live=False)
def offline_saved_copy(h):
    for phone, size in PHONE_SIZES:
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            page.get_by_role('button', name='Skip').click()
            page.wait_for_selector('.location-bar-settled')
            page.wait_for_timeout(300)
            online = top(page)
            s.ctx.route(RESOURCES, lambda route: route.abort())
            page.reload()
            page.wait_for_selector('.found-line', timeout=15000)
            page.get_by_role('button', name='Skip').click()
            page.wait_for_selector('.location-bar-settled')
            page.wait_for_selector('.resource-item')
            page.wait_for_timeout(300)
            box = page.evaluate(FITS)
            assert box['text'].startswith('Offline · saved '), box
            assert 'within 15 mi' not in page.locator('body').inner_text()
            fits_the_slot(box, size)
            # B3d: on a phone the line takes its own row under the view row (B4 made this exact).
            moved_by_the_row(phone, online, top(page), page.evaluate(SLOT_ROW), size)


@check('B3b offline, the map shows one plain line over it, and it is gone once back online', live=False)
def offline_map(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            assert page.locator('.map-offline').count() == 0
            s.ctx.set_offline(True)
            if phone:
                # B3d: there is no map on the list side, so no line; the Map side has it.
                page.wait_for_selector('.found-line', timeout=3000)
                assert page.locator('.map-offline').count() == 0
                page.get_by_role('button', name='Map', exact=True).tap()
            page.wait_for_selector('.map-offline', timeout=3000)
            assert page.locator('.map-offline').count() == 1
            assert page.locator('.map-offline').inner_text().strip() == BASE_MAP_LINE
            # Over the map, not beside it.
            line, mini = rect(page, '.map-offline'), rect(page, '.phone-map' if phone else '.minimap')
            assert mini['left'] - 1 <= line['left'] and line['right'] <= mini['right'] + 1, (line, mini)
            assert mini['top'] - 1 <= line['top'] and line['bottom'] <= mini['bottom'] + 1, (line, mini)
            # The pins under it stay tappable: the line takes no taps.
            assert page.evaluate("getComputedStyle(document.querySelector('.map-offline')).pointerEvents") == 'none'
            s.ctx.set_offline(False)
            page.wait_for_function("!document.querySelector('.map-offline')", timeout=3000)
            if phone:
                page.get_by_role('button', name='List', exact=True).tap()
            assert 'found' in page.locator('.found-count').inner_text()


@check('B3b on Community, offline, the offline notice shows with role=status, and it goes when back online', live=False)
def offline_community(h):
    with h.session(fixture=True, clock=CLOCK, events=[], posts=[]) as s:
        page = s.open()
        page.locator('.bottom-nav button', has_text='Community').tap()
        page.wait_for_selector('.events-wrap')
        page.wait_for_timeout(400)
        assert page.locator('.find-column > .list-notice').count() == 0
        s.ctx.set_offline(True)
        page.wait_for_selector('.find-column > .list-notice', timeout=3000)
        notice = page.locator('.find-column > .list-notice')
        assert notice.get_attribute('role') == 'status'
        assert notice.inner_text().startswith('Offline · '), notice.inner_text()
        s.ctx.set_offline(False)
        page.wait_for_function("!document.querySelector('.find-column > .list-notice')", timeout=3000)


@check('B3b with a clock installed before load and the context set offline after, the line ends "just now", and 3 hours on it reads "3 hours ago" with no input', live=False)
def offline_clock(h):
    with h.session(fixture=True, running_clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        s.ctx.set_offline(True)
        page.wait_for_selector('.found-line', timeout=3000)
        text = page.locator('.found-line').inner_text().strip()
        assert text.startswith('Offline · list loaded') and 'just now' in text, text
        page.clock.fast_forward('03:00:00')
        page.wait_for_function("document.querySelector('.found-line').textContent.includes('3 hours ago')", timeout=5000)
        text = page.locator('.found-line').inner_text().strip()
        assert text.startswith('Offline · list loaded 3 hours ago'), text


@check('B3b back online, Retry sends a new /api/resources request and the count returns', live=False)
def offline_retry(h):
    with h.session(fixture=True, clock=CLOCK) as s:
        page = s.open()
        asked = []
        page.on('request', lambda r: asked.append(r.url) if RESOURCES.search(r.url) else None)
        s.ctx.set_offline(True)
        fail = lambda route: route.abort()
        s.ctx.route(RESOURCES, fail)
        page.wait_for_selector('.found-line', timeout=3000)
        page.get_by_role('button', name='Retry').click()
        page.wait_for_timeout(500)
        assert len(asked) == 1, asked
        assert page.locator('.found-line').count() == 1
        s.ctx.set_offline(False)
        s.ctx.unroute(RESOURCES, fail)
        page.get_by_role('button', name='Retry').click()
        page.wait_for_function("!document.querySelector('.found-line')", timeout=5000)
        assert len(asked) == 2, asked
        assert page.locator('.found-count').inner_text().strip() == '267 found'


# ---------------------------------------------------------------- B3e
# Offline start after one visit. The rules (which files a page names, what is
# a stray) are unit-tested (client/src/serviceWorker.test.js). Here a real
# worker stores a real build, the HTTP cache is cleared and the network is cut.
# The stand-in (e2e/serve.js) plays the failing files and the second release,
# because a worker's own requests can't be reached by a Playwright route.

CACHED = """async () => { const out = [];
  for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname);
  return out.sort(); }"""
SAVED_PAGE = """async () => { const r = await caches.match('/index.html'); if (!r) return null;
  return {text: await r.text(), cacheControl: r.headers.get('cache-control')}; }"""
CRISIS = """() => [...document.querySelectorAll('.crisis-line')].map(a => a.getAttribute('href'))"""


def build_files():
    """The page's script and stylesheet and the ZIP table, as the local build names them."""
    import json
    from harness import ROOT
    html = (ROOT / 'client' / 'build' / 'index.html').read_text()
    script = re.search(r'src="(/static/js/main\.[^"]+\.js)"', html).group(1)
    sheet = re.search(r'href="(/static/css/main\.[^"]+\.css)"', html).group(1)
    files = json.loads((ROOT / 'client' / 'build' / 'asset-manifest.json').read_text())['files']
    table = next(v for k, v in files.items() if k.startswith('kc-zips') and v.endswith('.js'))
    return script, sheet, table


def as_release_b(path):
    """The name e2e/serve.js gives a file in its second release."""
    return re.sub(r'([0-9a-f]{8})(\.chunk\.js|\.js|\.css)$', r'\1b\2', path)


def release(which):
    import urllib.request
    from harness import BASE_URL
    urllib.request.urlopen(BASE_URL + '/__e2e/release?as=' + which).read()


def answer(path, how):
    from checks.a4 import stand_in
    stand_in(path, how)


def visit(s, path='/'):
    """Load the page and wait until the worker controls it: it has installed, and every file is stored."""
    page = s.open(path)
    page.wait_for_function('navigator.serviceWorker && navigator.serviceWorker.controller', timeout=30000)
    return page


def network(s, on):
    """network(s, True) is online, network(s, False) offline. The throttled
    sessions have their own network emulation, which a plain
    ctx.set_offline() does not override: cut or restore it there too."""
    s.ctx.set_offline(not on)
    s.cdp.send('Network.enable')
    s.cdp.send('Network.emulateNetworkConditions', {
        'offline': not on, 'latency': 0, 'downloadThroughput': -1, 'uploadThroughput': -1})


def go_offline_and_reload(s, page):
    """Clear the HTTP cache (keeping site storage), cut the network, reload."""
    s.cdp.send('Network.enable')
    s.cdp.send('Network.clearBrowserCache')
    network(s, False)
    page.reload()
    page.wait_for_selector('.resource-item', timeout=15000)
    page.wait_for_selector('.found-line', timeout=5000)


def assert_started(page, what):
    """The app is running from the saved list, with B3b's line and the crisis numbers."""
    line = page.locator('.found-line').inner_text().strip()
    assert line.startswith('Offline · saved '), (what, line)
    assert nall(page) == 267, (what, ncards(page))
    assert page.evaluate(CRISIS) == ['tel:988', 'tel:211', 'tel:8164744599'], (what, page.evaluate(CRISIS))


def wait_for(page, test, what, seconds=20):
    """Poll `test()` (Python; page.wait_for_function does not wait for an async
    function, and the cache can only be read asynchronously)."""
    import time
    end = time.time() + seconds
    while time.time() < end:
        if test():
            return
        page.wait_for_timeout(200)
    raise AssertionError('timed out waiting for ' + what)


def saved_page_names(page, name):
    saved = page.evaluate(SAVED_PAGE)
    return bool(saved) and name in saved['text']


@check('B3e after one online visit, with the HTTP cache cleared and the network off, a reload starts the app from the saved list with the crisis numbers; a ZIP still sets the origin; a page load with the same files changes nothing', live=False)
def offline_start(h):
    script, sheet, table = build_files()
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, viewport=size, clock=CLOCK) as s:
            page = visit(s)
            kept = page.evaluate(CACHED)
            for need in (script, sheet, table, '/index.html', '/asset-manifest.json'):
                assert need in kept, (need, kept)
            # A second online load names the same files: the stored page is left alone.
            page.reload()
            page.wait_for_selector('.resource-item')
            page.wait_for_timeout(1500)
            saved = page.evaluate(SAVED_PAGE)
            assert saved and saved['cacheControl'] == 'no-cache', 'the page was swapped though it names the same files: %s' % saved
            go_offline_and_reload(s, page)
            assert_started(page, size)
            set_zip(page, '64102')
            assert 'Near 64102' in page.locator('.location-bar-settled').inner_text()


@check('B3e with the ZIP table answering 404, the worker still becomes active and the same offline reload starts the app with the crisis numbers', live=False)
def offline_start_without_the_table(h):
    script, sheet, table = build_files()
    answer(table, '404')
    try:
        with h.session(clock=CLOCK) as s:
            page = visit(s)
            kept = page.evaluate(CACHED)
            assert table not in kept and script in kept and sheet in kept, kept
            go_offline_and_reload(s, page)
            assert_started(page, 'no table')
    finally:
        answer(table, 'file')


@check('B3e when a file of the page fails (its stylesheet answers 404) the worker does not install and stores nothing; the next visit, with the file back, does', live=False)
def install_needs_the_page_files(h):
    script, sheet, table = build_files()
    answer(sheet, '404')
    try:
        with h.session(clock=CLOCK) as s:
            page = s.open()
            page.wait_for_timeout(4000)
            reg = page.evaluate("""async () => { const r = await navigator.serviceWorker.getRegistration();
              return r ? {active: !!r.active} : null; }""")
            assert not reg or not reg['active'], reg
            assert page.evaluate("!navigator.serviceWorker.controller")
            assert '/index.html' not in page.evaluate(CACHED)
            answer(sheet, 'file')
            page.reload()
            page.wait_for_function('navigator.serviceWorker && navigator.serviceWorker.controller', timeout=30000)
            assert sheet in page.evaluate(CACHED)
    finally:
        answer(sheet, 'file')


@check('B3e across a release: B whose script fails leaves A starting offline; B in full is swapped in, B starts offline, and no file only an older build named is kept', live=False)
def release_swap(h):
    script, sheet, table = build_files()
    b_script, b_sheet = as_release_b(script), as_release_b(sheet)
    stray = '/static/js/main.00000000.js'
    release('a')
    try:
        with h.session(clock=CLOCK) as s:
            page = visit(s)
            page.evaluate("""async (path) => { const c = await caches.open('kc-shell-v2');
              await c.put(path, new Response('// an older build', {headers: {'Content-Type': 'application/javascript'}})); }""", stray)
            assert stray in page.evaluate(CACHED)

            # B's page arrives and its script does not: the visitor is left with A.
            release('b')
            answer(b_script, '404')
            page.goto(BASE_URL + '/')
            page.wait_for_timeout(2500)
            saved = page.evaluate(SAVED_PAGE)
            assert script in saved['text'] and b_script not in saved['text'], 'the page was swapped though its script failed'
            assert b_script not in page.evaluate(CACHED)
            go_offline_and_reload(s, page)
            assert_started(page, 'A after a failed B')
            assert page.evaluate("document.querySelector('script[src*=\"/static/js/main.\"]').getAttribute('src')") == script

            # B in full: it is stored, then swapped in.
            network(s, True)
            answer(b_script, 'file')
            page.goto(BASE_URL + '/')
            wait_for(page, lambda: saved_page_names(page, b_script), 'the swap to B')
            # The strays are dropped after the page is put, so wait for that too.
            wait_for(page, lambda: stray not in page.evaluate(CACHED), 'the older build\'s file to go')
            kept = page.evaluate(CACHED)
            assert b_script in kept and b_sheet in kept, kept
            assert stray not in kept, 'a file only an older build named was kept: %s' % kept
            assert script in kept, 'the build being replaced should stay for a tab that still runs it: %s' % kept
            go_offline_and_reload(s, page)
            assert_started(page, 'B')
            assert page.evaluate("document.querySelector('script[src*=\"/static/js/main.\"]').getAttribute('src')") == b_script
    finally:
        release('a')
        answer(b_script, 'file')


# ---------------------------------------------------------------- B3i
# A page load that never answers. The rules and the timing are unit-tested
# against the worker's fetch handler (client/src/serviceWorker.test.js). Here
# a real worker, after one full visit, meets a server that holds or delays the
# page (e2e/serve.js: /__e2e/answer?path=/&as=hold or delay:<ms>).

def away(page):
    """Leave the page for a plain file of the same site, so the old document is gone
    and the worker and its cache can still be read (about:blank has neither)."""
    page.goto(BASE_URL + '/robots.txt')


def commit_after(page, path='/', timeout=30000):
    """Seconds until the page's own response arrives; the old document is gone first."""
    import time
    away(page)
    start = time.time()
    page.goto(BASE_URL + path, wait_until='commit', timeout=timeout)
    return time.time() - start


@check('B3i with the page\'s own request and the list\'s never answered, the crisis numbers show at about 4 s and the saved list within 10 s ("Still loading · saved"); nothing from a copy before 4 s', live=False)
def page_never_answers(h):
    import time
    with h.session(clock=CLOCK) as s:
        page = visit(s)
        held = hold(s, RESOURCES)
        answer('/', 'hold')
        try:
            away(page)
            start = time.time()
            nav = page.goto(BASE_URL + '/', wait_until='commit', timeout=30000)
            shown = time.time() - start
            assert shown >= 3.5, 'the saved page came after only %.1f s' % shown
            page.wait_for_selector('.crisis-line', timeout=10000)
            crisis = time.time() - start
            assert page.evaluate(CRISIS) == ['tel:988', 'tel:211', 'tel:8164744599']
            page.wait_for_selector('.found-line', timeout=10000)
            listed = time.time() - start
            line = page.locator('.found-line').inner_text().strip()
            assert line.startswith('Still loading · saved '), line
            assert nall(page) == 267, ncards(page)
            assert listed <= 10, 'the saved list took %.1f s' % listed
            print('B3i page held, list held: saved page at %.1f s, crisis numbers at %.1f s, saved list at %.1f s' % (shown, crisis, listed))
        finally:
            answer('/', 'file')


@check('B3i the page answered after 1 s: the new page is used; after 6 s: the saved one shows (at about 4 s) and the next load has the new one', live=False)
def page_answers_late(h):
    script, sheet, table = build_files()
    b_script = as_release_b(script)
    release('a')
    try:
        # After 1 s.
        with h.session(clock=CLOCK) as s:
            page = visit(s)
            release('b')
            answer('/', 'delay:1000')
            took = commit_after(page)
            page.wait_for_selector('.resource-item', timeout=15000)
            src = page.evaluate("document.querySelector('script[src*=\"/static/js/main.\"]').getAttribute('src')")
            assert src == b_script, (src, took)
            assert 0.9 <= took < 3.5, took
        release('a')
        answer('/', 'file')
        # After 6 s.
        with h.session(clock=CLOCK) as s:
            page = visit(s)
            release('b')
            answer('/', 'delay:6000')
            took = commit_after(page)
            assert 3.5 <= took < 6, 'the saved page came after %.1f s' % took
            page.wait_for_selector('.resource-item', timeout=15000)
            src = page.evaluate("document.querySelector('script[src*=\"/static/js/main.\"]').getAttribute('src')")
            assert src == script, (src, took)
            print('B3i page answered after 6 s: the saved page came at %.1f s' % took)
            # The late answer is swapped in for the next visit.
            wait_for(page, lambda: saved_page_names(page, b_script), 'the swap to B')
            answer('/', 'file')
            go_offline_and_reload(s, page)
            assert_started(page, 'B after the late answer')
            src = page.evaluate("document.querySelector('script[src*=\"/static/js/main.\"]').getAttribute('src')")
            assert src == b_script, src
    finally:
        release('a')
        answer('/', 'file')


@check('B3i nothing is answered from a copy for /admin, for a saved page missing a file, or with no saved page: all wait for the network (no response in 6.5 s)', live=False)
def no_copy_without_a_whole_page(h):
    from playwright.sync_api import TimeoutError as Timeout
    script, sheet, table = build_files()
    with h.session(clock=CLOCK) as s:
        page = visit(s)
        answer('/', 'hold')
        answer('/admin', 'hold')
        try:
            def waits(path):
                away(page)
                try:
                    page.goto(BASE_URL + path, wait_until='commit', timeout=6500)
                except Timeout:
                    away(page)     # drops the navigation that is still waiting
                    return True
                return False
            assert waits('/admin'), '/admin was answered from the copy'
            assert page.evaluate(CACHED).count('/index.html') == 1
            page.evaluate("""async (path) => { await (await caches.open('kc-shell-v2')).delete(path); }""", script)
            assert waits('/'), 'a saved page without its script was answered'
            page.evaluate("""async () => { await (await caches.open('kc-shell-v2')).delete('/index.html'); }""")
            assert waits('/'), 'a page was answered with no saved page'
        finally:
            answer('/', 'file')
            answer('/admin', 'file')


# ---------------------------------------------------------------------------
# B3c: the "Open now" switch. The rules and the words are unit-tested
# (client/src/openNow.test.js); these check the look, the taps, the clock
# moving, and where the cards stand.

MON_0829 = '2026-12-14T14:29:00+00:00'    # Monday 08:29 in Kansas City
MON_1000 = CLOCK                           # Monday 10:00
SUN_2200 = '2026-12-21T04:00:00+00:00'    # Sunday 22:00 (the 20th)

OPEN_SWITCH = "button.chip-switch"
BADGE = ".badge-open, .badge-closing, .badge-closed, .badge-check"
TOPS = """(n) => [...document.querySelectorAll('.resource-item')].slice(0, n)
  .map(e => [e.querySelector('h3').textContent, Math.round(e.getBoundingClientRect().top * 10) / 10])"""
NAMES = "() => [...document.querySelectorAll('.resource-item h3')].map(h => h.textContent)"
COLOURS = """(e) => { const s = getComputedStyle(e);
  return {border: s.borderTopColor, text: s.color, background: s.backgroundColor, height: e.getBoundingClientRect().height}; }"""


def switch(page):
    return page.locator(OPEN_SWITCH)


def skip(page):
    page.get_by_role('button', name='Skip').click()
    page.wait_for_selector('.location-bar-settled')
    page.wait_for_timeout(300)


@check('B3c the switch is 44 px tall at 390, 375, 360 and 1280, first before All, adds no height to the head, and is grey until on', live=False)
def open_now_switch_look(h):
    heads = {}
    for phone, size in ((True, (390, 664)), (True, (375, 667)), (True, (360, 640)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            skip(page)
            assert page.locator('.find-controls .chip').first.inner_text().strip() == 'Open now'
            assert page.locator('.find-controls .chip').nth(1).inner_text().strip() == 'All'
            box = rect(page, OPEN_SWITCH)
            assert abs(box['height'] - 44) <= 0.5, (size, box)
            assert switch(page).get_attribute('aria-pressed') == 'false'
            # Off: the Food chip's own border and text colours; on: the filled All chip's background.
            food = chip(page, 'Food').evaluate(COLOURS)
            off = switch(page).evaluate(COLOURS)
            assert off['border'] == food['border'] and off['text'] == food['text'], (off, food)
            assert off['background'] == food['background'], (off, food)
            assert page.evaluate("getComputedStyle(document.querySelector('.chip-switch')).borderRadius") == '8px'
            with_it = rect(page, '.find-head' if phone else '.find-controls')['height']
            switch(page).click()
            page.wait_for_timeout(250)
            assert switch(page).get_attribute('aria-pressed') == 'true'
            on = switch(page).evaluate(COLOURS)
            all_chip = chip(page, 'All').evaluate(COLOURS)
            assert on['background'] == all_chip['background'], (on, all_chip)
            assert on['background'] != off['background']
            # The clock goes at 360 px, where the first row has no width to spare.
            assert page.evaluate("getComputedStyle(document.querySelector('.chip-switch svg')).display !== 'none'") == (size[0] > 360)
            # The same head with the switch taken away.
            page.add_style_tag(content='.chip-switch{display:none !important}')
            page.wait_for_timeout(100)
            without = rect(page, '.find-head' if phone else '.find-controls')['height']
            assert abs(with_it - without) <= 1, (size, with_it, without)
            heads[size] = (round(with_it), round(without))
    print('B3c head height with the switch / without it: ' + str(heads))


@check('B3c with the time fixed, Food + "Open now" shows only Food cards, and the tap sends category open_now', live=False)
def open_now_with_food(h):
    food = {r['name'] for r in fixture() if r['type'] == 'food'}
    with h.session(fixture=True, clock=MON_1000, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        chip(page, 'Food').click()
        switch(page).click()
        page.wait_for_timeout(300)
        show_all(page)
        names = page.evaluate(NAMES)
        assert names and set(names) <= food, [n for n in names if n not in food]
        assert count(page).endswith('open now'), count(page)
        s.flush_usage()
        sent = [e for e in s.events('category') if e.get('label') == 'open_now']
        assert len(sent) == 1, s.events('category')
        # Typed words send only the search.
        switch(page).click()
        chip(page, 'All').click()
        page.locator('.search-input').fill('food open now')
        page.wait_for_timeout(1800)
        s.flush_usage()
        assert len([e for e in s.events('category') if e.get('label') == 'open_now']) == 1
        assert [e for e in s.events('search') if e.get('label') == 'food open now'][-1].get('n') == 123


@check('B3c at Sun 22:00 the list starts with the 17 phone lines, then the call-first heading, and ends with the closed button; typed words do the same', live=False)
def open_now_at_night(h):
    with h.session(fixture=True, clock=SUN_2200, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        switch(page).click()
        page.wait_for_timeout(300)
        first = page.evaluate("document.querySelector('.resource-list').firstElementChild.textContent")
        assert first == 'Call or text — no walk-in location (17)', first
        assert count(page) == '17 open now', count(page)
        assert 'Nothing listed as open right now.' not in page.inner_text('body')
        heads = page.evaluate("[...document.querySelectorAll('.list-group-head')].map(e => e.textContent)")
        assert heads[1].startswith('Check first: may be open, or by appointment ('), heads
        last = page.locator('.resource-list > button').last
        assert re.match(r'^Show \d+ closed places$', last.inner_text()), last.inner_text()
        for name in ('Relentless Pursuit Outreach and Recovery Drop-In Center', 'Sheffield Place'):
            assert card(page, name).locator('a[href^="tel:"]').count() == 1, name
        # Typing it is the same list.
        switch(page).click()
        search(page, 'food')
        show_all(page)
        food_all = page.evaluate(NAMES)
        assert len(food_all) == 123
        search(page, 'food open now')
        assert switch(page).get_attribute('aria-pressed') == 'true'
        show_all(page)
        typed = page.evaluate(NAMES)
        switch(page).click()
        assert page.locator('.search-input').input_value() == 'food'
        page.wait_for_timeout(300)
        show_all(page)
        assert page.evaluate(NAMES) == food_all
        search(page, '')
        switch(page).click()
        search(page, 'food')
        show_all(page)
        assert page.evaluate(NAMES) == typed


def five_places():
    swope = next(r for r in fixture() if r['id'] == 35)

    def place(i, name, hours):
        return {**swope, 'id': 900 + i, 'name': name, 'organization': name, 'type': 'food', 'hours': hours,
                'slug': f'b3c-{i}', 'services': 'Meals', 'description': '', 'eligibility': ''}
    return [place(1, 'Early Door', 'Mon-Fri 6am-6pm'), swope, place(3, 'Late Door', 'Mon-Fri 6am-6pm'),
            place(4, 'Saturday Door', 'Sat 9am-1pm'), place(5, 'Night Door', 'Mon-Fri 6am-8pm')]


@check('B3c a place that opens waits behind "1 more": every card stays put, the count keeps its slot, a tap shows it', live=False)
def open_now_one_more(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, resources=five_places(), viewport=size, running_clock=MON_0829) as s:
            page = s.open()
            skip(page)
            switch(page).click()
            page.wait_for_timeout(300)
            before = page.evaluate(TOPS, 10)
            assert 'Swope Health' not in [n for n, _ in before]
            assert count(page) == '3 open now', count(page)
            slot = rect(page, '.found-count')
            page.clock.fast_forward('02:00')
            page.wait_for_function("document.querySelector('.found-count button')", timeout=5000)
            more = page.locator('.found-count button')
            assert more.inner_text().strip() == '1 more', more.inner_text()
            assert more.get_attribute('aria-label') == '1 more open'
            assert page.evaluate(TOPS, 10) == before
            after = rect(page, '.found-count')
            assert abs(after['top'] - slot['top']) <= 1 and abs(after['height'] - slot['height']) <= 1, (slot, after)
            assert after['height'] >= 0 and rect(page, '.found-count button')['height'] >= 0
            more.click()
            page.wait_for_timeout(250)
            assert 'Swope Health' in page.evaluate(NAMES)
            assert count(page) == '4 open now', count(page)
            assert page.evaluate("document.activeElement.className") .startswith('found-count')


@check('B3c with the switch on, a tap on a Call and the page hidden and shown again 10 minutes later: same cards, same order, same scrollTop', live=False)
def open_now_stays_put(h):
    with h.session(fixture=True, running_clock=MON_1000, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        switch(page).click()
        page.wait_for_timeout(300)
        show_all(page)
        scroller = "document.querySelector('.find-column')"
        page.evaluate(f"{scroller}.scrollTop = 700")
        page.wait_for_function(f"{scroller}.scrollTop === 700")
        page.wait_for_timeout(200)
        names = page.evaluate(NAMES)
        before = page.evaluate(TOPS, 40)
        page.locator('.resource-item').nth(2).locator('a[href^="tel:"]').first.evaluate(
            "e => e.addEventListener('click', ev => ev.preventDefault(), {once: true})")
        page.locator('.resource-item').nth(2).locator('a[href^="tel:"]').first.click(force=True)
        page.evaluate("Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'}); document.dispatchEvent(new Event('visibilitychange'))")
        page.clock.fast_forward('10:00')
        page.evaluate("Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'visible'}); document.dispatchEvent(new Event('visibilitychange'))")
        page.wait_for_timeout(400)
        assert page.evaluate(NAMES) == names
        assert page.evaluate(f"{scroller}.scrollTop") == 700
        moved = [(a[0], a[1], b[1]) for a, b in zip(before, page.evaluate(TOPS, 40)) if abs(a[1] - b[1]) > 1]
        assert not moved, moved


# ---------------------------------------------------------------------------
# B3f: the order with no location, and the row for "the 3 closest are closed".
# The rules are unit-tested (client/src/order.test.js); these check the cards
# a phone shows, the row's height and where it ends, the tap, and the clock.

TUE_1830 = '2026-12-16T00:30:00+00:00'    # Tuesday 18:30 in Kansas City (the 15th)
STATUS = "() => [...document.querySelectorAll('.resource-item')].map(e => e.querySelector('.badge-row .badge').textContent)"
NAV_AND_FIRST = """() => { const c = document.querySelector('.resource-item');
  const nav = document.querySelector('.bottom-nav');
  return {name: c.querySelector('h3').getBoundingClientRect().bottom, nav: nav ? nav.getBoundingClientRect().top : null,
          badge: c.querySelector('.badge-row .badge').getBoundingClientRect().bottom}; }"""


@check('B3f with no location at Mon 10:00 the first cards read open, none closed above an open one; at Sun 22:00 the first closed card is the one that opens first in the morning', live=False)
def order_with_no_location(h):
    with h.session(phone=True, fixture=True, clock=MON_1000, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        show_all(page)
        status = page.evaluate(STATUS)
        placed = page.evaluate("""() => { const out = [];
          for (const el of document.querySelector('.resource-list').children) {
            if (el.matches('.list-group-head:not(.group-fold-head):not(.more-places)')) break;
            if (el.classList.contains('resource-item')) out.push(el.querySelector('.badge-row .badge').textContent); }
          return out; }""")
        assert re.match(r'^(Open|Closing soon|Hotline 24/7)', placed[0]), placed[:5]
        shut = [i for i, t in enumerate(placed) if t.startswith('Closed') and 'Hotline 24/7' not in t]
        opened = [i for i, t in enumerate(placed) if re.match(r'^(Open|Closing soon|Hotline 24/7)', t)]
        assert shut and opened and max(opened) < min(shut), (max(opened), min(shut))
        assert count(page) == '267 found' and len(status) == 267
    with h.session(phone=True, fixture=True, clock=SUN_2200, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        show_all(page)
        status = page.evaluate(STATUS)
        # The call-first places stand before the closed ones; the first closed
        # one opens on Monday morning, not on a Saturday.
        shut = [t for t in status if t.startswith('Closed') and 'Hotline 24/7' not in t]
        assert shut, status[:5]
        assert re.search(r'opens (Mon )?\d', shut[0]), shut[:3]
        assert status.index(shut[0]) > 0
        assert not page.locator('.closest-closed').count()


@check('B3f after ZIP 64127 the cards are in distance order, with no row at Mon 10:00', live=False)
def order_with_a_zip(h):
    with h.session(phone=True, fixture=True, clock=MON_1000, viewport=(390, 664)) as s:
        page = s.open()
        set_zip(page, '64127')
        show_all(page)
        miles = page.evaluate("""() => [...document.querySelectorAll('.resource-item .distance:not(.distance-unknown)')]
          .map(e => parseFloat(e.textContent.replace('< 0.1', '0')))""")
        assert len(miles) > 40 and miles == sorted(miles), miles[:12]
        assert page.locator('.closest-closed').count() == 0


@check('B3f at Tue 18:30 with ZIP 64127 the row is the list\'s first element, at most 48 px tall, over a first card, at 390x664 and 360x640', live=False)
def closest_row_fits(h):
    got = {}
    for size in ((390, 664), (360, 640)):
        with h.session(phone=True, fixture=True, clock=TUE_1830, viewport=size) as s:
            page = s.open()
            set_zip(page, '64127')
            row = page.locator('.closest-closed')
            assert row.count() == 1
            assert page.evaluate("document.querySelector('.resource-list').firstElementChild.className") == 'closest-closed'
            assert ' '.join(row.inner_text().split()) == 'The 3 closest are closed. Show open now', row.inner_text()
            box = rect(page, '.closest-closed')
            assert box['height'] <= 48, (size, box)
            btn = rect(page, '.closest-closed button')
            assert btn['height'] >= 44 and btn['width'] >= 44, (size, btn)
            assert btn['right'] <= size[0], (size, btn)
            # The text and the button stand on one line, and nothing is cut off.
            assert page.evaluate("""() => { const r = document.querySelector('.closest-closed');
              return r.scrollWidth <= r.clientWidth + 1; }""")
            # The row costs the first card its own height and a margin, no more.
            first = rect(page, '.resource-item')
            assert first['top'] - box['bottom'] <= 12, (size, box, first)
            # Whether the first card's name ends above the nav is B4's: today no
            # card clears the nav at 390x664 (Q0), row or not. B4c repeats this.
            where = page.evaluate(NAV_AND_FIRST)
            got[size] = (round(box['height']), round(first['top'] - box['bottom']), round(where['name']), round(where['nav']))
    print('B3f row height, gap to the first card, first card name bottom, nav top: ' + str(got))


@check('B3f a tap on "Show open now" turns the switch on, puts focus on it, removes the row and brings an open card to the top; Back to off brings the row again', live=False)
def closest_row_tap(h):
    with h.session(phone=True, fixture=True, clock=TUE_1830, viewport=(390, 664)) as s:
        page = s.open()
        set_zip(page, '64127')
        assert switch(page).get_attribute('aria-pressed') == 'false'
        before = page.evaluate(STATUS)[:3]
        assert all(t.startswith('Closed') for t in before), before
        page.get_by_role('button', name='Show open now').click()
        page.wait_for_timeout(300)
        assert switch(page).get_attribute('aria-pressed') == 'true'
        assert page.evaluate("document.activeElement.className").startswith('chip chip-switch')
        assert page.locator('.closest-closed').count() == 0
        first = page.evaluate(STATUS)[0]
        assert re.match(r'^(Open|Closing soon|Hotline 24/7)', first), first
        assert count(page).endswith('open now'), count(page)
        switch(page).click()
        page.wait_for_timeout(300)
        assert page.locator('.closest-closed').count() == 1


@check('B3f with the clock moving a place from open to closed (and others), no card and no row moves until a filter does', live=False)
def order_stays_put_on_the_tick(h):
    with h.session(phone=True, fixture=True, running_clock='2026-12-14T17:29:00+00:00', viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        show_all(page)
        before = page.evaluate(TOPS, 30)
        names = page.evaluate(NAMES)
        # Past 11:30 and noon: places that were open close, badges change, cards stay.
        page.clock.fast_forward('01:30')
        page.wait_for_timeout(400)
        assert page.evaluate(NAMES) == names
        moved = [(a[0], a[1], b[1]) for a, b in zip(before, page.evaluate(TOPS, 30)) if abs(a[1] - b[1]) > 1]
        assert not moved, moved
        # A filter works the order out again with the time as it is.
        chip(page, 'Food').click()
        chip(page, 'All').click()
        page.wait_for_timeout(300)
        show_all(page)
        after = page.evaluate(NAMES)
        assert sorted(after) == sorted(names) and after != names


# ---------------------------------------------------------------------------
# B3g: the line at night. The rules are unit-tested (client/src/night.test.js);
# these check the line's height and where it stands, the tap, the keyboard, its
# colours, and the clock. Whether it ends above the nav at the study's phone
# sizes is B4's and B4c's: the head above it is rebuilt there (Q0), so this
# run prints where it ends and asserts only what it can hold.

SUN_0300 = '2026-12-20T09:00:00+00:00'    # Sunday 03:00 (the 20th)
NIGHT_SIZES = ((390, 664), (375, 667), (360, 640), (320, 568))
NIGHT = '.resource-list > .night-line'
NIGHT_BOX = """() => { const l = document.querySelector('.resource-list > .night-line');
  const nav = document.querySelector('.bottom-nav');
  const r = l.getBoundingClientRect();
  return {tag: l.tagName, top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height,
    nav: nav ? nav.getBoundingClientRect().top : null, docW: document.documentElement.scrollWidth,
    first: document.querySelector('.resource-list').firstElementChild === l, inner: window.innerWidth,
    clipped: l.scrollWidth > l.clientWidth + 1, text: l.textContent.replace(/\\s+/g, ' ').trim()}; }"""


def night_text(page):
    return ' '.join(page.locator(NIGHT).inner_text().split())


@check('B3g at Sun 22:00 and Sun 03:00 the list\'s first element is the line "(19)", 48 px tall at 390, 375, 360 and 320 px with nothing sideways or cut', live=False)
def night_line_first_and_fits(h):
    got = {}
    for clock in (SUN_2200, SUN_0300):
        for size in NIGHT_SIZES:
            if clock == SUN_0300 and size != (390, 664):
                continue
            with h.session(phone=True, fixture=True, clock=clock, viewport=size) as s:
                page = s.open()
                skip(page)
                box = page.evaluate(NIGHT_BOX)
                assert box['first'], (clock, size)
                assert box['tag'] == 'BUTTON'
                assert box['text'] == 'No walk-in place is listed as open now. See who to call now (19)', box['text']
                assert 47 <= box['height'] <= 49, (size, box)
                assert box['left'] >= 0 and box['right'] <= size[0] and box['docW'] <= size[0], (size, box)
                assert not box['clipped'], (size, box)
                assert page.locator(NIGHT).get_attribute('aria-expanded') == 'false'
                first = rect(page, '.resource-item')
                assert 0 <= first['top'] - box['bottom'] <= 12, (size, box, first)
                got[(clock[11:16], size)] = (round(box['height']), round(box['bottom']), round(box['nav']) if box['nav'] else None)
    print('B3g line height, bottom, nav top: ' + str(got))


@check('B3g a tap opens 2 + 17 cards right under the line, the line does not move, the phone-only group drops 19, no card twice; a second tap closes it', live=False)
def night_line_opens(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, clock=SUN_2200, viewport=size) as s:
            page = s.open()
            skip(page)
            show_all(page)
            names_before = page.evaluate(NAMES)
            head = page.evaluate("""() => { const h = [...document.querySelectorAll('.list-group-head')]
              .find(e => /^Call or text/.test(e.textContent)); return h.textContent; }""")
            # The tap may scroll the page to the line; measure from the list's own top.
            mine = "() => { const l = document.querySelector('.night-line').getBoundingClientRect(); return [l.top - document.querySelector('.resource-list').getBoundingClientRect().top, l.height]; }"
            before = page.evaluate(mine)
            page.locator(NIGHT).click()
            page.wait_for_timeout(250)
            after = page.evaluate(mine)
            assert abs(after[0] - before[0]) <= 1 and abs(after[1] - before[1]) <= 1, (before, after)
            assert page.locator(NIGHT).get_attribute('aria-expanded') == 'true'
            opened = page.evaluate("""() => { const r = document.querySelector('#night-cards');
              return {under: document.querySelector('.night-line').nextElementSibling === r,
                heads: [...r.querySelectorAll('h2')].map(e => e.textContent),
                names: [...r.querySelectorAll('h3')].map(e => e.textContent),
                status: [...r.querySelectorAll('.resource-item')].map(e => e.querySelector('.badge-row .badge').textContent)}; }""")
            assert opened['under']
            assert opened['heads'] == ['For a bed tonight, call first', 'Answering now'], opened['heads']
            assert len(opened['names']) == 19, len(opened['names'])
            assert opened['names'][:2] == ['Hotline for the Homeless', 'Project 10/20 Cold Weather Shelter'], opened['names'][:3]
            assert opened['names'][2].startswith('988') and opened['names'][3] == 'United Way 211', opened['names'][2:4]
            assert 'Hope House' in opened['names']
            assert all(re.match(r'^(Open 24/7|Hotline 24/7)$', t) for t in opened['status'][2:]), opened['status']
            names = page.evaluate(NAMES)
            assert len(names) == len(names_before) and len(set(names)) == len(names)
            now_head = page.evaluate("""() => [...document.querySelectorAll('.list-group-head')]
              .find(e => /^Call or text/.test(e.textContent)).textContent""")
            was, now = (int(re.search(r'\((\d+)\)', t).group(1)) for t in (head, now_head))
            assert now == was - 19, (head, now_head)
            assert page.evaluate("document.documentElement.scrollWidth") <= size[0]
            page.locator(NIGHT).click()
            page.wait_for_timeout(250)
            assert page.locator('#night-cards').count() == 0
            assert page.evaluate(NAMES) == names_before


@check('B3g with the keyboard: the line takes focus, Enter and Space open and close it, focus stays on it', live=False)
def night_line_keyboard(h):
    with h.session(phone=False, fixture=True, clock=SUN_2200, viewport=(1280, 800)) as s:
        page = s.open()
        skip(page)
        page.locator(NIGHT).focus()
        page.keyboard.press('Enter')
        page.wait_for_timeout(200)
        assert page.locator(NIGHT).get_attribute('aria-expanded') == 'true'
        assert page.evaluate("document.activeElement.className") == 'night-line'
        page.keyboard.press('Space')
        page.wait_for_timeout(200)
        assert page.locator(NIGHT).get_attribute('aria-expanded') == 'false'
        assert page.evaluate("document.activeElement.className") == 'night-line'
        # Its name is the words on screen.
        assert page.get_by_role('button', name='No walk-in place is listed as open now. See who to call now (19)').count() == 1


@check('B3g "See who to call now" computes a heavier weight and a different colour than the sentence before it', live=False)
def night_line_action_stands_out(h):
    with h.session(phone=True, fixture=True, clock=SUN_2200, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        got = page.evaluate("""() => { const a = document.querySelector('.night-action'), b = document.querySelector('.night-sentence');
          const sa = getComputedStyle(a), sb = getComputedStyle(b);
          return {a: [sa.fontWeight, sa.color, sa.fontSize], b: [sb.fontWeight, sb.color, sb.fontSize], text: a.textContent}; }""")
        assert int(got['a'][0]) > int(got['b'][0]) and got['a'][1] != got['b'][1], got
        assert got['text'] == 'See who to call now (19)'
        print('B3g action vs sentence weight, colour, size: ' + str(got))


@check('B3g with a radius the line names it: 48 px at 360 and wider, at most 64 at 320; Veterans and 25 mi is one sentence at most 50 px at 375x667 and 360x640', live=False)
def night_line_with_a_radius(h):
    got = {}
    for size in ((375, 667), (360, 640), (320, 568)):
        with h.session(phone=True, fixture=True, clock=SUN_2200, viewport=size) as s:
            page = s.open()
            set_zip(page, '64127')
            set_radius(page, 25)
            page.wait_for_timeout(300)
            box = page.evaluate(NIGHT_BOX)
            assert box['first'] and box['tag'] == 'BUTTON', box
            assert box['text'] == 'No walk-in place listed open within 25 mi. See who to call now (19)', box['text']
            assert box['height'] <= (64.5 if size[0] <= 320 else 49), (size, box)
            assert box['docW'] <= size[0] and not box['clipped'], (size, box)
            got[('all', size)] = round(box['height'])
            chip(page, 'Veterans').click()
            page.wait_for_timeout(300)
            box = page.evaluate(NIGHT_BOX)
            assert box['text'] == 'No Veterans place listed open within 25 mi.', box['text']
            assert box['tag'] == 'P'
            assert box['height'] <= 50, (size, box)
            assert box['docW'] <= size[0], (size, box)
            got[('veterans', size)] = round(box['height'])
    print('B3g line height with a radius: ' + str(got))


@check('B3g the line stands aside under Crisis and Shelter, and with no filter at Mon 10:00; with Food at Sun 22:00 it has no button', live=False)
def night_line_where_it_is_not(h):
    with h.session(phone=True, fixture=True, clock=SUN_2200, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        assert page.locator(NIGHT).count() == 1
        for name in ('Crisis', 'Shelter'):
            chip(page, name).click()
            page.wait_for_timeout(250)
            assert page.locator('.night-line').count() == 0, name
        chip(page, 'Food').click()
        page.wait_for_timeout(250)
        assert night_text(page) == 'No Food place is listed as open now.'
        assert page.locator('.night-line button, button.night-line').count() == 0
    with h.session(phone=True, fixture=True, clock=MON_1000, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        assert page.locator('.night-line').count() == 0


@check('B3g at Mon 10:00 with ZIP 64127 and Veterans, 5 mi shows "No Veterans place listed open within 5 mi." and 10 mi removes it; at Sun 22:00 the ZIP leaves the line first', live=False)
def night_line_follows_the_radius(h):
    with h.session(phone=True, fixture=True, clock=MON_1000, viewport=(390, 664)) as s:
        page = s.open()
        set_zip(page, '64127')
        assert page.locator('.night-line').count() == 0
        chip(page, 'Veterans').click()
        set_radius(page, 5)
        page.wait_for_timeout(300)
        assert night_text(page) == 'No Veterans place listed open within 5 mi.', night_text(page)
        set_radius(page, 10)
        page.wait_for_timeout(300)
        assert page.locator('.night-line').count() == 0
    with h.session(phone=True, fixture=True, clock=SUN_2200, viewport=(390, 664)) as s:
        page = s.open()
        set_zip(page, '64127')
        assert page.evaluate("document.querySelector('.resource-list').firstElementChild.className") == 'night-line'
        assert night_text(page) == 'No walk-in place listed open within 10 mi. See who to call now (19)'


def night_places():
    """Two walk-in places that open at 8:30 and one that never does, and a phone line, so the line shows at 08:29."""
    swope = next(r for r in fixture() if r['id'] == 35)

    def place(i, name, hours, **extra):
        return {**swope, 'id': 900 + i, 'name': name, 'organization': name, 'type': 'food', 'hours': hours,
                'slug': f'b3g-{i}', 'services': 'Meals', 'description': '', 'eligibility': '', **extra}
    return [place(1, 'Early Door', 'Mon-Fri 8:30am-6pm'), place(2, 'Late Door', 'Mon-Fri 8:30am-6pm'),
            place(3, 'Saturday Door', 'Sat 9am-1pm'),
            place(4, 'Night Line', '24/7', address='Phone only', latitude=None, longitude=None, zip_code='')]


@check('B3g at Mon 08:29 the line shows; at 08:31 it reads "Places have opened. Update the list" with every card where it was; a tap works the order out again', live=False)
def night_line_places_opened(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, resources=night_places(), viewport=size, running_clock=MON_0829) as s:
            page = s.open()
            skip(page)
            assert night_text(page) == 'No walk-in place is listed as open now. See who to call now (1)', night_text(page)
            before = page.evaluate(TOPS, 10)
            box = rect(page, NIGHT)
            page.clock.fast_forward('02:00')
            page.wait_for_function("document.querySelector('.night-line .night-action').textContent === 'Update the list'", timeout=5000)
            assert night_text(page) == 'Places have opened. Update the list', night_text(page)
            assert page.evaluate(TOPS, 10) == before
            after = rect(page, NIGHT)
            assert abs(after['top'] - box['top']) <= 1 and abs(after['height'] - box['height']) <= 1, (box, after)
            assert after['height'] >= 44
            page.locator(NIGHT).click()
            page.wait_for_timeout(300)
            assert page.locator('.night-line').count() == 0
            assert page.evaluate(NAMES)[:2] == ['Early Door', 'Late Door']
            assert page.evaluate("document.activeElement.className").startswith('resource-list')


# ---------------------------------------------------------------------------
# B3h: one call for a bed. Under Shelter the list starts with one row of two
# phone links. The rules are unit-tested (client/src/bed.test.js); these check
# the page: where the row stands, its size at four widths, real taps, and the
# order with B3a's and B3c's sentences under it.

SUN_2027_2200 = '2027-01-11T04:00:00+00:00'   # Sunday 2027-01-10 22:00 in Kansas City
# On a phone (B3d) the list stands in its own box, `.phone-list`; the head is above it.
UNDER_HEAD = """() => { const col = document.querySelector('.find-column');
  const list = col.querySelector(':scope > .phone-list') || col;
  return [...list.children].filter(e => !e.classList.contains('find-head')).map(e => e.className.split(' ')[0] || e.tagName); }"""
BED_BOX = """() => { const row = document.querySelector('.bed-row');
  const nav = document.querySelector('.bottom-nav');
  const r = row.getBoundingClientRect();
  const links = [...row.querySelectorAll('a')].map(a => {
    const b = a.getBoundingClientRect(), label = a.querySelector('.bed-label'), pre = a.querySelector('.bed-prefix');
    return {href: a.getAttribute('href'), top: b.top, bottom: b.bottom, left: b.left, right: b.right, height: b.height,
      clipped: a.scrollWidth > a.clientWidth + 1 || label.scrollWidth > label.clientWidth + 1,
      prefixWidth: pre ? pre.getBoundingClientRect().width : null,
      text: a.textContent.replace(/\\s+/g, ' ').trim()};
  });
  return {top: r.top, bottom: r.bottom, height: r.height, nav: nav ? nav.getBoundingClientRect().top : null,
    docW: document.documentElement.scrollWidth, links}; }"""


def bed_first(page):
    """True when the row is the first thing under the head."""
    return page.evaluate(UNDER_HEAD)[0] == 'bed-row'


@check('B3h with Shelter at Mon 10:00 and Sun 22:00 the first thing under the head is the row, its links tel:8164744599 and tel:211, and no night line; All, Food and Crisis have no row', live=False)
def bed_row_first(h):
    for clock in (MON_1000, SUN_2200):
        with h.session(phone=True, fixture=True, clock=clock, viewport=(390, 664)) as s:
            page = s.open()
            skip(page)
            for name in ('All', 'Food', 'Crisis'):
                chip(page, name).click()
                page.wait_for_timeout(200)
                assert page.locator('.bed-row').count() == 0, (clock, name)
            chip(page, 'Shelter').click()
            page.wait_for_timeout(300)
            assert bed_first(page), page.evaluate(UNDER_HEAD)
            box = page.evaluate(BED_BOX)
            assert [l['href'] for l in box['links']] == ['tel:8164744599', 'tel:211'], box
            assert [l['text'] for l in box['links']] == ['For a bed: Homeless hotline (816) 474-4599', 'No answer? 24/7 211'], box
            assert page.locator('.night-line').count() == 0, clock
            # The numbers are text on the page, readable off a library computer.
            assert '(816) 474-4599' in page.locator('.bed-row').inner_text()
            chip(page, 'Food').click()
            page.wait_for_timeout(200)
            assert page.locator('.bed-row').count() == 0


@check('B3h the row is one 44 px row at 390, 375, 360 and 320 px with no text cut and nothing sideways, "For a bed: " out of sight under 360, and at 390x664 it stands above the nav once the list is scrolled to it', live=False)
def bed_row_fits(h):
    got = {}
    for size in NIGHT_SIZES:
        with h.session(phone=True, fixture=True, clock=MON_1000, viewport=size) as s:
            page = s.open()
            skip(page)
            without = page.evaluate("document.querySelector('.resource-item').getBoundingClientRect().top")
            chip(page, 'Shelter').click()
            page.wait_for_timeout(300)
            box = page.evaluate(BED_BOX)
            assert 42 <= box['height'] <= 46, (size, box)
            for link in box['links']:
                assert 42 <= link['height'] <= 46, (size, link)
                assert not link['clipped'], (size, link)
                assert link['left'] >= 0 and link['right'] <= size[0], (size, link)
            assert box['docW'] <= size[0], (size, box)
            left, right = box['links']
            assert left['right'] <= right['left'], (size, box)
            if size[0] >= 360:
                assert left['prefixWidth'] > 20, (size, left)
            else:
                assert left['prefixWidth'] <= 1, (size, left)
                # Out of sight, not out of the page: the link is still named in full.
                assert left['text'] == 'For a bed: Homeless hotline (816) 474-4599', left
            first = page.evaluate("document.querySelector('.resource-item').getBoundingClientRect().top")
            assert 0 <= (first - without) - box['height'] <= 8, (size, without, first, box)
            reach = ''
            if size == (390, 664):
                # Where the head puts it before B4 is under the nav (see the report);
                # the list scrolls to it, and there it stands clear.
                page.evaluate("document.querySelector('.bed-row').scrollIntoView({block: 'center'})")
                page.wait_for_timeout(200)
                scrolled = page.evaluate(BED_BOX)
                assert scrolled['bottom'] <= scrolled['nav'], scrolled
                reach = (round(box['top']), round(box['bottom']), round(box['nav']))
            got[size] = (round(box['height']), round(without), round(first), reach)
    print('B3h row height, first card top without and with the row, (row top, bottom, nav top at 390x664): ' + str(got))


@check('B3h a tap on each link sends call with its own id (60, 71)', live=False)
def bed_row_taps(h):
    with h.session(phone=True, fixture=True, clock=MON_1000, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        chip(page, 'Shelter').click()
        page.wait_for_timeout(300)
        for i in range(2):
            page.locator('.bed-row a').nth(i).evaluate(
                "e => e.addEventListener('click', ev => ev.preventDefault(), {once: true})")
        page.locator('.bed-row a').nth(0).tap()
        page.locator('.bed-row a').nth(1).tap()
        s.flush_usage()
        labels = [e['label'] for e in s.events('call')]
        assert labels == ['60', '71'], labels


@check('B3h with id 60 taken out of the response only the 211 link shows and it takes the whole row; with 60 and 71 out there is no row', live=False)
def bed_row_missing_records(h):
    rows = fixture()
    for ids, expect in (({60}, ['tel:211']), ({71}, ['tel:8164744599']), ({60, 71}, [])):
        kept = [r for r in rows if r['id'] not in ids]
        with h.session(phone=True, resources=kept, clock=MON_1000, viewport=(390, 664)) as s:
            page = s.open()
            skip(page)
            chip(page, 'Shelter').click()
            page.wait_for_timeout(300)
            assert [a.get_attribute('href') for a in page.locator('.bed-row a').all()] == expect, ids
            if len(expect) == 1:
                box = page.evaluate(BED_BOX)
                width = box['links'][0]['right'] - box['links'][0]['left']
                assert width >= 390 - 28 - 2, (ids, box)
                assert not box['links'][0]['clipped'], box
            if not expect:
                assert page.locator('.bed-row').count() == 0
                assert page.evaluate(UNDER_HEAD)[0] != 'bed-row'


@check('B3h with ZIP 66062, Shelter and 10 mi the order is the row, "No shelter listed within 10 mi." with its button, then the phone-only entries; with Shelter and "Open now" at Sun 2027-01-10 22:00 it is the row, "Nothing listed as open right now.", then the call-first group', live=False)
def bed_row_order(h):
    with h.session(phone=True, fixture=True, clock=MON_1000, viewport=(390, 664)) as s:
        page = s.open()
        set_zip(page, '66062')
        chip(page, 'Shelter').click()
        page.wait_for_timeout(300)
        under = page.evaluate(UNDER_HEAD)
        assert under[:2] == ['bed-row', 'list-lead'], under
        lead = ' '.join(page.locator('.list-lead').inner_text().split())
        assert lead.startswith('No shelter listed within 10 mi.') and 'Show 18 within 25 mi' in lead, lead
        row, sentence, head = rect(page, '.bed-row'), rect(page, '.list-lead'), rect(page, '.list-group-head')
        assert row['bottom'] <= sentence['top'] + 0.5 and sentence['bottom'] <= head['top'] + 0.5, (row, sentence, head)
        assert 'call or text' in page.locator('.list-group-head').first.inner_text().lower()
    with h.session(phone=True, fixture=True, clock=SUN_2027_2200, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        chip(page, 'Shelter').click()
        switch(page).click()
        page.wait_for_timeout(300)
        assert page.evaluate(UNDER_HEAD)[:2] == ['bed-row', 'resource-list']
        kids = page.evaluate("""() => [...document.querySelector('.resource-list').children].slice(0, 2)
          .map(e => e.textContent.replace(/\\s+/g, ' ').trim())""")
        assert kids[0] == 'Nothing listed as open right now.', kids
        assert kids[1].startswith('Check first: may be open, or by appointment ('), kids
        row, sentence = rect(page, '.bed-row'), rect(page, '.open-none')
        assert row['bottom'] <= sentence['top'] + 0.5, (row, sentence)
