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
