"""C5c: where the phone-only and the call-first groups stand. The rules are
unit-tested (client/src/groups.test.js); here the real observer loads the list
past them and their sizes are read."""
import os
import re
from harness import check, card, rect, search, set_zip
from checks.b3 import MON_1000, chip, count, skip, switch
from checks.c5a import COLUMN, placed, scroll_to

FOLD = '.group-fold'
# How many cards stand before the first fold, and the fold's top measured from the list's own.
WHERE = """() => { const list = document.querySelector('.resource-list'), f = document.querySelector('.group-fold');
  const before = [...document.querySelectorAll('.resource-item')].filter(e => e.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING);
  return {before: before.length, off: f.getBoundingClientRect().top - list.getBoundingClientRect().top}; }"""


def fold(page, words):
    return page.locator(FOLD).filter(has_text=re.compile('^' + words))


def number(words):
    return int(re.search(r'\((\d+)\)', words).group(1))


@check('C5c cold, the phone-only button with its count follows the 40th card, 44 px tall, and opens the group in place; after two automatic loads it stands where it stood', live=False)
def phone_group_stays(h):
    for phone, size in ((True, (390, 664)), (True, (320, 640)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, clock=MON_1000, viewport=size) as s:
            page = s.open()
            skip(page)
            button = fold(page, 'Call or text')
            assert button.inner_text().strip() == 'Call or text — no walk-in location (48)', button.inner_text()
            where = page.evaluate(WHERE)
            assert where['before'] == 40, where
            for _ in range(200):
                if len(placed(page)) >= 120:
                    break
                page.evaluate("(s) => { document.querySelector(s).scrollTop += 900; }", COLUMN)
                page.wait_for_timeout(40)
            assert len(placed(page)) >= 120
            after = page.evaluate(WHERE)
            assert after['before'] == 40 and abs(after['off'] - where['off']) <= 1, (size, where, after)
            box = rect(page, FOLD)
            assert box['height'] >= 44 and box['left'] >= 0 and box['right'] <= size[0], (size, box)
            assert page.evaluate("document.documentElement.scrollWidth") <= size[0]
            page.evaluate("([s]) => { document.querySelector('.group-fold').scrollIntoView({block: 'center'}); }", [COLUMN])
            page.wait_for_timeout(200)
            shot = os.environ.get('E2E_SHOT_DIR')
            if shot:
                page.screenshot(path=os.path.join(shot, f'c5c-fold-{size[0]}.png'))
            top = rect(page, FOLD)['top']
            button.click()
            page.wait_for_timeout(300)
            assert page.locator('#group-phone .resource-item').count() == 48
            assert abs(rect(page, FOLD)['top'] - top) <= 1, 'the button moved under the finger'
            assert page.evaluate(WHERE)['before'] == 40


@check('C5c with "Open now" at Mon 10:00 the phone-only and then the call-first button follow the 40th card and the count stays; with Food both groups are open, call-first after every open card', live=False)
def open_now_groups(h):
    with h.session(fixture=True, clock=MON_1000, viewport=(390, 664)) as s:
        page = s.open()
        skip(page)
        switch(page).click()
        page.wait_for_timeout(300)
        said = count(page)
        assert page.evaluate(WHERE)['before'] == 40
        words = page.locator(FOLD).all_inner_texts()
        assert len(words) == 2 and words[0].startswith('Call or text') and words[1].startswith('Check first'), words
        for name, text in (('phone', words[0]), ('later', words[1])):
            page.evaluate("(n) => document.querySelector(`[aria-controls=\"group-${n}\"]`).click()", name)
            page.wait_for_timeout(200)
            assert page.locator(f'#group-{name} .resource-item').count() == number(text), (name, text)
        assert count(page) == said, (said, count(page))
        chip(page, 'Food').click()
        page.wait_for_timeout(300)
        if len(placed(page)) < 40:
            assert page.locator(FOLD).count() == 0
            heads = page.locator('.resource-list > .list-group-head').all_inner_texts()
            assert heads and heads[-1].lower().startswith('check first'), heads
            late = page.evaluate("""() => { const h = [...document.querySelectorAll('.list-group-head')].pop();
              return [...document.querySelectorAll('.resource-item')].filter(c => c.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_PRECEDING)
                .map(c => c.querySelector('.badge-row .badge').textContent); }""")
            assert late and not [t for t in late if re.match(r'^(Open now|Closing soon|Open 24/7)', t)], late
        else:
            assert page.locator(FOLD).count() >= 1
        print(f'C5c Food, open now: {len(placed(page))} open places, {page.locator(FOLD).count()} folded groups')


@check('C5c with 40 places or fewer nothing is folded: ZIP 64127 within 1 mi draws all 48 lines, Crisis its 22 (Safe Place with its text link and no address), Hope House by name', live=False)
def few_places(h):
    with h.session(fixture=True, clock=MON_1000, viewport=(390, 664)) as s:
        page = s.open()
        set_zip(page, '64127')
        page.locator('.radius-select').select_option('1')
        page.wait_for_timeout(300)
        assert page.locator(FOLD).count() == 0 and page.locator('.show-more').count() == 0
        assert page.locator('.resource-item .badge-phone').count() == 48
        chip(page, 'Crisis').click()
        page.wait_for_timeout(300)
        assert page.locator(FOLD).count() == 0 and page.locator('.resource-item').count() == 22
        assert page.locator('.resource-item a[href^="tel:"]').count() == 21
        safe = page.locator('.resource-item').filter(has=page.locator('a[href^="sms:44357"]'))
        assert safe.count() == 1 and 'SAFE' in safe.locator('a[href^="sms:44357"]').inner_text()
        assert safe.locator('.address').count() == 0
        chip(page, 'All').click()
        search(page, 'Hope House')
        assert card(page, 'Hope House').count() == 1 and page.locator(FOLD).count() == 0
        scroll_to(page, COLUMN, 0)
