"""D1b: what a browser tab remembers over a reload (client/src/tabKeep.js):
the ZIP, the category, the radius and "Open now"; on phones the ticks too.
Field by field it is unit-tested (client/src/tabKeep.test.js); here a real
browser's sessionStorage and a real reload."""
import json
from harness import check, set_zip
from checks.b3 import CLOCK, chip, radius, set_radius

DOWNTOWN = {'latitude': 39.0997, 'longitude': -94.5786, 'accuracy': 20}
STORED = "() => JSON.stringify(Object.fromEntries(Object.entries(sessionStorage)))"
FIRST = """() => { const c = document.querySelector('.resource-item'), d = c.querySelector('.distance');
  return {name: c.querySelector('h3').textContent, distance: d && d.textContent.trim()}; }"""
TICKED = "() => document.querySelectorAll('.print-check:checked').length"


def again(page):
    page.reload()
    page.wait_for_selector('.resource-item')
    page.wait_for_timeout(400)


def asks(page):
    assert page.locator('.location-asking').count() == 1
    assert page.locator('.location-bar-settled').count() == 0


def tick_two(page):
    boxes = page.locator('.print-check')
    boxes.nth(0).click()
    boxes.nth(1).click()
    assert page.evaluate(TICKED) == 2
    return page.evaluate(
        "() => [...document.querySelectorAll('.print-check:checked')].map(b => b.closest('.resource-item').querySelector('h3').textContent)")


@check('D1b the search box and the ZIP box both have autocomplete="off"', live=False)
def no_autocomplete(h):
    with h.session(fixture=True, clock=CLOCK) as s:
        page = s.open()
        page.get_by_role('button', name='Enter a ZIP').click()
        for box in ('.search-input', '#zip-input'):
            assert page.locator(box).get_attribute('autocomplete') == 'off', box


@check('D1b ZIP 64127, reload: the bar shows 64127, the first card and its distance are the same, and nothing takes the focus', live=False)
def zip_kept(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            set_zip(page)
            before = page.evaluate(FIRST)
            assert before['distance'] and before['distance'].endswith('mi'), before
            again(page)
            assert '64127' in page.locator('.location-bar-settled').inner_text()
            assert page.evaluate(FIRST) == before, (size, page.evaluate(FIRST), before)
            assert page.evaluate('document.activeElement === document.body'), size


@check('D1b after "Use my location", reload: the question shows and the tab holds no position; after "Change", reload: the question shows', live=False)
def device_not_kept(h):
    with h.session(fixture=True, clock=CLOCK, geolocation=DOWNTOWN) as s:
        page = s.open()
        page.get_by_role('button', name='Use my location').click()
        page.wait_for_selector('.location-bar-settled')
        page.wait_for_timeout(300)
        kept = page.evaluate(STORED)
        assert '39.09' not in kept and '94.57' not in kept, kept
        again(page)
        asks(page)

    with h.session(fixture=True, clock=CLOCK) as s:
        page = s.open()
        set_zip(page)
        assert '64127' in page.evaluate(STORED)
        page.locator('.location-bar-settled .location-link').click()
        page.wait_for_selector('.location-asking')
        assert '64127' not in page.evaluate(STORED)
        again(page)
        asks(page)


@check('D1b ZIP 64127, Food, "Open now", 5 mi and "shelter" typed, reload: all but the typed word are back, and the word is nowhere in the tab\'s storage', live=False)
def choices_kept(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            set_zip(page)
            chip(page, 'Food').click()
            page.locator('.chip-switch').click()
            set_radius(page, 5)
            page.wait_for_timeout(300)
            count = page.locator('.found-count').inner_text()
            page.locator('.search-input').fill('shelter')
            page.wait_for_timeout(400)
            assert 'shelter' not in page.evaluate("() => sessionStorage.getItem('kc_find')")
            again(page)
            assert '64127' in page.locator('.location-bar-settled').inner_text()
            assert 'chip-active' in chip(page, 'Food').get_attribute('class')
            assert page.locator('.chip-switch').get_attribute('aria-pressed') == 'true'
            assert radius(page) == '5', radius(page)
            assert page.locator('.search-input').input_value() == ''
            assert page.locator('.found-count').inner_text() == count, size


@check('D1b on a phone two ticks outlive a reload: "Take 2", both in the takeaway; after "Start over" none is, nor after another reload', live=False)
def ticks_kept_on_a_phone(h):
    with h.session(fixture=True, clock=CLOCK) as s:
        page = s.open()
        names = tick_two(page)
        again(page)
        assert page.evaluate(TICKED) == 2
        assert page.locator('.takeaway-button').first.inner_text().strip() == 'Take 2'
        page.locator('.takeaway-button').first.click()
        page.wait_for_selector('.takeaway-list li')
        assert sorted(page.locator('.takeaway-list li h2').all_inner_texts()) == sorted(names)
        page.keyboard.press('Escape')
        page.wait_for_selector('.takeaway-list', state='detached')
        page.once('dialog', lambda d: d.accept())  # it asks first: there is a list to lose
        page.get_by_role('button', name='Start over').click()
        page.wait_for_function(f"({TICKED})() === 0")
        for _ in range(2):
            page.wait_for_selector('.resource-item')
            page.wait_for_timeout(400)
            assert page.evaluate(TICKED) == 0
            assert page.evaluate("() => sessionStorage.getItem('kc_ticks') === null && sessionStorage.getItem('kc_find') === null")
            assert page.locator('.takeaway-button').first.inner_text().strip() == 'Take list'
            page.reload()


@check('D1b at 1280x800 on a computer, with and without touch, two ticks are gone after a reload and the tab never held a place id', live=False)
def no_ticks_on_a_computer(h):
    for touch in (False, True):
        with h.session(phone=False, fixture=True, viewport=(1280, 800), has_touch=touch, clock=CLOCK) as s:
            page = s.open()
            tick_two(page)
            page.wait_for_timeout(200)
            held = json.loads(page.evaluate(STORED))
            assert 'kc_ticks' not in held and 'kc_find' not in held, held
            again(page)
            assert page.evaluate(TICKED) == 0, touch
