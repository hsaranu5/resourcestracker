"""C5a: the list draws 40 places at a time. The rules are unit-tested
(client/src/listWindow.test.js, where the IntersectionObserver is a stand-in);
here the browser's own observer, scrollers, pins and clock are used."""
import os
from statistics import median
from harness import check, nall, rect, show_all
from checks.b3 import MON_1000, SUN_2200, chip, count, skip, switch

# The places with an address: the list's own cards, up to the first group
# heading unless the groups stand folded between the 40th and the 41st (C5c).
# The night line's cards, and a folded group's, stand in a box of their own.
PLACED = """() => { const out = [];
  for (const el of document.querySelector('.resource-list').children) {
    if (el.matches('.list-group-head:not(.group-fold-head):not(.more-places)')) break;
    if (el.classList.contains('resource-item')) out.push(el.querySelector('h3').textContent); }
  return out; }"""
NAMES = "() => [...document.querySelectorAll('.resource-item h3')].map(h => h.textContent)"
COLUMN, LIST = '.find-column', '.resource-list'
LAST_OF_ALL = "document.querySelectorAll('.show-more').length"


def placed(page):
    return page.evaluate(PLACED)


def scroll_top(page, scroller):
    return page.evaluate("(s) => document.querySelector(s).scrollTop", scroller)


def scroll_to(page, scroller, y):
    page.evaluate("([s, y]) => { document.querySelector(s).scrollTop = y; }", [scroller, y])


def hold_button(page, scroller, below):
    """Scroll until the button's top is `below` px under the scroller's visible bottom."""
    page.evaluate("""([s, below]) => { const box = document.querySelector(s);
      const gap = document.querySelector('.show-more').getBoundingClientRect().top - box.getBoundingClientRect().bottom;
      box.scrollTop += gap - below; }""", [scroller, below])


def grows_to_the_end(page, scroller):
    """Scroll down the way a finger does, in steps, and note every count on the way."""
    seen = [len(placed(page))]
    for _ in range(400):
        if not page.evaluate(LAST_OF_ALL):
            break
        page.evaluate("(s) => { document.querySelector(s).scrollTop += 900; }", scroller)
        page.wait_for_timeout(40)
        n = len(placed(page))
        if n != seen[-1]:
            seen.append(n)
    assert page.evaluate(LAST_OF_ALL) == 0, seen
    total = seen[-1]
    assert total > 120 and seen == list(range(seen[0], total, 40)) + [total], seen
    return seen


def loads_ahead(page, scroller):
    """700 px below the visible bottom nothing happens; 400 px below, the next 40 come within 500 ms."""
    before = len(placed(page))
    assert before == 40, before
    hold_button(page, scroller, 700)
    page.wait_for_timeout(500)
    assert len(placed(page)) == before, 'grew with the button 700 px away'
    hold_button(page, scroller, 400)
    page.wait_for_function(f"({PLACED})().length === {before + 40}", timeout=500)


@check('C5a at Mon 10:00 and Sun 22:00 at most 40 placed cards are drawn: cold, after clearing to All, after a ZIP, and with "Open now"; at night the line comes first, its 19 cards open whole and no card shows twice', live=False)
def forty_at_most(h):
    for clock in (MON_1000, SUN_2200):
        with h.session(fixture=True, clock=clock, viewport=(390, 664)) as s:
            page = s.open()
            assert len(placed(page)) == 40, (clock, len(placed(page)))
            skip(page)
            if clock == SUN_2200:
                assert 'night-line' in page.evaluate("document.querySelector('.resource-list').firstElementChild.className")
                page.locator('.resource-list > .night-line').click()
                page.wait_for_timeout(300)
                assert page.locator('#night-cards .resource-item').count() == 19
                assert len(placed(page)) == 40
                show_all(page)
                names = page.evaluate(NAMES)
                assert len(names) == 267 and len(set(names)) == 267, (len(names), len(set(names)))
            chip(page, 'Food').click()
            page.wait_for_timeout(300)
            assert 0 < len(placed(page)) <= 40
            chip(page, 'All').click()
            page.wait_for_timeout(300)
            assert len(placed(page)) == 40, (clock, len(placed(page)))
            page.get_by_role('button', name='Change').click()
            if page.locator('#zip-input').count() == 0:
                page.get_by_role('button', name='Enter a ZIP').click()
            page.locator('#zip-input').fill('64127')
            page.locator('#zip-input').press('Enter')
            page.wait_for_function("(document.querySelector('.location-bar-settled') || {textContent: ''}).textContent.includes('64127')")
            page.wait_for_timeout(300)
            assert len(placed(page)) == 40, (clock, len(placed(page)))
            switch(page).click()
            page.wait_for_timeout(300)
            assert len(placed(page)) <= 40, (clock, len(placed(page)))
            if clock == MON_1000:
                assert len(placed(page)) == 40, len(placed(page))


@check('C5a on a phone, scrolling down grows the list 40, 80, 120 … until every place is drawn and the button is gone; it loads while the button is still 400 px below', live=False)
def phone_scroll(h):
    with h.session(fixture=True, clock=MON_1000, viewport=(390, 664)) as s:
        page = s.open()
        assert page.locator('.show-more').inner_text() == 'Show 40 more places'
        loads_ahead(page, COLUMN)
        page.reload()
        page.wait_for_selector('.resource-item')
        page.wait_for_timeout(400)
        print('C5a placed cards while scrolling: ' + str(grows_to_the_end(page, COLUMN)))
        assert nall(page) == 267


@check('C5a the same at 1280x800 in the opening layout, after "Expand map" and after "Back to list"', live=False)
def desktop_scroll(h):
    with h.session(phone=False, fixture=True, clock=MON_1000, viewport=(1280, 800)) as s:
        page = s.open()
        for step, scroller in ((None, COLUMN), ('Expand map', LIST), ('Back to list', COLUMN)):
            if step:
                page.get_by_role('button', name=step).click()
                page.wait_for_timeout(500)
            loads_ahead(page, scroller)
            grows_to_the_end(page, scroller)
            scroll_to(page, scroller, 0)
            # Another question and back: 40 again for the next layout.
            chip(page, 'Food').click()
            page.wait_for_timeout(200)
            chip(page, 'All').click()
            page.wait_for_timeout(300)


@check('C5a without IntersectionObserver the button adds 40, and a keyboard goes on from the first new card', live=False)
def no_observer(h):
    with h.session(fixture=True, clock=MON_1000, viewport=(390, 664)) as s:
        s.ctx.add_init_script("delete window.IntersectionObserver;")
        page = s.open()
        assert page.evaluate("typeof window.IntersectionObserver") == 'undefined'
        first = placed(page)
        button = page.locator('.show-more')
        button.scroll_into_view_if_needed()
        page.wait_for_timeout(500)
        assert len(placed(page)) == 40
        assert button.bounding_box()['height'] >= 44 - 0.5, button.bounding_box()
        button.focus()
        page.keyboard.press('Enter')
        page.wait_for_timeout(300)
        now = placed(page)
        assert len(now) == 80 and now[:40] == first, len(now)
        assert page.evaluate("document.activeElement.closest('.resource-item').querySelector('h3').textContent") == now[40]


@check('C5a after scrolling to 200 cards, Food draws at most 40 from the top, with its first card in view', live=False)
def filter_goes_to_the_top(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, clock=MON_1000, viewport=size) as s:
            page = s.open()
            for _ in range(400):
                if len(placed(page)) >= 200:
                    break
                page.evaluate("(s) => { document.querySelector(s).scrollTop += 900; }", COLUMN)
                page.wait_for_timeout(40)
            assert len(placed(page)) >= 200 and scroll_top(page, COLUMN) > 5000
            # The chips are far above by now: pressed in the page, as a screen reader would.
            chip(page, 'Food').evaluate("e => e.click()")
            page.wait_for_timeout(300)
            assert 0 < len(placed(page)) <= 40, len(placed(page))
            assert scroll_top(page, COLUMN) == 0, scroll_top(page, COLUMN)
            first = rect(page, '.resource-item')
            assert 0 <= first['top'] < size[1], (size, first)


LATE_FIX = """Object.defineProperty(navigator, 'geolocation', {configurable: true, value: {
  getCurrentPosition: (ok) => setTimeout(() => ok({coords: {latitude: 39.0997, longitude: -94.5486, accuracy: 20}}), 5000) }});"""
TOPS = """() => [...document.querySelectorAll('.resource-item')]
  .map(e => [e.querySelector('h3').textContent, e.getBoundingClientRect().top])"""
LIST_AT = """() => { const c = document.querySelector('.find-column');
  return document.querySelector('.resource-list').getBoundingClientRect().top + c.scrollTop; }"""
MILES = """() => [...document.querySelectorAll('.resource-item .distance:not(.distance-unknown)')]
  .map(e => parseFloat(e.textContent.replace('< 0.1', '0')))"""


@check('C5a a location that answers after 5 s: scrolled meanwhile, no card moves and "Show nearest first" waits in the count slot for a tap; untouched, the list is sorted at once', live=False)
def late_location(h):
    nearest = None
    for scrolled in (False, True):
        for size in ((390, 664), (360, 640)) if scrolled else ((390, 664),):
            with h.session(fixture=True, clock=MON_1000, viewport=size) as s:
                s.ctx.add_init_script(LATE_FIX)
                page = s.open()
                page.evaluate("""() => { window.__offered = 0; new MutationObserver(() => {
                  if (/Show nearest first/.test(document.body.textContent)) window.__offered += 1; })
                  .observe(document.body, {childList: true, subtree: true, characterData: true}); }""")
                page.get_by_role('button', name='Use my location').tap()
                page.wait_for_timeout(500)
                if not scrolled:
                    page.wait_for_selector('.resource-item .distance', timeout=10000)
                    page.wait_for_timeout(300)
                    miles = page.evaluate(MILES)
                    assert len(miles) == 40 and miles == sorted(miles), miles[:8]
                    assert page.evaluate('window.__offered') == 0
                    nearest = placed(page)[0]
                    continue
                scroll_to(page, COLUMN, 600)
                page.wait_for_timeout(200)
                before, slot = page.evaluate(TOPS), rect(page, '.found-count')
                # Scroll anchoring hides a list pushed down by the row above it, so its place in the page is read too.
                list_at = page.evaluate(LIST_AT)
                offer = page.get_by_role('button', name='Show nearest first')
                offer.wait_for(timeout=10000)
                page.wait_for_timeout(300)
                after, held = page.evaluate(TOPS), rect(page, '.found-count')
                assert [n for n, _ in after] == [n for n, _ in before]
                moved = [(n, a, b) for (n, a), (_, b) in zip(before, after) if abs(a - b) > 1]
                assert not moved, (size, moved[:3])
                assert abs(page.evaluate(LIST_AT) - list_at) <= 1, (size, list_at, page.evaluate(LIST_AT))
                assert abs(held['top'] - slot['top']) <= 1 and abs(held['height'] - slot['height']) <= 1, (size, slot, held)
                # Whole, beside the switch and inside the screen.
                scroll_to(page, COLUMN, 0)
                page.wait_for_timeout(200)
                box, view = offer.bounding_box(), rect(page, '.view-switch')
                room = rect(page, '.found-count')
                assert box['x'] >= room['left'] - 1 and box['x'] + box['width'] <= room['right'] + 1, (size, box, room)
                assert box['x'] >= 0 and box['x'] + box['width'] <= size[0], (size, box)
                assert view is None or box['x'] + box['width'] <= view['left'] + 1 or box['x'] >= view['right'] - 1, (size, box, view)
                shot = os.environ.get('E2E_SHOT_DIR')
                if shot:
                    page.screenshot(path=os.path.join(shot, f'c5a-nearest-{size[0]}.png'))
                scroll_to(page, COLUMN, 600)
                page.wait_for_timeout(200)
                offer.evaluate("e => e.click()")
                page.wait_for_timeout(400)
                assert scroll_top(page, COLUMN) == 0, scroll_top(page, COLUMN)
                assert placed(page)[0] == nearest, (placed(page)[0], nearest)
                assert offer.count() == 0 and count(page).endswith('found'), count(page)


def longest(s, act):
    """The main thread's longest task in the 1.2 s after `act`, in ms, from
    Chromium's own trace. Not the Long Tasks API (window.__lt): it leaves out
    the tasks that only lay out and paint, and before C5a the longest one after
    a ZIP was such a task (70 ms, where the API said nothing)."""
    events, done = [], []

    def on_data(d):
        events.extend(d['value'])

    def on_done(_):
        done.append(True)
    s.cdp.on('Tracing.dataCollected', on_data)
    s.cdp.on('Tracing.tracingComplete', on_done)
    s.cdp.send('Tracing.start', {'transferMode': 'ReportEvents', 'traceConfig': {
        'includedCategories': ['toplevel', 'devtools.timeline', 'disabled-by-default-devtools.timeline']}})
    act()
    s.page.wait_for_timeout(1200)
    s.cdp.send('Tracing.end')
    for _ in range(200):
        if done:
            break
        s.page.wait_for_timeout(50)
    s.cdp.remove_listener('Tracing.dataCollected', on_data)
    s.cdp.remove_listener('Tracing.tracingComplete', on_done)
    main = {(e['pid'], e['tid']) for e in events
            if e.get('name') == 'thread_name' and e['args'].get('name') == 'CrRendererMain'}
    tasks = [e['dur'] / 1000 for e in events
             if e.get('name') == 'RunTask' and e.get('dur') and (e['pid'], e['tid']) in main]
    assert done and tasks, 'the trace holds no main-thread task'
    return round(max(tasks), 1)


@check('C5a at 4x CPU no task is longer than 50 ms (median of 5) on clearing to All and on a ZIP', live=False)
def no_long_task(h):
    cleared, zipped = [], []
    for _ in range(5):
        with h.session(fixture=True, clock=MON_1000, viewport=(390, 664), throttle=True) as s:
            page = s.open(settle=1.5)
            chip(page, 'Food').tap()
            page.wait_for_timeout(800)
            cleared.append(longest(s, lambda: chip(page, 'All').tap()))
            page.get_by_role('button', name='Enter a ZIP').tap()
            page.locator('#zip-input').fill('64127')
            page.wait_for_timeout(800)
            zipped.append(longest(s, lambda: page.locator('#zip-input').press('Enter')))
            assert page.locator('.location-bar-settled').count() == 1
    print(f'C5a longest task, ms, 5 runs: to All {cleared}, ZIP {zipped}')
    assert median(cleared) <= 50 and median(zipped) <= 50, (cleared, zipped)


KEY_TIMES = """() => { window.__keys = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) {
  if (/^(keydown|keypress|beforeinput|input|keyup)$/.test(e.name)) window.__keys.push({name: e.name, t: e.startTime, d: e.duration}); } })
  .observe({type: 'event', durationThreshold: 16}); }"""


@check('C5a at 4x CPU each letter of "shelter" is on screen within 100 ms of its key (median of 5)', live=False)
def typing(h):
    runs = []
    for _ in range(5):
        with h.session(fixture=True, clock=MON_1000, viewport=(390, 664), throttle=True) as s:
            page = s.open(settle=1.5)
            page.locator('.search-input').tap()
            page.wait_for_timeout(500)
            page.evaluate(KEY_TIMES)
            each = []
            for letter in 'shelter':
                start = page.evaluate('window.__keys.length')
                page.keyboard.press(letter)
                page.wait_for_timeout(500)
                each.append(page.evaluate("(n) => Math.max(0, ...window.__keys.slice(n).map(e => e.d))", start))
            runs.append(each)
            assert page.locator('.search-input').input_value() == 'shelter'
    worst = [median(r[i] for r in runs) for i in range(7)]
    print(f'C5a key to paint, ms, median of 5 for each letter of "shelter": {worst} (all runs {runs})')
    assert max(worst) < 100, worst


@check('C5a at 1280x800 a tap on the pin of a place past the 40th, not in the page before, brings its card into view', live=False)
def far_pin(h):
    with h.session(phone=False, fixture=True, clock=MON_1000, viewport=(1280, 800)) as s:
        page = s.open()
        page.wait_for_selector('.minimap .leaflet-marker-icon')
        page.wait_for_timeout(500)
        drawn = page.evaluate(NAMES)
        # A pin for one place, the topmost thing at its own middle, whose card isn't drawn.
        pin = page.evaluate("""(drawn) => { for (const e of document.querySelectorAll('.minimap .leaflet-marker-icon')) {
            const name = e.getAttribute('title') || '', r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
            const top = document.elementFromPoint(x, y);
            if (/^\\d+ places/.test(name) || drawn.includes(name) || !top || top.closest('.leaflet-marker-icon') !== e) continue;
            return {name, x, y}; } return null; }""", drawn)
        assert pin, 'no pin of an undrawn place can be tapped'
        assert pin['name'] not in drawn
        page.mouse.click(pin['x'], pin['y'])
        page.wait_for_function("(n) => [...document.querySelectorAll('.resource-item h3')].some(h => h.textContent === n)", arg=pin['name'], timeout=3000)
        page.wait_for_timeout(2500)
        where = page.evaluate("""(n) => { const c = [...document.querySelectorAll('.resource-item')].find(e => e.querySelector('h3').textContent === n);
          const r = c.getBoundingClientRect(), b = document.querySelector('.find-column').getBoundingClientRect();
          return {top: r.top, bottom: r.bottom, from: b.top, to: b.bottom, i: [...document.querySelectorAll('.resource-item')].indexOf(c)}; }""", pin['name'])
        # With the 40 around it drawn, not every one before it (C5b).
        assert page.evaluate("document.querySelectorAll('.resource-item').length") <= 41, where
        assert where['top'] >= where['from'] - 1 and where['bottom'] <= where['to'] + 1, (pin, where)
        print(f"C5a far pin: {pin['name']}, card {where['i'] + 1}")
