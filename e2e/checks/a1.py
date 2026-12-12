"""A1: open status. The rules are unit-tested (client/src/lib.test.js); these
checks prove the badge on screen follows them, in a browser set to another zone."""
from harness import check, card

SWOPE = 'Swope Health'


def badge(page, name):
    return card(page, name).locator('.badge-row .badge').first.inner_text().strip()


@check('A1b a browser in UTC shows Kansas City hours: Swope open at Mon 14:00, closed at 12:30')
def badge_in_kc_time(h):
    # 20:00 UTC on Monday 14 December 2026 is 14:00 in Kansas City.
    with h.session(fixture=True, tz='UTC', clock='2026-12-14T20:00:00+00:00') as s:
        page = s.open()
        assert badge(page, SWOPE) == 'Open now', badge(page, SWOPE)
    with h.session(fixture=True, tz='UTC', clock='2026-12-14T18:30:00+00:00') as s:
        page = s.open()
        text = badge(page, SWOPE)
        assert text.startswith('Closed'), text


@check('A1h the list, the detail sheet and the map popup show one status for a place')
def one_status_everywhere(h):
    # Monday 10:00 in Kansas City. A desktop, so the split map and its popups exist.
    with h.session(fixture=True, phone=False, clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        on_card = badge(page, SWOPE)
        assert on_card == 'Open now', on_card
        card(page, SWOPE).get_by_role('button', name='Details').click()
        in_sheet = page.locator('.sheet-badges .badge').first.inner_text().strip()
        assert in_sheet == on_card, in_sheet
        page.locator('.sheet-done').click()
        page.get_by_role('button', name='Expand map').click()
        card(page, SWOPE).locator('h3').click()
        page.wait_for_selector('.leaflet-popup-content .popup-status .badge', timeout=10000)
        popup = page.locator('.leaflet-popup-content')
        names = popup.locator('h3').all_inner_texts()
        assert SWOPE in names, names
        body = popup.locator('.popup-body').filter(has=page.locator('h3', has_text=SWOPE)).first
        assert body.locator('.popup-status .badge').inner_text().strip() == on_card
