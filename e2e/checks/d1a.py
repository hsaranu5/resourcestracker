"""D1a: Back, Forward and the close buttons for sheets. The rules are
unit-tested against jsdom's history (client/src/historySheet.test.js); these
use the real Back and Forward of a browser. Every page is opened from
about:blank, so "leaves the page" shows as a url of about:blank. The sheet is
gone only once popstate has arrived (closing goes through history.back()), so
each step waits for that instead of a fixed time."""
import re
from harness import check
from checks.b3 import skip, MON_1000
from checks.b3d import to_map, FREE_PIN, half, COLUMN_SCROLL

VIEW_SIZE = (390, 664)
STATE = "JSON.stringify(history.state)"
# A sheet entry holds the layer's name and nothing else: no id, name or category.
ONLY_A_LAYER = re.compile(r'null|\{"sheet":"(detail|takeaway|map|card)"\}')
DETAILS = '.resource-item .card-actions button.action'
# Counts every history.back() the page makes, to tell one from two.
COUNT_BACKS = """() => { window.__backs = 0; const b = history.back.bind(history);
  history.back = () => { window.__backs += 1; return b(); }; }"""
SETTLE = "() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"


def state(page):
    value = page.evaluate(STATE)
    assert ONLY_A_LAYER.fullmatch(value), 'history.state holds more than a layer: ' + value
    return value


def gone(page, selector):
    page.wait_for_selector(selector, state='detached')
    return state(page)


def open_detail(page):
    page.locator(DETAILS).first.tap()
    page.wait_for_selector('.sheet-overlay')
    assert state(page) == '{"sheet":"detail"}'


def same_page(page, url):
    assert page.url == url, page.url


def leaves(page):
    """One Back from here goes to about:blank, the entry before the page."""
    page.go_back()
    assert page.url == 'about:blank', 'one Back did not leave the page: ' + page.url


def reopen(s, page):
    """A new load of the page after the old one was left (so about:blank is behind it)."""
    page.goto('about:blank')
    s.open()
    skip(page)
    return page.url


@check('D1a detail: Back closes it with the URL unchanged; Forward opens nothing; open again and Done leaves no dead entry, so one Back leaves the page; history.state holds only the layer', live=False)
def detail_back(h):
    with h.session(phone=True, fixture=True, viewport=VIEW_SIZE, clock=MON_1000) as s:
        page = s.open()
        skip(page)
        url = page.url
        assert state(page) == 'null'
        open_detail(page)
        same_page(page, url)
        page.go_back()
        assert gone(page, '.sheet-overlay') == 'null'
        same_page(page, url)
        # Forward lands on the entry the sheet had; nothing opens (rule 7).
        page.go_forward()
        page.wait_for_function("history.state && history.state.sheet === 'detail'")
        page.evaluate(SETTLE)
        assert page.locator('.sheet-overlay').count() == 0
        state(page)
        # Opening again takes that entry over, and Done pops it.
        open_detail(page)
        page.locator('.sheet-done').tap()
        assert gone(page, '.sheet-overlay') == 'null'
        same_page(page, url)
        leaves(page)


@check('D1a Escape and a scrim click each pop the entry, so one Back leaves the page; a double tap on Done calls history.back() once and the page stays', live=False)
def escape_scrim_double(h):
    with h.session(phone=True, fixture=True, viewport=VIEW_SIZE, clock=MON_1000) as s:
        page = s.open()
        skip(page)
        url = page.url
        page.evaluate(COUNT_BACKS)
        open_detail(page)
        page.keyboard.press('Escape')
        assert gone(page, '.sheet-overlay') == 'null'
        assert page.evaluate('window.__backs') == 1
        open_detail(page)
        box = page.locator('.sheet-overlay').bounding_box()
        page.mouse.click(box['x'] + 4, box['y'] + 4)   # the scrim, outside the sheet
        assert gone(page, '.sheet-overlay') == 'null'
        assert page.evaluate('window.__backs') == 2
        # Two taps in one task: the second comes before popstate does.
        open_detail(page)
        page.evaluate("() => { const b = document.querySelector('.sheet-done'); b.click(); b.click(); }")
        assert gone(page, '.sheet-overlay') == 'null'
        assert page.evaluate('window.__backs') == 3, page.evaluate('window.__backs')
        same_page(page, url)
        assert page.locator('.resource-item').count() > 0
        leaves(page)


@check('D1a takeaway: Back returns to the list with the URL unchanged, and "Back to the list" pops its entry so one Back leaves the page', live=False)
def takeaway_back(h):
    with h.session(phone=True, fixture=True, viewport=VIEW_SIZE, clock=MON_1000) as s:
        page = s.open()
        skip(page)
        url = page.url
        take = page.get_by_role('button', name='Take list with me')
        take.tap()
        page.wait_for_selector('.takeaway')
        assert state(page) == '{"sheet":"takeaway"}'
        assert 'That would print everything' in page.locator('.takeaway').inner_text()
        page.go_back()
        assert gone(page, '.takeaway') == 'null'
        page.wait_for_selector('.resource-item')
        same_page(page, url)
        take.tap()
        page.wait_for_selector('.takeaway')
        page.locator('.takeaway-bar button', has_text='Back to the list').tap()
        assert gone(page, '.takeaway') == 'null'
        page.wait_for_selector('.resource-item')
        same_page(page, url)
        leaves(page)


@check('D1a at 390x664 Map -> Back returns to the list at its saved spot with the URL unchanged, Forward does not reopen it, the Map tap is counted once, and one more Back leaves the page; Map -> pin -> Back closes the card, and the next Back does the same', live=False)
def map_back(h):
    with h.session(phone=True, fixture=True, viewport=VIEW_SIZE, clock=MON_1000) as s:
        page = s.open()
        skip(page)
        url = page.url
        page.evaluate(f"{COLUMN_SCROLL} = 250")
        page.wait_for_function(f"{COLUMN_SCROLL} > 200")
        # The head is 280 px tall, so at 250 part of the switch is in view.
        row = page.evaluate("""() => { const r = document.querySelector('.view-row').getBoundingClientRect();
          const c = document.querySelector('.find-column').getBoundingClientRect(); return {top: Math.max(r.top, c.top), bottom: r.bottom}; }""")
        box = half(page, 'Map').bounding_box()
        page.touchscreen.tap(box['x'] + box['width'] / 2, (row['top'] + row['bottom']) / 2)
        page.wait_for_selector('.phone-map .leaflet-container')
        assert state(page) == '{"sheet":"map"}'
        same_page(page, url)
        page.go_back()
        assert gone(page, '.phone-map') == 'null'
        page.wait_for_selector('.resource-item', state='visible')
        page.wait_for_function(f"Math.abs({COLUMN_SCROLL} - 250) <= 5")
        assert half(page, 'List').get_attribute('aria-pressed') == 'true'
        same_page(page, url)
        page.go_forward()
        page.wait_for_function("history.state && history.state.sheet === 'map'")
        page.evaluate(SETTLE)
        assert page.locator('.phone-map').count() == 0
        s.flush_usage()
        taps = [e for e in s.events('tab') if e.get('label') == 'map_view']
        assert len(taps) == 1, taps
        page.go_back()                                  # from the stale entry to the page's own
        page.wait_for_function('history.state === null')
        leaves(page)

    with h.session(phone=True, fixture=True, viewport=VIEW_SIZE) as s:
        page = s.open()
        skip(page)
        url = page.url
        to_map(page, 1200)
        pin = page.evaluate(FREE_PIN)
        assert pin, 'no free pin'
        page.touchscreen.tap(pin['x'], pin['y'])
        page.wait_for_selector('.pin-card')
        assert state(page) == '{"sheet":"card"}'        # an entry of its own (D1c)
        page.go_back()
        assert gone(page, '.pin-card') == '{"sheet":"map"}'
        assert page.locator('.phone-map').count() == 1
        page.go_back()
        assert gone(page, '.phone-map') == 'null'
        same_page(page, url)
        assert half(page, 'List').get_attribute('aria-pressed') == 'true'
        leaves(page)


@check('D1a at 390x664 Map -> Community -> one Back leaves the page; at 820x1180 Map -> resize to 1180x820 -> one Back leaves the page', live=False)
def leaving_map(h):
    with h.session(phone=True, fixture=True, viewport=VIEW_SIZE, clock=MON_1000) as s:
        page = s.open()
        skip(page)
        to_map(page, 300)
        page.locator('.bottom-nav button', has_text='Community').tap()
        page.wait_for_selector('.segmented')
        assert page.evaluate(STATE) == 'null'
        assert page.locator('.phone-map').count() == 0
        leaves(page)

    with h.session(phone=False, fixture=True, viewport=(820, 1180), clock=MON_1000) as s:
        page = s.open()
        skip(page)
        to_map(page, 300, touch=False)
        assert state(page) == '{"sheet":"map"}'
        page.set_viewport_size({'width': 1180, 'height': 820})
        page.wait_for_selector('.minimap')
        page.wait_for_function('history.state === null')
        assert page.locator('.phone-map').count() == 0
        leaves(page)


@check('D1a reload with a sheet open: no sheet shows, and two Backs leave the page (the first is the named dead press)', live=False)
def reload_with_sheet(h):
    with h.session(phone=True, fixture=True, viewport=VIEW_SIZE, clock=MON_1000) as s:
        page = s.open()
        skip(page)
        url = page.url
        open_detail(page)
        page.reload()
        page.wait_for_selector('.resource-item')
        assert page.locator('.sheet-overlay').count() == 0
        assert page.evaluate(STATE) == 'null'
        page.go_back()                                   # the entry beneath: the same page
        page.evaluate(SETTLE)
        same_page(page, url)
        assert page.locator('.sheet-overlay').count() == 0
        leaves(page)
