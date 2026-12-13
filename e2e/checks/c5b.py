"""C5b: a card far down the list is reached by drawing the 40 around it, not
every one before it. Which cards are drawn, where the groups stand and where the
focus goes are unit-tested (client/src/listWindow.test.js); here the cards have
a height, the boxes scroll, and Safari's engine is asked too."""
import os
from harness import BASE_URL, FIXTURE, check, pause, rect
from checks.b3 import chip, skip
from checks.b3d import to_map
from checks.c2 import FIRST
from checks.c4a import CLOCK, FOCUS, NAV_TOP, closer
from checks.c4e import PINS
from checks.c5a import COLUMN, LIST, NAMES, placed

CARDS = "document.querySelectorAll('.resource-item').length"
EARLIER = '.show-earlier'
# From the tap to the first frame with the card whole in the list's box.
TIMED = """(name) => { window.__took = null; addEventListener('click', () => { const from = performance.now();
  const look = () => { const b = document.querySelector('.find-column').getBoundingClientRect();
    const c = [...document.querySelectorAll('.resource-item')].find(e => e.querySelector('h3').textContent === name);
    const r = c && c.getBoundingClientRect();
    if (r && r.top >= b.top - 1 && r.bottom <= b.bottom + 1) window.__took = performance.now() - from;
    else requestAnimationFrame(look); };
  requestAnimationFrame(look); }, { capture: true, once: true }); }"""
TOP_OF = """(name) => [...document.querySelectorAll('.resource-item')]
  .find(e => e.querySelector('h3').textContent === name).getBoundingClientRect().top"""


def far_pin(page):
    """A pin of one place whose card is not drawn, with nothing over it."""
    drawn = page.evaluate(NAMES)
    pins = [p for p in page.evaluate(PINS) if p['n'] == 1 and not p['zooms'] and p['free'] and p['title'] not in drawn]
    assert pins, 'no pin of an undrawn place can be tapped'
    return pins[0]


@check('C5b at 1280x800, Mon 10:00, a tap on the pin of a place past the 40th shows its card in under 100 ms, clear of the head, with at most 41 cards in the page', live=False)
def pin_to_far_card(h):
    with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK) as s:
        page = s.open()
        page.wait_for_selector('.minimap .leaflet-marker-icon')
        pause(page, 0.5)
        for _ in range(2):
            page.locator('.minimap .leaflet-control-zoom-in').click()
            pause(page, 0.8)
        pin = far_pin(page)
        page.evaluate(TIMED, pin['title'])
        page.mouse.click(pin['x'], pin['y'])
        page.wait_for_function('window.__took !== null', timeout=5000)
        took = page.evaluate('window.__took')
        pause(page, 0.6)
        assert page.evaluate(CARDS) <= 41, page.evaluate(CARDS)
        assert page.locator(EARLIER).count() == 1
        hit = page.evaluate("""(name) => { const c = [...document.querySelectorAll('.resource-item')].find(e => e.querySelector('h3').textContent === name);
          const r = c.getBoundingClientRect(); return c.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }""", pin['title'])
        assert hit, pin['title']
        print(f"C5b pin to card: {pin['title']}, {took:.0f} ms")
        assert took < 100, took


@check('C5b at 390x664 "Show in list" for a place past the 40th puts its card in view above the bottom nav, with at most 41 cards in the page', live=False)
def show_in_list(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=CLOCK) as s:
        page = s.open()
        name = far_card_on_phone(page)
        assert page.evaluate(CARDS) <= 41, page.evaluate(CARDS)
        at = page.evaluate(FOCUS)
        assert at['card'] == name and 'Details' in at['text'], (name, at)
        box = page.evaluate("() => { const r = document.activeElement.closest('.resource-item').getBoundingClientRect(); return {top: r.top, bottom: r.bottom}; }")
        assert box['top'] >= rect(page, COLUMN)['top'] - 1 and box['bottom'] <= page.evaluate(NAV_TOP) + 1, box


def far_card_on_phone(page):
    """Map, a pin of a place whose card is not drawn, "Show in list"."""
    skip(page)
    drawn = page.evaluate(NAMES)
    to_map(page, 1200)
    closer(page, 2)
    pins = [p for p in page.evaluate(PINS) if p['n'] == 1 and p['free'] and p['title'] not in drawn]
    assert pins, 'no pin of an undrawn place can be tapped'
    name = pins[0]['title']
    page.touchscreen.tap(pins[0]['x'], pins[0]['y'])
    page.wait_for_selector('.pin-card')
    page.locator('.pin-card button', has_text='Show in list').tap()
    page.wait_for_selector('.phone-map', state='detached')
    page.wait_for_selector('.resource-item', state='visible')
    pause(page, 0.6)
    assert name in page.evaluate(NAMES), name
    return name


def earlier_holds(page, where):
    """Press the button with a card in view under it: that card stays, twice over."""
    far_card_on_phone(page)
    for _ in range(2):
        if page.locator(EARLIER).count() == 0:
            break
        # The button a third of the way down the box, as a finger would leave it.
        page.evaluate("""([s, b]) => { const box = document.querySelector(s), r = box.getBoundingClientRect();
          box.scrollTop += document.querySelector(b).getBoundingClientRect().top - r.top - r.height / 3; }""", [COLUMN, EARLIER])
        pause(page, 0.4)
        shot = os.environ.get('E2E_SHOT_DIR')
        if shot:
            page.screenshot(path=os.path.join(shot, f'c5b-earlier-{where}.png'))
        name, before = page.evaluate("""(b) => { const under = document.querySelector(b).getBoundingClientRect().bottom;
          const c = [...document.querySelectorAll('.resource-item')].find(e => e.getBoundingClientRect().top >= under - 1);
          return [c.querySelector('h3').textContent, c.getBoundingClientRect().top]; }""", EARLIER)
        drawn = len(placed(page))
        box = page.locator(EARLIER).bounding_box()
        assert box['height'] >= 44 - 0.5, (where, box)
        page.locator(EARLIER).tap()
        pause(page, 0.6)
        assert len(placed(page)) > drawn, (where, drawn)
        after = page.evaluate(TOP_OF, name)
        print(f'C5b earlier, {where}: {name} at {before:.1f}, then {after:.1f}')
        assert abs(after - before) <= 5, (where, name, before, after)


@check('C5b "Show earlier places" keeps the first visible card within 5 px of where it was, in Chromium and in WebKit', live=False)
def earlier_in_both(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), running_clock=CLOCK) as s:
        earlier_holds(s.open(), 'chromium')
    try:
        webkit = h.playwright.webkit.launch()
    except Exception as e:  # noqa: BLE001
        raise AssertionError('WebKit is not installed: run `playwright install webkit` in the e2e venv') from e
    try:
        from datetime import datetime
        from harness import BLANK_PNG
        ctx = webkit.new_context(**h.playwright.devices['iPhone 13'], service_workers='block')
        ctx.route('**/api/usage*', lambda route: route.abort())
        ctx.route('**/api/resources', lambda r: r.fulfill(status=200, content_type='application/json', body=FIXTURE.read_text()))
        ctx.route('**/*.png*', lambda r: r.fulfill(status=200, content_type='image/png', body=BLANK_PNG)
                  if 'tile' in r.request.url else r.continue_())
        page = ctx.new_page()
        page.clock.install(time=datetime.fromisoformat(CLOCK))
        page.goto(BASE_URL + '/')
        page.wait_for_selector('.resource-item', timeout=30000)
        page.wait_for_timeout(800)
        earlier_holds(page, 'webkit')
    finally:
        webkit.close()


@check('C5b at 1280x800 with 120 cards shown and the 90th the first in view, "Expand map" and then "Back to list" each keep it first, with at most 41 cards in the page', live=False)
def layouts_keep_the_card(h):
    with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK) as s:
        page = s.open()
        for _ in range(2):
            page.evaluate("document.querySelector('.show-more').click()")
            pause(page, 0.2)
        names = placed(page)
        assert len(names) == 120, len(names)
        page.evaluate("""([s, name]) => { const box = document.querySelector(s);
          const c = [...box.querySelectorAll('.resource-item')].find(e => e.querySelector('h3').textContent === name);
          box.scrollTop += c.getBoundingClientRect().top - box.querySelector('.find-head').getBoundingClientRect().bottom; }""", [COLUMN, names[89]])
        pause(page, 0.4)
        before = page.evaluate(FIRST, COLUMN)
        assert before['name'] == names[89], (before, names[89])
        for button, scroller in (('Expand map', LIST), ('Back to list', COLUMN)):
            page.get_by_role('button', name=button).click()
            pause(page, 0.8)
            after = page.evaluate(FIRST, scroller)
            assert after['name'] == names[89] and abs(after['off']) <= 8, (button, after)
            assert page.evaluate(CARDS) <= 41, (button, page.evaluate(CARDS))
        # Another question is a new list, from its first card.
        chip(page, 'Food').click()
        pause(page, 0.4)
        assert page.locator(EARLIER).count() == 0
