"""A7: search finds ordinary words. The rules and the study's numbers are
unit-tested (client/src/search.test.js, searchPage.test.js); here the words
are typed into the real page, and the built files are read for the one thing
an old iPhone can't run."""
import os
import re
from harness import check, ncards, ROOT

CLOCK = '2026-12-14T16:00:00+00:00'


def search(page, text):
    page.locator('.search-input').fill(text)
    page.wait_for_timeout(150)


def notes(page):
    return [t.strip() for t in page.locator('.search-note').all_inner_texts()]


@check('A7 typed into the page: "women\'s shelter" 11, "free clinic" 32 with the price line on 26, "food on sunday" under its line')
def ordinary_words(h):
    with h.session(fixture=True, clock=CLOCK) as s:
        page = s.open()
        for text, count in (("women's shelter", 11), ('food bank', 94), ('i need food', 123), ('dentist', 11), ('id', 3)):
            search(page, text)
            assert ncards(page) == count, (text, ncards(page))
            assert notes(page) == [], (text, notes(page))
        search(page, 'free clinic')
        asks = page.evaluate("[...document.querySelectorAll('.resource-item')].map(c => Boolean(c.querySelector('.ask-cost')))")
        assert len(asks) == 32 and asks[:6] == [False] * 6 and asks[6:] == [True] * 26, asks
        assert page.locator('.ask-cost').first.inner_text().strip() == 'Ask what it costs'
        search(page, 'food on sunday')
        assert ncards(page) == 123
        assert notes(page) == ['Not filtered by day or time. Check the hours on each card.'], notes(page)
        wide = page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
        assert wide, 'the page scrolls sideways'


@check('A7 "tooth pain" shows the closest matches under its sentence and sends `search` with n: 0; typing never empties the list', live=False)
def closest_matches(h):
    with h.session(fixture=True) as s:
        page = s.open()
        box = page.locator('.search-input')
        box.click()
        seen = []
        for letter in 'toothache':
            page.keyboard.type(letter)
            page.wait_for_timeout(60)
            seen.append(ncards(page))
        assert all(seen), seen
        search(page, 'tooth pain')
        assert notes(page) == ['No place matches every word. Closest matches:'], notes(page)
        assert ncards(page) == 11
        page.wait_for_timeout(1800)
        s.flush_usage()
        sent = [e for e in s.events('search') if e.get('label') == 'tooth pain']
        assert sent and sent[-1].get('n') == 0, s.events('search')
        search(page, 'zzzz')
        assert ncards(page) == 0 and notes(page) == []
        assert 'No resources match' in page.locator('.empty-state').inner_text()


@check('A7 an overdose word puts "call 911 now" under the search box, on the first screen, as a phone link 44 px tall')
def call_911(h):
    with h.session(fixture=True, clock=CLOCK) as s:
        page = s.open()
        search(page, 'narcan')
        assert notes(page) == ["If someone won't wake up, call 911 now."], notes(page)
        link = page.locator('.search-note-911 a')
        assert link.get_attribute('href') == 'tel:911'
        assert link.bounding_box()['height'] >= 44, link.bounding_box()
        box = page.locator('.search-note-911').bounding_box()
        assert box['y'] + box['height'] < page.viewport_size['height'] / 2, box
        assert ncards(page) > 0
        shot = os.environ.get('E2E_SHOT_DIR')
        if shot:
            search(page, 'free narcan')
            page.screenshot(path=os.path.join(shot, 'a7-notes.png'))
        search(page, 'emergency room')
        assert notes(page) == ['In an emergency, call 911 now.'], notes(page)
        assert ncards(page) == 33


@check('A7 the built files hold no regex lookbehind (Safari before 16.4 stops at one)', live=False)
def no_lookbehind(h):
    files = sorted((ROOT / 'client' / 'build' / 'static' / 'js').glob('*.js'))
    assert len(files) >= 2, files
    bad = [f.name for f in files if re.search(r'\(\?<[!=]', f.read_text(errors='replace'))]
    assert not bad, bad


# ---- A7b: a searched service shows its own hours ---------------------------
# The cases are unit-tested (client/src/service.test.js).

ROWS = """() => Object.fromEntries([...document.querySelectorAll('.resource-item')].map(card => {
    const badge = card.querySelector('.badge-row .badge');
    return [card.querySelector('h3').textContent, badge ? [badge.textContent, Math.round(card.querySelector('.badge-row').getBoundingClientRect().height)] : ['', 0]];
}))"""


@check('A7b "dentist" on a Tuesday: The Beehive reads "Dental: opens Wed 11 am" on its card and in its sheet, and "Open now" without the search')
def beehive_dentist(h):
    # Tuesday 13:00 in Kansas City.
    with h.session(fixture=True, clock='2026-12-15T19:00:00+00:00') as s:
        page = s.open()
        beehive = page.locator('.resource-item').filter(has=page.locator('h3', has_text=re.compile(r'^The Beehive$')))
        assert beehive.locator('.badge-row .badge').first.inner_text().strip() == 'Open now'
        search(page, 'dentist')
        assert ncards(page) == 11
        assert beehive.locator('.badge-row .badge').first.inner_text().strip() == 'Dental: opens Wed 11 am'
        beehive.get_by_role('button', name=re.compile('Details')).click()
        page.wait_for_selector('.sheet')
        assert page.locator('.sheet .badge').first.inner_text().strip() == 'Dental: opens Wed 11 am'


@check('A7b with "dentist" typed on a Sunday at 22:00, no badge takes a row more than with the search empty, at 360 and 320 px')
def service_badge_rows(h):
    for size in ((360, 640), (320, 568)):
        with h.session(fixture=True, viewport=size, clock='2026-12-21T04:00:00+00:00') as s:
            page = s.open()
            before = page.evaluate(ROWS)
            search(page, 'dentist')
            after = page.evaluate(ROWS)
            assert len(after) == 11, len(after)
            named = [name for name, (words, _) in after.items() if words.startswith('Dental: ')]
            assert named, after
            taller = {name: (before[name], row) for name, row in after.items() if row[1] > before[name][1]}
            assert not taller, (size, taller)
            wide = page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
            assert wide, 'the page scrolls sideways'
