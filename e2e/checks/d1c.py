"""D1c: the card of a tapped pin is a layer of its own on a phone's map, so
Back closes it before the map. The rules are unit-tested against jsdom's
history (client/src/historySheet.test.js, pinCard.test.js); these walk the
plan's sequences with a real browser's Back, Forward and reload, from an
about:blank first entry as in d1a.py. `state` fails on an entry that holds
more than a layer's name."""
from harness import check
from checks.b3 import skip
from checks.b3d import to_map, half, COLUMN_SCROLL
from checks.c4a import CLOCK, LOW_PIN, closer, tap_pin
from checks.d1a import SETTLE, VIEW_SIZE, gone, leaves, open_detail, same_page, state

PLAIN, MAP, CARD, DETAIL = 'null', '{"sheet":"map"}', '{"sheet":"card"}', '{"sheet":"detail"}'


def on_map(s, spot=None):
    page = s.open()
    skip(page)
    if spot is not None:
        page.evaluate(f"{COLUMN_SCROLL} = {spot}")
        page.wait_for_function(f"Math.abs({COLUMN_SCROLL} - {spot}) <= 5")
    to_map(page, 1200)
    assert state(page) == MAP
    return page


def pin_card(page):
    pin = tap_pin(page)
    assert state(page) == CARD
    return pin


def details(page):
    page.locator('.pin-card button', has_text='Details').tap()
    page.wait_for_selector('.sheet-overlay')
    assert state(page) == DETAIL


def lands(page, go, want):
    """Back or Forward onto an entry, and the page given time to react."""
    go()
    page.wait_for_function("(w) => JSON.stringify(history.state) === w", arg=want)
    page.evaluate(SETTLE)
    state(page)


def shows(page, map_=False, card=False, sheet=False):
    seen = [page.locator(q).count() for q in ('.phone-map', '.pin-card', '.sheet-overlay')]
    assert seen == [int(map_), int(card), int(sheet)], seen


def reload(page):
    page.reload()
    page.wait_for_selector('.resource-item')
    assert state(page) == PLAIN
    shows(page)


def session(h, size=VIEW_SIZE, phone=True):
    return h.session(phone=phone, fixture=True, viewport=size, running_clock=CLOCK)


@check('D1c at 390x664 Map -> pin -> Back closes the card with the map still showing -> Back returns to the same list spot, the URL unchanged -> Back leaves; the same after a second and a third pin', live=False)
def card_then_map(h):
    for pins in (1, 3):
        with session(h) as s:
            page = s.open()
            url = page.url
            skip(page)
            page.evaluate(f"{COLUMN_SCROLL} = 120")
            page.wait_for_function(f"Math.abs({COLUMN_SCROLL} - 120) <= 5")
            to_map(page, 1200)
            closer(page, 2)
            pin = pin_card(page)
            length = page.evaluate('history.length')
            for _ in range(pins - 1):
                pin = tap_pin(page, LOW_PIN, pin['title'])
                assert state(page) == CARD
            assert page.evaluate('history.length') == length
            page.go_back()
            assert gone(page, '.pin-card') == MAP
            shows(page, map_=True)
            assert page.locator('.marker-picked').count() == 0
            same_page(page, url)
            page.go_back()
            assert gone(page, '.phone-map') == PLAIN
            page.wait_for_function(f"Math.abs({COLUMN_SCROLL} - 120) <= 5")
            same_page(page, url)
            leaves(page)


@check('D1c card -> Details -> Back shows the card again; Escape closes only the details; after Back and Forward one tap on the card\'s close, or Escape, closes the card, one Back the map, one more leaves', live=False)
def details_over_card(h):
    for way in ('button', 'escape'):
        with session(h) as s:
            page = on_map(s)
            pin = pin_card(page)
            details(page)
            page.keyboard.press('Escape')
            assert gone(page, '.sheet-overlay') == CARD
            assert page.locator('.pin-card h2').inner_text() == pin['title']
            details(page)
            lands(page, page.go_back, CARD)
            assert page.locator('.pin-card h2').inner_text() == pin['title']
            lands(page, page.go_forward, DETAIL)
            shows(page, map_=True, card=True)
            if way == 'button':
                page.locator('.pin-card-close').tap()
            else:
                page.keyboard.press('Escape')
            page.wait_for_selector('.pin-card', state='detached')
            page.wait_for_function("(w) => JSON.stringify(history.state) === w", arg=MAP)
            shows(page, map_=True)
            page.go_back()
            assert gone(page, '.phone-map') == PLAIN
            leaves(page)


@check('D1c "Show in list" leaves the list and one Back leaves the page, also after Details -> Back -> Forward; after two Backs and two Forwards, List shows the list at its saved spot and one Back leaves', live=False)
def to_the_list(h):
    for stale in (False, True):
        with session(h) as s:
            page = on_map(s)
            pin_card(page)
            if stale:
                details(page)
                lands(page, page.go_back, CARD)
                lands(page, page.go_forward, DETAIL)
            page.locator('.pin-card button', has_text='Show in list').tap()
            assert gone(page, '.phone-map') in (PLAIN, MAP, CARD)
            page.wait_for_function('history.state === null')
            page.wait_for_selector('.resource-item', state='visible')
            shows(page)
            leaves(page)

    with session(h) as s:
        page = on_map(s, 120)
        pin_card(page)
        details(page)
        lands(page, page.go_back, CARD)
        lands(page, page.go_back, MAP)
        shows(page, map_=True)
        lands(page, page.go_forward, CARD)
        lands(page, page.go_forward, DETAIL)
        shows(page, map_=True)
        half(page, 'List').tap()
        page.wait_for_selector('.phone-map', state='detached')
        page.wait_for_function('history.state === null')
        page.wait_for_function(f"Math.abs({COLUMN_SCROLL} - 120) <= 5")
        leaves(page)


@check('D1c reload with the card open: nothing opens and the third Back leaves; or Back, a detail from the list, Done, and one Back leaves; with Details open, reload, Back, a detail: one Back closes it, two more leave', live=False)
def reloads(h):
    with session(h) as s:
        page = on_map(s)
        pin_card(page)
        reload(page)
        lands(page, page.go_back, MAP)
        shows(page)
        lands(page, page.go_back, PLAIN)
        shows(page)
        leaves(page)

    with session(h) as s:
        page = on_map(s)
        pin_card(page)
        reload(page)
        lands(page, page.go_back, MAP)
        open_detail(page)
        page.locator('.sheet-done').tap()
        assert gone(page, '.sheet-overlay') == PLAIN
        leaves(page)

    with session(h) as s:
        page = on_map(s)
        pin_card(page)
        details(page)
        reload(page)
        lands(page, page.go_back, CARD)
        open_detail(page)
        page.go_back()
        assert gone(page, '.sheet-overlay') == MAP
        shows(page)
        lands(page, page.go_back, PLAIN)
        shows(page)
        leaves(page)


@check('D1c at 390x664 Map -> pin -> Community -> one Back leaves the page, and Find shows the list at its saved spot', live=False)
def community(h):
    for then in ('back', 'find'):
        with session(h) as s:
            page = on_map(s, 120)
            pin_card(page)
            page.locator('.bottom-nav button', has_text='Community').tap()
            page.wait_for_selector('.segmented')
            assert state(page) == PLAIN
            shows(page)
            if then == 'back':
                leaves(page)
            else:
                page.locator('.bottom-nav button', has_text='Find').tap()
                page.wait_for_selector('.resource-item', state='visible')
                page.wait_for_function(f"Math.abs({COLUMN_SCROLL} - 120) <= 5")
                assert half(page, 'List').get_attribute('aria-pressed') == 'true'


@check('D1c at 820x1180 Map -> pin -> turned to 1180x820 -> one Back leaves; with Details open they stay, Done closes them onto the split layout, and one Back leaves', live=False)
def turned_wide(h):
    for sheet in (False, True):
        with session(h, (820, 1180)) as s:
            page = on_map(s)
            pin_card(page)
            if sheet:
                details(page)
            page.set_viewport_size({'width': 1180, 'height': 820})
            page.wait_for_selector('.minimap', state='attached')
            if sheet:
                page.evaluate(SETTLE)
                assert page.locator('.sheet-overlay').count() == 1
                page.locator('.sheet-done').tap()
                page.wait_for_selector('.sheet-overlay', state='detached')
            page.wait_for_function('history.state === null')
            shows(page)
            assert page.locator('.minimap').is_visible()
            leaves(page)
