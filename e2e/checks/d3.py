"""D3: on a phone a tap on a card opens the place, and its details have "Show
on map". What is sent, and the button's presence, are unit-tested too
(client/src/showOnMap.test.js); these use real taps and the browser's own Back,
and look at where the pin stands."""
from harness import check, fixture
from checks.b3 import skip
from checks.b3d import COLUMN_SCROLL
from checks.c4a import CLOCK, both_clear
from checks.d1a import VIEW_SIZE, gone, leaves, same_page
from checks.d1c import CARD, DETAIL, MAP, PLAIN, lands, shows
from checks.d1a import state

ZOOM = "() => Math.max(...[...document.querySelectorAll('.leaflet-tile')].map(t => +t.src.split('/').slice(-3)[0]))"
# The nth card on the list that a place with (or without) coordinates has.
NTH = """([ids, n]) => { const c = [...document.querySelectorAll('.resource-item')].filter(e => ids.includes(+e.dataset.id) && e.querySelector('.hours'))[n];
  c.scrollIntoView({block: 'center'}); return +c.dataset.id; }"""


def ids(mapped):
    return [r['id'] for r in fixture() if (r.get('latitude') is not None and r.get('longitude') is not None) == mapped]


def card_of(page, mapped=True, n=0):
    """That card, brought to mid-screen: a tap would otherwise scroll the list first."""
    at = page.evaluate(NTH, [ids(mapped), n])
    page.wait_for_timeout(400)
    return page.locator(f'.resource-item[data-id="{at}"]')


def name_of(card):
    return card.locator('h3').inner_text()


def opened(page, name):
    page.wait_for_selector('.sheet')
    assert page.locator('#sheet-name').inner_text() == name


@check('D3 at 390x664 card -> details -> "Show on map" shows the card and its pin, clear of each other at zoom 14 or closer; Back shows the map, Back the list at its spot, Back leaves; the same at 360x560, on its side and on a tablet', live=False)
def show_on_map(h):
    for size in (VIEW_SIZE, (360, 560), (667, 375), (820, 1180)):
        with h.session(phone=True, fixture=True, viewport=size, running_clock=CLOCK) as s:
            page = s.open()
            url = page.url
            skip(page)
            card = card_of(page, n=6)
            name = name_of(card)
            spot = page.evaluate(COLUMN_SCROLL)
            assert spot > 100, (size, spot)
            card.locator('.hours').tap()
            opened(page, name)
            assert state(page) == DETAIL
            length = page.evaluate('history.length')
            page.get_by_role('button', name='Show on map').tap()
            page.wait_for_selector('.phone-map .marker-picked')
            page.wait_for_timeout(900)
            shows(page, map_=True, card=True)
            assert state(page) == CARD and page.evaluate('history.length') == length + 1
            assert page.locator('.pin-card h2').inner_text() == name
            assert page.evaluate('document.activeElement.id') == 'pin-card-name'
            both_clear(page, (size, name))
            assert page.evaluate(ZOOM) >= 14, size
            same_page(page, url)
            page.go_back()
            assert gone(page, '.pin-card') == MAP
            shows(page, map_=True)
            page.go_back()
            assert gone(page, '.phone-map') == PLAIN
            page.wait_for_function(f"Math.abs({COLUMN_SCROLL} - {spot}) <= 5")
            same_page(page, url)
            leaves(page)


@check('D3 a tap on the hours line opens the details and sends open and detail with that id; Back and Done close them and the next Back leaves; a phone-only place has no "Show on map"', live=False)
def tap_opens(h):
    for close in ('back', 'done'):
        with h.session(phone=True, fixture=True, viewport=VIEW_SIZE, running_clock=CLOCK) as s:
            page = s.open()
            skip(page)
            card = card_of(page, n=1)
            name, label = name_of(card), card.get_attribute('data-id')
            card.locator('.hours').tap()
            opened(page, name)
            assert page.get_by_role('button', name='Show on map').count() == 1
            s.flush_usage()
            for kind in ('open', 'detail'):
                assert [e['label'] for e in s.events(kind)] == [label], (kind, s.events(kind))
            page.go_back() if close == 'back' else page.locator('.sheet-done').tap()
            assert gone(page, '.sheet-overlay') == PLAIN
            lands(page, page.go_forward, DETAIL) if close == 'back' else None
            shows(page)
            if close == 'back':
                lands(page, page.go_back, PLAIN)
            leaves(page)
    with h.session(phone=True, fixture=True, viewport=VIEW_SIZE, running_clock=CLOCK) as s:
        page = s.open()
        skip(page)
        page.get_by_role('button', name='Crisis', exact=True).tap()
        page.wait_for_timeout(400)
        card = card_of(page, mapped=False)
        name = name_of(card)
        card.locator('.hours').tap()
        opened(page, name)
        assert page.get_by_role('button', name='Show on map').count() == 0


@check('D3 taps on Call, Directions and the tick open no details; at 1280x800 a click on a card outlines it and opens no sheet', live=False)
def other_taps(h):
    with h.session(phone=True, fixture=True, viewport=VIEW_SIZE, running_clock=CLOCK) as s:
        page = s.open()
        skip(page)
        page.evaluate("""document.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); }, true)""")
        card = page.locator('.resource-item').filter(has=page.locator('a[href^="tel:"]')).filter(has=page.locator('a[target="_blank"]')).first
        card.locator('.card-actions').evaluate("e => e.scrollIntoView({block: 'center'})")
        page.wait_for_timeout(400)
        for what in ('a[href^="tel:"]', 'a[target="_blank"]', '.card-tick'):
            card.locator(what).first.tap()
            page.wait_for_timeout(300)
            shows(page)
            assert state(page) == PLAIN, what
        assert card.locator('.print-check').is_checked()
    with h.session(phone=False, fixture=True, viewport=(1280, 800), running_clock=CLOCK) as s:
        page = s.open()
        card = card_of(page, n=1)
        card.locator('.hours').click()
        page.wait_for_selector('.resource-item.selected')
        page.wait_for_timeout(500)
        assert page.locator('.sheet').count() == 0 and page.locator('.resource-item.selected').count() == 1
        card.get_by_role('button', name='Details', exact=True).click()
        page.wait_for_selector('.sheet')
        assert page.get_by_role('button', name='Show on map').count() == 0
