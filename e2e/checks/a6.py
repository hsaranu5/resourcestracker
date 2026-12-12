"""A6: named pins and a short keyboard path, on a desktop at 1280x800, the
size of a shared library computer. The rules are unit-tested
(client/src/pins.test.js); here the names are read from Leaflet's own icons
and the Tab key is really pressed."""
import re
from harness import check

CLOCK = '2026-12-14T16:00:00+00:00'

TITLES = "[...document.querySelectorAll('.leaflet-marker-icon')].map(e => e.getAttribute('title') || '')"
FOCUS = """() => { const e = document.activeElement; return {
    tag: e.tagName, text: (e.textContent || '').trim().slice(0, 40), cls: String(e.className || ''),
    pin: e.classList.contains('leaflet-marker-icon'), card: Boolean(e.closest('.resource-item')) }; }"""


def desktop(h):
    return h.session(fixture=True, phone=False, viewport=(1280, 800), clock=CLOCK)


def named(page):
    """Every pin on the map, by the name Leaflet put on it."""
    titles = page.evaluate(TITLES)
    assert len(titles) > 10, len(titles)
    bare = [i for i, t in enumerate(titles) if not t.strip()]
    assert not bare, f'{len(bare)} of {len(titles)} pins without a name'
    return titles


def assert_named_buttons(page, inside, count):
    """The browser's own accessibility tree: every pin a button with a name."""
    tree = page.locator(f'{inside} .leaflet-marker-pane').aria_snapshot()
    buttons = re.findall(r'^\s*- button(.*)$', tree, re.M)
    assert len(buttons) == count, (len(buttons), count)
    nameless = [b for b in buttons if not re.match(r'\s+"[^"]+', b)]
    assert not nameless, nameless[:3]


@check('A6 Tab reaches the first card within 35 presses, and never stops on a minimap pin')
def short_keyboard_path(h):
    with desktop(h) as s:
        page = s.open()
        stops = []
        for press in range(1, 61):
            page.keyboard.press('Tab')
            at = page.evaluate(FOCUS)
            stops.append(at)
            if at['card']:
                break
        assert stops[-1]['card'], [x['text'] or x['cls'] for x in stops]
        assert len(stops) <= 35, (len(stops), [x['text'] or x['cls'] for x in stops])
        assert not any(x['pin'] for x in stops)
        print(f'      {len(stops)} presses of Tab to the first card')


@check('A6 every pin is a button with a name: in the minimap, after a filter change, and in the expanded map')
def every_pin_is_named(h):
    with desktop(h) as s:
        page = s.open()
        everything = named(page)
        assert any(re.match(r'^\d+ places at \S', t) for t in everything), 'no pin stands for several places'
        # Out of the Tab order, and still buttons with their names: for a
        # screen reader, and for a phone, which moves a tap to the nearest
        # thing it knows can be tapped (C6's tap on a pin beside the zoom
        # buttons landed on "Zoom out" without this).
        assert page.evaluate("[...document.querySelectorAll('.leaflet-marker-icon')].every(e => e.tabIndex === -1 && e.getAttribute('role') === 'button')")
        assert_named_buttons(page, '.minimap', len(everything))

        page.locator('.chip-row button', has_text='Food').click()
        page.wait_for_function(f"document.querySelectorAll('.leaflet-marker-icon').length < {len(everything)}")
        food = named(page)
        assert set(food) != set(everything)
        assert_named_buttons(page, '.minimap', len(food))
        page.locator('.chip-row button', has_text='Food').click()
        page.wait_for_function(f"document.querySelectorAll('.leaflet-marker-icon').length === {len(everything)}")

        page.get_by_role('button', name='Expand map').click()
        page.wait_for_selector('.map-container .leaflet-marker-icon')
        page.wait_for_timeout(500)
        expanded = named(page)
        # Here a pin is a button to the keyboard and to a screen reader, and
        # the name the browser gives each one is its title.
        assert_named_buttons(page, '.map-container', len(expanded))
        assert page.evaluate("[...document.querySelectorAll('.leaflet-marker-icon')].every(e => e.tabIndex === 0)")

        page.locator('.chip-row button', has_text='Shelter').click()
        page.wait_for_function(f"document.querySelectorAll('.leaflet-marker-icon').length < {len(expanded)}")
        named(page)


@check('A6 in the expanded map "Skip the map" stands before the first pin, shows while focused, and passes every pin in one press')
def skip_the_map(h):
    with desktop(h) as s:
        page = s.open()
        page.get_by_role('button', name='Expand map').click()
        page.wait_for_selector('.map-container .leaflet-marker-icon')
        skip = page.locator('a.skip-map')
        hidden = skip.bounding_box()
        assert hidden['width'] <= 1 and hidden['height'] <= 1, hidden
        order = page.evaluate("""() => { const s = document.querySelector('a.skip-map');
            const pin = document.querySelector('.map-container .leaflet-marker-icon');
            return Boolean(s.compareDocumentPosition(pin) & Node.DOCUMENT_POSITION_FOLLOWING); }""")
        assert order, 'the link comes after the pins'
        # Reached with the keyboard: from the last control of the list, Tab
        # lands on it, not on a pin.
        skip.focus()
        shown = skip.bounding_box()
        assert shown['width'] >= 44 and shown['height'] >= 44, shown
        inside = page.evaluate("""() => { const s = document.querySelector('a.skip-map').getBoundingClientRect();
            const m = document.querySelector('.map-container').getBoundingClientRect();
            const top = document.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2);
            return s.left >= m.left && s.top >= m.top && top && top.classList.contains('skip-map'); }""")
        assert inside, 'the focused link is covered or outside the map'
        page.keyboard.press('Enter')
        at = page.evaluate(FOCUS)
        assert at['tag'] == 'BUTTON' and 'Back to list' in at['text'], at
        after = page.evaluate("""() => { const b = document.activeElement;
            return [...document.querySelectorAll('.map-container .leaflet-marker-icon')]
              .every(pin => pin.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); }""")
        assert after, 'a pin still follows the focus'
        # Without the link, Tab from the map goes through the pins.
        page.locator('.map-container .leaflet-container').focus()
        page.keyboard.press('Tab')
        assert page.evaluate(FOCUS)['pin']
