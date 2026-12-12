"""B3: the list under the filters. B3a: the count and its screen-reader line,
the empty state and its wider-radius offer, the outside-the-area state, Enter
in the search box, and the Events chips. The rules are unit-tested
(client/src/empty.test.js); these check layout, focus and real taps."""
import os
import re
from harness import check, rect, set_zip, FIXTURE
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


def pill(page, mi):
    return page.locator('.find-controls .radius-pill', has_text=re.compile(rf'^{mi} mi$'))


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
            pill(page, 5).click()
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
            assert 'radius-active' in pill(page, 10).get_attribute('class')
            assert count(page) == full, (count(page), full)
            assert page.locator('.list-lead').count() == 0
            assert 'Distances from 64127' in page.locator('.location-bar-settled').inner_text()
            # Radius 1 and a search that matches only farther away.
            pill(page, 1).click()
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
            assert 'radius-active' in pill(page, 10).get_attribute('class')
            assert page.locator('.resource-item').count() == 1
            assert 'onservancy' in page.locator('.resource-item h3').inner_text()
            assert page.locator('.list-lead').count() == 0
            # With no match at 25 mi only Clear filters shows.
            pill(page, 1).click()
            page.locator('.search-input').fill('edgerton')
            page.wait_for_timeout(300)
            assert page.evaluate(LEAD_BUTTONS) == ['Clear filters']


@check('B3a closest matches stand under the wider-radius offer: offer, "Closest matches:", then the cards', live=False)
def offer_then_closest(h):
    with h.session(fixture=True, clock=CLOCK) as s:
        page = s.open()
        set_zip(page, '64127')
        pill(page, 1).click()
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


@check('B3b offline after load: "Offline · list loaded" in the count slot with role=status, within two lines, and the first card where it was (± 1 px) at 360 and 1280, asking, skipped and with a ZIP', live=False)
def offline_line(h):
    got = {}
    for phone, size in ((True, (360, 640)), (False, (1280, 800))):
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
                assert abs(after - before) <= 1, (size, state, before, after)
                assert abs(rect(page, '.radius-row')['height'] - row) <= 1, (size, state)
                # The count is gone while the line stands, not left beside it.
                assert 'found' not in page.locator('.found-count').inner_text()
                got[(size[0], state)] = (before, after, box['lineH'])
    print('B3b first card top before and after going offline, and the line height: ' + str(got))


@check('B3b with a saved copy and /api/resources failing on load: "Offline · saved" in the same slot, the same first card top (± 1 px) at 360 and 1280', live=False)
def offline_saved_copy(h):
    for phone, size in ((True, (360, 640)), (False, (1280, 800))):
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
            assert abs(top(page) - online) <= 1, (size, online, top(page))


@check('B3b offline, the map shows one plain line over it, and it is gone once back online', live=False)
def offline_map(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            assert page.locator('.map-offline').count() == 0
            s.ctx.set_offline(True)
            page.wait_for_selector('.map-offline', timeout=3000)
            assert page.locator('.map-offline').count() == 1
            assert page.locator('.map-offline').inner_text().strip() == BASE_MAP_LINE
            # Over the map, not beside it.
            line, mini = rect(page, '.map-offline'), rect(page, '.minimap')
            assert mini['left'] - 1 <= line['left'] and line['right'] <= mini['right'] + 1, (line, mini)
            assert mini['top'] - 1 <= line['top'] and line['bottom'] <= mini['bottom'] + 1, (line, mini)
            # The pins under it stay tappable: the line takes no taps.
            assert page.evaluate("getComputedStyle(document.querySelector('.map-offline')).pointerEvents") == 'none'
            s.ctx.set_offline(False)
            page.wait_for_function("!document.querySelector('.map-offline')", timeout=3000)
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
