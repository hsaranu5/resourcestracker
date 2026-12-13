"""C4c: the list's own bar in the bottom nav's place on narrow screens. When it
shows, what it holds and where the focus goes are unit-tested
(client/src/listBar.test.js); these check sizes, the cards above it, and real
scrolling. C1's phone step (c1.py) goes through the bar too."""
from harness import check, pause, rect
from checks.b3 import skip, MON_1000
from checks.b3d import half, SIDEWAYS
from checks.c1 import scroll_to

COLUMN = '.find-column'
TOP = "document.querySelector('.find-column').scrollTop"
BAR = """() => { const bar = document.querySelector('.list-bar'); if (!bar) return null;
  const b = bar.getBoundingClientRect();
  return {top: b.top, bottom: b.bottom, height: b.height, nav: getComputedStyle(document.querySelector('.bottom-nav')).display,
    buttons: [...bar.querySelectorAll('button')].map(e => { const r = e.getBoundingClientRect();
      return {text: e.innerText.trim(), name: e.getAttribute('aria-label'), top: r.top, left: r.left, right: r.right, height: r.height,
        cut: e.scrollWidth > e.clientWidth + 1}; })}; }"""
FOCUS = "() => { const e = document.activeElement; return e.className + ' | ' + e.textContent.trim(); }"
# The first card that stands whole below the column's top: its badge row and tick.
FIRST_WHOLE = """() => { const top = document.querySelector('.find-column').getBoundingClientRect().top;
  const cards = [...document.querySelectorAll('.resource-item')];
  return cards.findIndex(c => c.getBoundingClientRect().top >= top && c.querySelector('input[type=checkbox]')); }"""


def deep(page, top=3000):
    scroll_to(page, COLUMN, top)
    page.wait_for_selector('.list-bar')
    pause(page, 0.2)


def texts(page):
    return [b['text'] for b in page.evaluate(BAR)['buttons']]


def tick(page, count):
    page.evaluate("(n) => [...document.querySelectorAll('.resource-item input[type=checkbox]')].slice(0, n).forEach(e => e.click())", count)
    pause(page, 0.3)


@check('C4c at 390x664 scrolled to 3000 the bar holds "Search & filters" and "Map" in the nav\'s place and at its height; a tap on the first puts the head and the nav back within 100 ms, focus on the search row', live=False)
def bar_for_nav(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        assert page.locator('.list-bar').count() == 0
        assert 'Take list' in page.locator('.view-row').inner_text()
        nav = rect(page, '.bottom-nav')
        deep(page)
        bar = page.evaluate(BAR)
        assert [b['text'] for b in bar['buttons']] == ['Search & filters', 'Map'], bar
        assert bar['nav'] == 'none', bar
        assert abs(bar['top'] - nav['top']) <= 1 and abs(bar['bottom'] - nav['bottom']) <= 1, (bar, nav)
        # Timed in the page, at full speed: the check is on the page, not on the tap's way there.
        s.cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
        took = page.evaluate("""() => new Promise((done) => { const t = performance.now();
          [...document.querySelectorAll('.list-bar button')][0].click();
          const seen = () => { const c = document.querySelector('.find-column').getBoundingClientRect();
            const head = document.querySelector('.find-head').getBoundingClientRect();
            const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
            if (head.top >= c.top - 1 && head.bottom < nav.top && nav.height > 0 && nav.bottom <= innerHeight + 1 && !document.querySelector('.list-bar')) done(performance.now() - t);
            else if (performance.now() - t > 3000) done(null); else requestAnimationFrame(seen); };
          seen(); })""")
        assert took is not None and took <= 100, took
        assert page.evaluate(FOCUS).startswith('search-row'), page.evaluate(FOCUS)
        print(f'C4c head and nav back {round(took)} ms after "Search & filters"')


@check('C4c ticks: at the top no bar, the badge above the nav and "Take 1" in the view row; at 400 the bar reads "Take 1" and doesn\'t cover the ticked card\'s badge; two ticks read "Take 2"', live=False)
def ticks(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        tick(page, 1)
        pause(page, 0.4)
        assert page.locator('.list-bar').count() == 0
        assert page.evaluate(TOP) == 0
        badge = rect(page, '.resource-item .badge-row')
        assert badge['bottom'] <= rect(page, '.bottom-nav')['top'], badge
        assert 'Take 1' in page.locator('.view-row').inner_text()
        tick(page, 1)

        deep(page, 400)
        n = page.evaluate(FIRST_WHOLE)
        page.locator('.resource-item').nth(n).locator('input[type=checkbox]').evaluate('e => e.click()')
        pause(page, 0.3)
        assert texts(page) == ['Search & filters', 'Map', 'Take 1'], texts(page)
        badge = page.locator('.resource-item').nth(n).locator('.badge-row').bounding_box()
        assert badge['y'] + badge['height'] <= page.evaluate(BAR)['top'], badge
        page.locator('.resource-item').nth(n + 1).locator('input[type=checkbox]').evaluate('e => e.click()')
        pause(page, 0.3)
        bar = page.evaluate(BAR)
        assert bar['buttons'][2]['text'] == 'Take 2' and bar['buttons'][2]['name'] == 'Take 2 with me', bar


@check('C4c the bar\'s "Map" opens the Map side with no bar and focus on the switch\'s Map; List comes back to 3000 with the bar, and the nav is never painted on the way', live=False)
def map_and_back(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=MON_1000) as s:
        page = s.open()
        skip(page)
        deep(page)
        page.locator('.list-bar button', has_text='Map').tap()
        page.wait_for_selector('.phone-map .leaflet-container')
        pause(page, 0.8)
        assert page.locator('.list-bar').count() == 0
        assert page.locator('.bottom-nav').is_visible()
        assert page.evaluate(FOCUS).startswith('view-half') and page.evaluate(FOCUS).endswith('| Map'), page.evaluate(FOCUS)
        # Every frame after the list is back: which of the two stands at the foot.
        page.evaluate("""() => { window.__foot = []; const look = () => {
          if (document.querySelector('.phone-list').getBoundingClientRect().height)
            window.__foot.push(document.querySelector('.list-bar') ? 'bar' : 'nav');
          if (window.__foot.length < 20) requestAnimationFrame(look); }; requestAnimationFrame(look); }""")
        half(page, 'List').tap()
        page.wait_for_selector('.list-bar')
        pause(page, 0.8)
        assert abs(page.evaluate(TOP) - 3000) <= 5, page.evaluate(TOP)
        foot = page.evaluate('window.__foot')
        assert foot and set(foot) == {'bar'}, foot


@check('C4c the takeaway opened from the bar closes back onto its button, the list where it was', live=False)
def takeaway(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        tick(page, 2)
        deep(page)
        page.locator('.list-bar button', has_text='Take 2').tap()
        page.wait_for_selector('.takeaway')
        # Printing hides the page beneath and its scroll with it.
        page.emulate_media(media='print')
        pause(page, 0.3)
        page.emulate_media(media='screen')
        pause(page, 0.3)
        page.keyboard.press('Escape')
        page.wait_for_selector('.takeaway', state='detached')
        pause(page, 0.3)
        assert abs(page.evaluate(TOP) - 3000) <= 5
        at = page.evaluate("() => [document.activeElement.getAttribute('aria-label'), Boolean(document.activeElement.closest('.list-bar'))]")
        assert at == ['Take 2 with me', True], at


@check('C4c with 12 ticked the three buttons share one row, uncut and at least 44 px tall, at 320x568, 360x560, 390x664, 667x375, 844x390 and 820x1180, the page never sideways; scrolled to the end the last card is whole above the bar', live=False)
def sizes(h):
    for size in ((320, 568), (360, 560), (390, 664), (667, 375), (844, 390), (820, 1180)):
        with h.session(phone=True, fixture=True, viewport=size, clock=MON_1000) as s:
            page = s.open()
            skip(page)
            nav = rect(page, '.bottom-nav')
            tick(page, 12)
            deep(page)
            bar = page.evaluate(BAR)
            assert [b['text'] for b in bar['buttons']] == ['Search & filters', 'Map', 'Take 12'], (size, bar)
            assert len({round(b['top']) for b in bar['buttons']}) == 1, (size, bar)
            for b in bar['buttons']:
                assert b['height'] >= 43.5 and not b['cut'] and b['left'] >= 0 and b['right'] <= size[0], (size, b)
            if nav and nav['height']:
                assert abs(bar['height'] - nav['height']) <= 1, (size, bar, nav)
            wide = page.evaluate(SIDEWAYS)
            assert wide['page'] <= 0 and wide['column'] <= 0, (size, wide)
            strip = rect(page, '.crisis-strip')
            shows = bar['top'] - strip['bottom']
            if size == (360, 560):
                assert shows >= 350, shows
            for _ in range(60):
                done = page.evaluate("""() => { const c = document.querySelector('.find-column'); c.scrollTop = c.scrollHeight;
                  return ![...document.querySelectorAll('.phone-list button')].some(b => /^Show \\d+ more place/.test(b.textContent.trim())); }""")
                pause(page, 0.15)
                if done:
                    break
            assert done, size
            page.evaluate("() => { const c = document.querySelector('.find-column'); c.scrollTop = c.scrollHeight; }")
            pause(page, 0.3)
            last = page.evaluate("() => [...document.querySelectorAll('.resource-item')].pop().getBoundingClientRect().bottom")
            assert last <= page.evaluate(BAR)['top'], (size, last)
            print(f"C4c at {size[0]}x{size[1]}: bar {round(bar['height'])} px, {round(shows)} px of list above it")


@check('C4c with print media the bar is not drawn', live=False)
def printed(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        deep(page)
        page.emulate_media(media='print')
        assert page.evaluate("getComputedStyle(document.querySelector('.list-bar')).display") == 'none'
