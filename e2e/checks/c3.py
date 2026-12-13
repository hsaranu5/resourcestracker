"""C3: the takeaway lies over the page, which keeps its place beneath it. Focus
and Escape are unit-tested too (client/src/takeaway.test.js); here the Tab key,
the scroll, the map and the paper are real."""
import re
from harness import check, fixture, pause, show_all
from checks.a2 import pdf_pages, tick_first
from checks.b3 import CLOCK
from checks.c1 import PINS, same_pins, scroll_to
from checks.c5a import COLUMN

OPEN = "document.querySelector('.takeaway-button').click()"
FOCUS = """() => { const at = document.activeElement; const box = document.querySelector('.takeaway');
  return { inside: Boolean(box && box !== at && box.contains(at)), on: at.tagName + ' ' + at.textContent.slice(0, 40) }; }"""
# What of the page beneath still takes room on the screen or on paper.
SEEN = """() => ['.resource-item', '.find-column', '.leaflet-container', '.chip-row', '.location-bar', '.crisis-strip', '.header', '.bottom-nav']
  .filter(s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length > 0))"""


def open_takeaway(page):
    """Pressed in the page: on a phone the button has scrolled off by then, and
    Playwright would scroll back to it."""
    page.evaluate(OPEN)
    page.wait_for_selector('.takeaway')


def back(page):
    page.locator('.takeaway-bar button', has_text='Back to the list').click()
    page.wait_for_selector('.takeaway', state='detached')


def on_button(page):
    return page.evaluate("document.activeElement === document.querySelector('.takeaway-button')")


def top(page):
    return page.evaluate("s => document.querySelector(s).scrollTop", COLUMN)


def printed_length(r):
    return sum(len(r.get(k) or '') for k in ('name', 'address', 'hours', 'eligibility'))


def tick(page, places):
    """Tick these places by name, wherever the list draws them."""
    show_all(page)
    missed = page.evaluate("""names => names.filter(n => {
      const b = [...document.querySelectorAll('.print-check')].find(x => x.getAttribute('aria-label') === `Add ${n} to the printed list`);
      if (b && !b.checked) b.click(); return !b; })""", [r['name'] for r in places])
    assert missed == [], missed


def stated(page):
    return int(re.search(r'about (\d+) pages?', page.locator('.takeaway-pages').inner_text()).group(1))


@check('C3 opening and closing the takeaway leaves the list at its place, the map as it was, and focus on the button, by "Back to the list", Escape and Back, at 390x664 and 1280x800', live=False)
def keeps_the_page(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, viewport=size, running_clock=CLOCK) as s:
            page = s.open()
            scroll_to(page, COLUMN, 2000)
            if not phone:
                page.locator('.leaflet-control-zoom-in').click()
                pause(page, 0.8)
            pins = None if phone else page.evaluate(PINS)
            page.evaluate("document.querySelector('.find-column').dataset.mine = '1'")
            for close in (back, lambda p: p.keyboard.press('Escape'), lambda p: p.go_back()):
                open_takeaway(page)
                assert page.evaluate(FOCUS) == {'inside': True, 'on': 'H1 That would print everything'}, page.evaluate(FOCUS)
                close(page)
                page.wait_for_selector('.takeaway', state='detached')
                pause(page, 0.3)
                assert top(page) == 2000, top(page)
                assert on_button(page), page.evaluate(FOCUS)
                assert page.evaluate("document.querySelector('.find-column').dataset.mine") == '1', 'the list was built again'
                if pins:
                    same_pins(pins, page.evaluate(PINS), size)


@check('C3 with the takeaway open, 30 Tabs and 30 Shift-Tabs stay inside it, also where the browser knows no inert', live=False)
def keeps_focus(h):
    for phone in (True, False):
        for knows_inert in (True, False):
            with h.session(phone=phone, fixture=True, clock=CLOCK) as s:
                page = s.open()
                tick_first(page, 3)
                open_takeaway(page)
                assert page.evaluate("document.querySelector('.App').inert")
                if not knows_inert:
                    page.evaluate("document.querySelector('.App').removeAttribute('inert')")
                for key in ('Tab', 'Shift+Tab'):
                    reached = set()
                    for n in range(30):
                        page.keyboard.press(key)
                        at = page.evaluate(FOCUS)
                        assert at['inside'], (phone, knows_inert, key, n, at)
                        reached.add(at['on'])
                    assert len(reached) == page.locator('.takeaway button').count(), reached


@check('C3 on paper only the chosen places are left, and the list is at its place afterwards', live=False)
def prints_alone(h):
    for phone in (True, False):
        with h.session(phone=phone, fixture=True, running_clock=CLOCK) as s:
            page = s.open()
            tick_first(page, 3)
            scroll_to(page, COLUMN, 2000)
            open_takeaway(page)
            names = page.locator('.takeaway-list h2').all_inner_texts()
            page.emulate_media(media='print')
            assert page.evaluate(SEEN) == [], page.evaluate(SEEN)
            assert page.evaluate("getComputedStyle(document.querySelector('.App')).display") == 'none'
            assert page.locator('.takeaway-bar').is_hidden()
            assert page.locator('h2:visible').all_inner_texts() == names + ['Crisis lines']
            page.emulate_media(media='screen')
            pause(page, 0.3)
            back(page)
            pause(page, 0.3)
            assert top(page) == 2000, top(page)
            if not phone:
                assert page.evaluate("document.querySelectorAll('.leaflet-tile-loaded').length") > 0


@check('C3 twelve places print whole, every name, and the twelve with the longest texts take no more pages than stated', live=False)
def prints_all_pages(h):
    places = [r for r in fixture() if (r.get('name') or '').isascii() and not re.search(r'[()\\]', r['name'])]
    by_name = sorted(places, key=lambda r: r['name'].lower())[:12]
    longest = sorted(fixture(), key=printed_length, reverse=True)[:12]
    for what, chosen in (('by name', by_name), ('longest', longest)):
        with h.session(phone=False, fixture=True, clock=CLOCK) as s:
            page = s.open()
            tick(page, chosen)
            open_takeaway(page)
            assert page.locator('.takeaway-list li').count() == 12
            says = stated(page)
            # The outline names each heading that was printed, in plain text.
            data = page.pdf(format='Letter', outline=True, tagged=True)
            prints = pdf_pages(data)
            assert says - 1 <= prints <= says, (what, says, prints)
            if what == 'by name':
                gone = [r['name'] for r in chosen if r['name'].encode() not in data]
                assert gone == [], gone
