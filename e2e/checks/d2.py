"""D2: a place's details as a dialog. Which action is filled, for every place
on the list, is unit-tested (client/src/detailSheet.test.js); here what only a
browser does: Tab, the focus after a close, the keys and the wheel that would
scroll the list, and how big the targets are."""
from harness import check, find_card, rect
from checks.b3 import CLOCK
from checks.a5 import IPAD

PHONE, WIDE = (390, 664), (1280, 800)
# The element that scrolls the list: the page's one column, and beside the open
# map the list itself.
SIZES = ((True, PHONE, '.find-column'), (False, WIDE, '.find-column'), (False, WIDE, '.resource-list'))
INSIDE = "() => Boolean(document.activeElement.closest('.sheet'))"


def details(page, n=0):
    return page.locator('.resource-item').nth(n).get_by_role('button', name='Details', exact=True)


def open_nth(page, n=0):
    details(page, n).click()
    page.wait_for_selector('.sheet')


def beside_map(page, scroller):
    if scroller == '.resource-list':
        page.get_by_role('button', name='Expand map').click()
        page.wait_for_selector('.map-container .leaflet-marker-icon')
        page.wait_for_timeout(300)


def in_clear(page, n):
    """The button in mid-screen, or the click itself would scroll the list."""
    page.evaluate("n => document.querySelectorAll('.resource-item')[n].querySelector('.card-actions').scrollIntoView({block: 'center'})", n)
    page.wait_for_timeout(300)


def filled(page):
    """The actions painted in the accent colour, by what is drawn and not by class."""
    return page.evaluate("""() => [...document.querySelectorAll('.sheet a, .sheet button')]
      .filter(e => e.offsetHeight >= 40 && !/rgba\\(0, 0, 0, 0\\)|transparent/.test(getComputedStyle(e).backgroundColor))
      .filter(e => getComputedStyle(e).color === 'rgb(255, 255, 255)')
      .map(e => e.textContent.trim().replace(/[\\d() -]+$/, ''))""")


@check('D2 Tab and Shift-Tab go round inside the open sheet and never reach the page beneath', live=False)
def tab_stays(h):
    for phone, size, _ in SIZES[:2]:
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            open_nth(page)
            assert page.evaluate("document.activeElement.id") == 'sheet-name'
            stops = page.locator('.sheet a[href], .sheet button, .sheet input').count()
            for key in ('Tab', 'Shift+Tab'):
                seen = set()
                for _ in range(stops + 3):
                    page.keyboard.press(key)
                    assert page.evaluate(INSIDE), (size, key, page.evaluate('document.activeElement.outerHTML')[:150])
                    seen.add(page.evaluate("[...document.querySelectorAll('.sheet *')].indexOf(document.activeElement)"))
                assert len(seen) == stops, (size, key, len(seen), stops)


@check('D2 after Done, Escape, a click beside the sheet and Back, the focus is on the Details button that opened it, and the list stands where it stood', live=False)
def focus_returns(h):
    for phone, size, scroller in SIZES:
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            beside_map(page, scroller)
            in_clear(page, 6)
            for close in (lambda: page.locator('.sheet-done').click(), lambda: page.keyboard.press('Escape'),
                          lambda: page.mouse.click(4, 4), page.go_back):
                button = details(page, 6)
                before = page.evaluate("q => document.querySelector(q).scrollTop", scroller)
                assert before > 0, (size, before, rect(page, '.resource-item', 6))
                button.click()
                page.wait_for_selector('.sheet')
                close()
                page.wait_for_selector('.sheet', state='detached')
                page.wait_for_function("() => document.activeElement !== document.body")
                assert button.evaluate('e => e === document.activeElement'), page.evaluate('document.activeElement.outerHTML')[:150]
                assert page.evaluate("q => document.querySelector(q).scrollTop", scroller) == before, size


@check('D2 with the sheet open, three PageDowns and a wheel over it or beside it leave the list where it is, and opening it moves no card', live=False)
def list_holds_still(h):
    for phone, size, scroller in SIZES:
        with h.session(phone=phone, fixture=True, viewport=size, running_clock=CLOCK) as s:
            page = s.open()
            beside_map(page, scroller)
            top = lambda: page.evaluate("q => document.querySelector(q).scrollTop", scroller)
            # The list does scroll with these keys when nothing lies over it.
            details(page).focus()
            page.keyboard.press('PageDown')
            page.wait_for_timeout(500)
            assert top() > 100, (size, scroller, top())
            in_clear(page, 0)
            before, where = top(), rect(page, '.resource-item')
            open_nth(page)
            assert rect(page, '.resource-item') == where, (size, rect(page, '.resource-item'), where)
            for _ in range(3):
                page.keyboard.press('PageDown')
                page.wait_for_timeout(200)
            box = rect(page, '.sheet')
            spots = [(box['left'] + box['width'] / 2, box['top'] + box['height'] / 2), (5, size[1] / 2)]
            for x, y in spots:
                page.mouse.move(x, y)
                for _ in range(3):
                    page.mouse.wheel(0, 500)
                    page.wait_for_timeout(150)
            page.wait_for_timeout(300)
            assert top() == before, (size, scroller, before, top())


@check('D2 one filled action: Call on a phone; Directions on a computer with and without touch, and on an iPad, where the number is large text', live=False)
def one_filled(h):
    ways = [dict(phone=True, viewport=PHONE), dict(phone=False, viewport=WIDE),
            dict(phone=False, viewport=WIDE, has_touch=True),
            dict(phone=False, viewport=(820, 1180), has_touch=True, user_agent=IPAD)]
    for way in ways:
        with h.session(fixture=True, clock=CLOCK, **way) as s:
            page = s.open()
            find_card(page, 'Swope Health West').get_by_role('button', name='Details', exact=True).click()
            page.wait_for_selector('.sheet')
            assert filled(page) == (['Call'] if way['phone'] else ['Directions']), (way, filled(page))
            number = page.locator('.sheet-number')
            if way['phone']:
                assert number.count() == 0
                assert page.locator('.sheet').get_by_role('link', name='Directions', exact=True).count() == 1
            else:
                assert float(number.evaluate('e => parseFloat(getComputedStyle(e).fontSize)')) >= 20
            for action in page.locator('.sheet-action, .sheet-number, .sheet-add, .sheet-done').all():
                box = action.bounding_box()
                assert box['height'] >= 43.9 and box['width'] >= 43.9, (way, action.inner_text(), box)
            assert page.evaluate("(e => e.scrollWidth <= e.clientWidth)(document.querySelector('.sheet'))"), way


@check('D2 "Add to my list" ticks the card behind the sheet and "Take" counts it; unticking undoes both', live=False)
def add_to_list(h):
    with h.session(fixture=True, viewport=PHONE, clock=CLOCK) as s:
        page = s.open()
        take = page.locator('.takeaway-button').first
        open_nth(page, 1)
        box = page.get_by_role('checkbox', name='Add to my list')
        on_card = page.locator('.resource-item').nth(1).locator('.print-check')
        assert not box.is_checked() and not on_card.is_checked()
        page.get_by_text('Add to my list').click()
        assert box.is_checked() and on_card.is_checked()
        assert take.text_content().strip().startswith('Take 1'), take.text_content()
        page.get_by_text('Add to my list').click()
        assert not on_card.is_checked() and '1' not in take.text_content()


@check('D2 the 988 Lifeline on a computer: its number as large text, no filled action and no Directions', live=False)
def lifeline(h):
    with h.session(phone=False, fixture=True, viewport=WIDE, clock=CLOCK) as s:
        page = s.open()
        page.locator('.search-input').fill('988')
        page.wait_for_timeout(300)
        page.locator('.resource-item').filter(has_text='Lifeline').first.get_by_role('button', name='Details', exact=True).click()
        page.wait_for_selector('.sheet')
        assert page.locator('.sheet-number').inner_text().endswith('988')
        assert filled(page) == []
        assert page.locator('.sheet-action').count() == 0
        assert page.locator('.sheet a[href*="google.com/maps"]').count() == 0
