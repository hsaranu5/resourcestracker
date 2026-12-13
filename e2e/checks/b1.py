"""Group B, first paint: grey rows while a list loads (B1a), and the crisis
numbers that stand before anything has loaded (B1b to B1h)."""
import re
from harness import check, nall, ncards, pause, rect, FIXTURE

RESOURCES = re.compile(r'/api/resources(\?|$)')
COMMUNITY = re.compile(r'/api/community/(events|posts)(\?|$)')

HEIGHTS = "s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect().height)"


def hold(s, pattern):
    """Keep every matching request unanswered; returns the list they collect in."""
    held = []
    s.ctx.route(pattern, lambda route: held.append(route))

    def let_go(*_):
        for route in held:
            try:
                route.abort()
            except Exception:
                pass
    s.page.on('close', let_go)
    return held


def visible_text(page):
    """What a sighted visitor reads: the body's text without the lines kept for screen readers."""
    return page.evaluate("""() => { const copy = document.body.cloneNode(true);
        copy.querySelectorAll('.visually-hidden').forEach(e => e.remove()); return copy.textContent; }""")


@check('B1a a list delayed 3 s shows grey rows as tall as a real card, and never "No resources match"', live=False)
def skeleton_rows(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        # A fixed time: which 40 cards are drawn first, and so whether a plain
        # one is among them, follows what is open now.
        with h.session(phone=phone, viewport=size, clock='2026-12-14T16:00:00+00:00') as s:
            held = hold(s, RESOURCES)
            page = s.open(wait='.skeleton-row')
            seen = []
            for _ in range(6):
                seen.append('No resources match' in page.locator('body').inner_text())
                pause(page, 0.5)
            assert not any(seen), seen
            assert page.locator('.empty-state').count() == 0
            assert 'Loading places' not in visible_text(page) and ncards(page) == 0
            assert page.locator('[role=status]', has_text='Loading places').count() == 1
            grey = page.evaluate(HEIGHTS, '.skeleton-place')
            assert len(grey) >= 4 and max(grey) - min(grey) < 0.5, grey
            assert page.evaluate("[...document.querySelectorAll('.skeleton-row')].every(e => e.getAttribute('aria-hidden') === 'true')")
            held[0].fulfill(status=200, content_type='application/json', body=FIXTURE.read_text())
            page.wait_for_selector('.resource-item', timeout=15000)
            assert page.locator('.skeleton-row').count() == 0
            real = page.evaluate(HEIGHTS, '.resource-item')
            # A plain card: one line each of name, address and hours.
            near = [x for x in real if abs(x - grey[0]) <= 2]
            assert near, (grey[0], sorted(set(round(x) for x in real))[:6])


@check('B1a Community shows grey rows for events and posts while they load, not "Loading…" words', live=False)
def community_skeletons(h):
    with h.session(fixture=True) as s:
        hold(s, COMMUNITY)
        page = s.open()
        page.locator('.bottom-nav button', has_text='Community').tap()
        page.wait_for_selector('.event-card.skeleton-row')
        assert 'Loading events' not in visible_text(page)
        assert page.locator('.empty-state').count() == 0
        page.get_by_role('button', name='Posts').tap()
        page.wait_for_selector('.post-item.skeleton-row')
        assert 'Loading posts' not in visible_text(page)
        assert page.locator('.empty-state').count() == 0


@check('B1a with reduced motion no grey row animates', live=False)
def skeletons_hold_still(h):
    durations = """() => [...document.querySelectorAll('.skeleton-row, .skeleton-row *')]
        .map(e => getComputedStyle(e)).map(c => [c.animationName, c.animationDuration])"""
    with h.session(reduced_motion='reduce') as s:
        hold(s, RESOURCES)
        page = s.open(wait='.skeleton-row')
        still = page.evaluate(durations)
        assert still and all(d == '0s' for _, d in still), [x for x in still if x[1] != '0s'][:3]
    with h.session() as s:
        hold(s, RESOURCES)
        page = s.open(wait='.skeleton-row')
        moving = [x for x in page.evaluate(durations) if x[0] == 'skeleton-pulse' and x[1] != '0s']
        assert moving, 'the rows should pulse when motion is allowed'


# ---- B1b: the crisis strip doesn't wait for the list ----

STRIP = """() => {
    const box = e => { const r = e.getBoundingClientRect(); return {left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height}; };
    const links = [...document.querySelectorAll('.crisis-row a.crisis-line')];
    const more = document.querySelector('.crisis-more');
    return {
        strip: box(document.querySelector('.crisis-strip')),
        links: links.map(a => ({ ...box(a), href: a.getAttribute('href'), label: a.getAttribute('aria-label'),
            number: a.querySelector('strong').innerText, name: a.querySelector('.crisis-name') ? a.querySelector('.crisis-name').innerText : '',
            nameBox: a.querySelector('.crisis-name') ? box(a.querySelector('.crisis-name')) : null })),
        more: more ? box(more) : null,
        docWidth: document.documentElement.scrollWidth, width: innerWidth };
}"""

NAMES = ['Suicide, crisis', 'Any help', 'Homeless hotline']


def one_row(strip):
    """Every number and "N more" on the same line, inside the screen, none over another."""
    boxes = strip['links'] + [strip['more']]
    assert all(abs(b['top'] - boxes[0]['top']) < 2 for b in boxes), [round(b['top']) for b in boxes]
    assert strip['docWidth'] <= strip['width'], strip['docWidth']
    for a, b in zip(boxes, boxes[1:]):
        assert a['right'] <= b['left'] + 0.5, (a['right'], b['left'])
    assert boxes[-1]['right'] <= strip['width']
    for b in boxes:
        assert b['height'] >= 44 and b['width'] >= 44, b


@check('B1b the crisis numbers are on screen while the list is still on its way, and stay when it never comes', live=False)
def strip_before_the_list(h):
    with h.session() as s:
        held = hold(s, RESOURCES)
        page = s.open(wait='.crisis-row a.crisis-line')
        strip = page.evaluate(STRIP)
        assert [l['href'] for l in strip['links']] == ['tel:988', 'tel:211', 'tel:8164744599'], strip['links']
        assert len(held) == 1 and ncards(page) == 0
        before = [round(l['top']) for l in strip['links']]
        pause(page, 3)
        held[0].fulfill(status=200, content_type='application/json', body=FIXTURE.read_text())
        page.wait_for_selector('.resource-item', timeout=15000)
        after = page.evaluate(STRIP)
        assert [round(l['top']) for l in after['links']] == before
        assert [l['href'] for l in after['links']] == ['tel:988', 'tel:211', 'tel:8164744599']
    with h.session() as s:
        s.ctx.route(RESOURCES, lambda route: route.abort())
        page = s.open(wait='.list-error')
        strip = page.evaluate(STRIP)
        assert [l['href'] for l in strip['links']] == ['tel:988', 'tel:211', 'tel:8164744599']
        assert page.locator('.crisis-more').inner_text() == '19 more'


@check('B1b a cold load shifts by no more than 0.02 in its first 8 s (was 0.088)')
def cold_load_holds_still(h):
    from harness import cls
    with h.session() as s:
        page = s.open()
        pause(page, 8)
        shift = cls(page)
        assert shift <= 0.02, f'CLS {shift:.3f}'
        print(f'      CLS {shift:.3f}')


@check('B1b at 390x664 the strip is one row with a short name under each number, named in full for a screen reader')
def strip_names(h):
    with h.session(viewport=(390, 664)) as s:
        page = s.open()
        strip = page.evaluate(STRIP)
        one_row(strip)
        assert [l['name'] for l in strip['links']] == NAMES, strip['links']
        for link in strip['links']:
            inside = link['nameBox']
            assert inside['height'] > 0 and inside['top'] >= link['top'] and inside['bottom'] <= link['bottom'] + 0.5
            assert link['label'].startswith(f"{link['number']}, {link['name']}"), link['label']
        full = ['988 Suicide & Crisis Lifeline', 'United Way 211', 'Hotline for the Homeless']
        assert [l['label'].endswith(': ' + name) for l, name in zip(strip['links'], full)] == [True] * 3
        # The browser's own accessibility tree says the same.
        tree = page.locator('.crisis-strip').aria_snapshot()
        assert 'link "988, Suicide, crisis: 988 Suicide & Crisis Lifeline"' in tree, tree
        assert page.locator('.crisis-label').is_hidden()
        assert page.locator('.crisis-strip').get_attribute('aria-label') == 'Crisis lines'


@check('B1b the strip is also one row at 375x553, 360x560 and 320x568, and no two links overlap')
def strip_narrow(h):
    for size in ((375, 553), (360, 560), (320, 568)):
        with h.session(viewport=size) as s:
            page = s.open()
            strip = page.evaluate(STRIP)
            one_row(strip)
            assert [l['name'] for l in strip['links']] == NAMES
            # Room between one name and the next, so they don't read as one sentence.
            for a, b in zip(strip['links'], strip['links'][1:]):
                assert b['left'] - a['nameBox']['right'] >= 6, (size, a['nameBox']['right'], b['left'])


# ---- B1f: the numbers and the list request are in the HTML page itself ----

MAIN_JS = re.compile(r'/static/js/main\.[0-9a-f]+\.js')
PAINTED = "performance.getEntriesByType('paint').some(e => e.name === 'first-contentful-paint')"
FIRST_LINK = "() => { const r = document.querySelector('.crisis-row a.crisis-line').getBoundingClientRect(); return {left: r.left, top: r.top, height: r.height}; }"


def open_without_script(s):
    """Load the page with its main script held back; returns (page, held routes, list requests seen)."""
    from harness import BASE_URL
    held, asked = [], []
    s.ctx.route(MAIN_JS, lambda route: held.append(route))
    s.page.on('request', lambda r: asked.append(r.url) if RESOURCES.search(r.url) else None)
    s.page.goto(BASE_URL + '/', wait_until='commit')
    s.page.wait_for_selector('.first-paint a.crisis-line', timeout=10000)
    # Measured once it is painted: before the stylesheet arrives the links exist but nothing is drawn.
    s.page.wait_for_function(PAINTED, timeout=10000)
    return s.page, held, asked


@check('B1f with the main script held back, the three numbers are on screen within 1 s and the list has been asked for', live=False)
def numbers_before_the_script(h):
    with h.session() as s:
        page, held, asked = open_without_script(s)
        painted = page.evaluate("performance.getEntriesByType('paint').find(e => e.name === 'first-contentful-paint').startTime")
        assert painted <= 1000, f'first paint at {painted:.0f} ms'
        links = page.evaluate("""[...document.querySelectorAll('#root a')].map(a => ({ href: a.getAttribute('href'),
            text: a.innerText.replace(/\\s+/g, ' ').trim(), height: a.getBoundingClientRect().height,
            seen: a.getBoundingClientRect().bottom <= innerHeight && getComputedStyle(a).visibility === 'visible' }))""")
        assert [(l['href'], l['text']) for l in links] == [
            ('tel:988', '988 Suicide, crisis'), ('tel:211', '211 Any help'), ('tel:8164744599', '(816) 474-4599 Homeless hotline')], links
        assert all(l['height'] >= 44 and l['seen'] for l in links), links
        pause(page, 1)
        # The script is still held (5 s would pass the same way), and the list is already on its way.
        assert len(held) == 1 and page.locator('.first-paint').count() == 1
        assert len(asked) == 1, asked
        print(f'      first paint at {painted:.0f} ms')
        held[0].abort()


@check('B1f when the app takes over, the first number moves by at most 8 px at 390x664 and 1280x800', live=False)
def takeover_holds_still(h):
    for phone, size in ((True, (390, 664)), (False, (1280, 800))):
        with h.session(phone=phone, viewport=size, fixture=True) as s:
            page, held, asked = open_without_script(s)
            before = page.evaluate(FIRST_LINK)
            held[0].continue_()
            page.wait_for_selector('.resource-item', timeout=30000)
            assert page.locator('.first-paint').count() == 0
            after = page.evaluate(FIRST_LINK)
            moved = max(abs(after['left'] - before['left']), abs(after['top'] - before['top']))
            assert moved <= 8, (size, before, after)
            assert len(asked) == 1, asked


@check('B1f a cold load asks for the list exactly once, in Chromium and in WebKit; /admin never does', live=False)
def one_list_request(h):
    from harness import BASE_URL
    with h.session() as s:
        asked = []
        s.page.on('request', lambda r: asked.append(r.url) if RESOURCES.search(r.url) else None)
        page = s.open()
        pause(page, 1.5)
        assert len(asked) == 1, asked
    with h.session() as s:
        asked = []
        s.page.on('request', lambda r: asked.append(r.url) if RESOURCES.search(r.url) else None)
        page = s.open('/admin', wait='.admin-app, form, input')
        pause(page, 1.5)
        assert asked == [], asked
        assert page.evaluate("window.firstList === undefined")
    # Safari's engine: it is the one that downloads a preloaded list twice.
    try:
        webkit = h.playwright.webkit.launch()
    except Exception as e:  # noqa: BLE001
        raise AssertionError('WebKit is not installed: run `playwright install webkit` in the e2e venv') from e
    try:
        for _ in range(2):
            ctx = webkit.new_context(**h.playwright.devices['iPhone 13'], service_workers='block')
            ctx.route('**/api/usage*', lambda route: route.abort())
            page = ctx.new_page()
            asked = []
            page.on('request', lambda r: asked.append(r.url) if RESOURCES.search(r.url) else None)
            page.goto(BASE_URL + '/')
            page.wait_for_selector('.resource-item', timeout=30000)
            page.wait_for_timeout(1500)
            assert len(asked) == 1, ('webkit', asked)
            ctx.close()
    finally:
        webkit.close()


@check('B1f when the early request answers 500 the page shows the error with Retry, and Retry fills the list', live=False)
def early_request_fails(h):
    with h.session() as s:
        seen = []

        def answer(route):
            seen.append(route.request.url)
            if len(seen) == 1:
                route.fulfill(status=500, content_type='application/json', body='{"error":"down"}')
            else:
                route.fulfill(status=200, content_type='application/json', body=FIXTURE.read_text())
        s.ctx.route(RESOURCES, answer)
        page = s.open(wait='.list-error')
        text = page.locator('.list-error').inner_text()
        assert "Couldn't load the list of places." in text, text
        assert len(seen) == 1 and 'No resources match' not in page.locator('body').inner_text()
        page.locator('.list-error').get_by_role('button', name='Retry').tap()
        page.wait_for_selector('.resource-item', timeout=15000)
        assert nall(page) == 267 and len(seen) == 2, (ncards(page), seen)


@check('B1f with JavaScript off the page shows the three numbers and the 211 sentence', live=False)
def without_javascript(h):
    from harness import BASE_URL
    ctx = h.browser.new_context(**h.playwright.devices['iPhone 13'], java_script_enabled=False, service_workers='block')
    try:
        page = ctx.new_page()
        page.goto(BASE_URL + '/')
        links = page.locator('#root a')
        assert [links.nth(i).get_attribute('href') for i in range(links.count())] == ['tel:988', 'tel:211', 'tel:8164744599']
        for i in range(3):
            box = links.nth(i).bounding_box()
            assert box['height'] >= 44 and box['y'] + box['height'] <= 664, box
        text = page.locator('body').inner_text()
        assert 'This page needs JavaScript to show the list. For help finding food or shelter, call 211.' in text, text
        assert 'Suicide, crisis' in text and 'Homeless hotline' in text
    finally:
        ctx.close()


# ---- B1d: the opened list ----

OPENED = """() => {
    const list = document.querySelector('.crisis-all');
    const box = e => { const r = e.getBoundingClientRect(); return {top: r.top, bottom: r.bottom, width: r.width, height: r.height}; };
    return { list: box(list), nav: box(document.querySelector('.bottom-nav')),
        links: [...list.querySelectorAll('a')].map(a => ({ ...box(a), href: a.getAttribute('href'), text: a.innerText.replace(/\\s+/g, ' ').trim() })),
        scrolls: list.scrollHeight > list.clientHeight,
        docHeight: document.documentElement.scrollHeight, height: innerHeight,
        docWidth: document.documentElement.scrollWidth, width: innerWidth };
}"""


def open_crisis_list(page):
    page.locator('.crisis-more').tap()
    page.wait_for_selector('.crisis-all')
    page.wait_for_timeout(200)
    return page.evaluate(OPENED)


@check('B1d "N more" opens every line, the three featured ones first with their names and hours')
def opened_list_has_everyone(h):
    with h.session(viewport=(390, 664)) as s:
        page = s.open()
        assert page.locator('.crisis-more').get_attribute('aria-expanded') == 'false'
        opened = open_crisis_list(page)
        assert page.locator('.crisis-more').get_attribute('aria-expanded') == 'true'
        texts = [l['text'] for l in opened['links'] if l['href'].startswith('tel:')]
        assert texts[:3] == ['988 988 Suicide & Crisis Lifeline · 24/7', '211 United Way 211 · 24/7',
                             '(816) 474-4599 Hotline for the Homeless · Call for availability'], texts[:3]
        assert len(texts) >= 21 and len(set(texts)) == len(texts), len(texts)
        assert any('Hope House' in t and '24/7 hotline' in t for t in texts)
        page.locator('.crisis-more').tap()
        assert page.locator('.crisis-all').count() == 0


@check('B1d at 390x664 and 375x553 the opened list ends above the nav, scrolls to its last row, and every link is 44 px')
def opened_list_stays_on_screen(h):
    for size in ((390, 664), (375, 553)):
        with h.session(viewport=size) as s:
            page = s.open()
            opened = open_crisis_list(page)
            assert opened['list']['bottom'] <= opened['nav']['top'], (size, opened['list'], opened['nav'])
            assert opened['list']['height'] <= size[1] / 2 + 1 and opened['scrolls'], opened['list']
            assert opened['docHeight'] <= opened['height'] and opened['docWidth'] <= opened['width'], opened
            small = [l for l in opened['links'] if l['height'] < 44 or l['width'] < 44]
            assert not small, small[:2]
            last = page.locator('.crisis-all a').last
            last.scroll_into_view_if_needed()
            page.wait_for_timeout(200)
            box, frame = last.bounding_box(), page.evaluate(OPENED)['list']
            assert box['y'] >= frame['top'] - 0.5 and box['y'] + box['height'] <= frame['bottom'] + 0.5, (size, box, frame)
            assert page.evaluate("document.documentElement.scrollTop") == 0


# ---- B1g: Safe Place is reached by text; the six printed lines ----

@check('B1g Safe Place: a text row in the opened list, a text link on its card with no address line; Hope House keeps its line', live=False)
def safe_place(h):
    from harness import card
    sms = 'sms:44357?&body=SAFE%20'
    with h.session(fixture=True, viewport=(390, 664)) as s:
        page = s.open()
        open_crisis_list(page)
        row = page.locator('.crisis-all li', has_text='Safe Place')
        text = row.inner_text()
        assert all(word in text for word in ('SAFE', '4HELP', '44357')), text
        assert row.locator('a').get_attribute('href') == sms
        assert page.locator('.crisis-all li').count() == 22
        page.locator('.crisis-more').tap()
        page.locator('.chip', has_text='Crisis').tap()
        page.wait_for_timeout(300)
        safe = card(page, 'Safe Place (Text 4HELP)')
        link = safe.locator('.card-actions a')
        assert link.count() == 1 and link.get_attribute('href') == sms, link.count()
        words = link.inner_text()
        assert 'SAFE' in words and 'ZIP' in words, words
        assert safe.locator('.address').count() == 0
        box = link.bounding_box()
        assert box['x'] >= 0 and box['x'] + box['width'] <= 390, box
        assert 'Confidential - call hotline' in card(page, 'Hope House').locator('.address').inner_text()
        link.tap()
        s.flush_usage()
        assert {'kind': 'call', 'label': '73'}.items() <= s.events('call')[-1].items(), s.events('call')


@check('B1g the printed takeaway ends with the six named crisis lines, Safe Place with what to send', live=False)
def six_printed_lines(h):
    with h.session(fixture=True, viewport=(390, 664)) as s:
        page = s.open()
        page.locator('.resource-item .print-check').first.check()
        page.locator('.takeaway-button').tap()
        page.wait_for_selector('.takeaway-footer li')
        rows = page.locator('.takeaway-footer li').all_inner_texts()
        want = ['988 Suicide & Crisis Lifeline', 'United Way 211', 'Hotline for the Homeless',
                'Domestic Violence Hotline (KC)', 'Safe Place (Text 4HELP)', 'Johnson County Street Outreach']
        assert len(rows) == 6 and all(name in row for name, row in zip(want, rows)), rows
        assert all(word in rows[4] for word in ('SAFE', '4HELP', '44357')), rows[4]


# ---- B1e: the opened list in groups ----

GROUPS_ON_SCREEN = """() => [...document.querySelectorAll('.crisis-all ul')].map(ul => [
    ul.previousElementSibling && ul.previousElementSibling.tagName === 'H3' ? ul.previousElementSibling.innerText : null,
    ul.querySelectorAll('li').length])"""


@check('B1e the opened list: three featured lines, then seven headings with their lines, 22 in all; an unknown line under "More lines"', live=False)
def opened_list_in_groups(h):
    import json
    from harness import fixture
    with h.session(fixture=True, viewport=(390, 664)) as s:
        page = s.open()
        open_crisis_list(page)
        groups = page.evaluate(GROUPS_ON_SCREEN)
        assert [g[0].upper() if g[0] else None for g in groups] == [None, 'VIOLENCE AND ABUSE', 'MENTAL HEALTH', 'YOUNG PEOPLE', 'LGBTQ+',
                                                                 'ALCOHOL AND DRUGS', 'A PLACE TO SLEEP', 'FOOD HELP'], groups
        assert [g[1] for g in groups] == [3, 7, 1, 4, 2, 3, 1, 1], groups
        names = page.locator('.crisis-all .crisis-all-name').all_inner_texts()
        assert len(names) == 22 and len(set(names)) == 22, names
        # Headings a screen reader can jump between.
        assert page.locator('.crisis-all').get_by_role('heading', level=3).count() == 7
    rows = fixture()
    made = dict(next(r for r in rows if r['id'] == 61), id=9001, name='Made-up Warm Line', phone='(816) 555-0142')
    with h.session(resources=rows + [made], viewport=(390, 664)) as s:
        page = s.open()
        open_crisis_list(page)
        groups = page.evaluate(GROUPS_ON_SCREEN)
        assert groups[-1][0].upper() == 'MORE LINES' and groups[-1][1] == 1, groups
        last = page.locator('.crisis-all ul').last.inner_text()
        assert 'Made-up Warm Line' in last, last


# ---- B1h: text and chat ----

REACH = """() => [...document.querySelectorAll('.crisis-all li')].filter(li => li.querySelector('.reach')).map(li => ({
    name: li.querySelector('.crisis-all-name').firstChild.textContent,
    text: (() => { const a = li.querySelector('.reach a[href^="sms:"]'); return a ? { href: a.getAttribute('href'), words: a.innerText.trim(), height: a.getBoundingClientRect().height } : null; })(),
    words: li.querySelector('.reach .reach-words') ? li.querySelector('.reach .reach-words').innerText.trim() : null,
    chat: (() => { const a = li.querySelector('.reach a[href^="http"]'); return a ? { href: a.getAttribute('href'), words: a.innerText.trim(), height: a.getBoundingClientRect().height, target: a.target, rel: a.rel } : null; })() }))"""

FOUR = ['988 Suicide & Crisis Lifeline', 'National Human Trafficking Hotline', 'National Runaway Safeline', 'The Trevor Project']


@check('B1h on a phone four lines in the opened list have a text link and a chat link, 44 px tall; on a computer the text is plain words', live=False)
def text_and_chat(h):
    with h.session(fixture=True, viewport=(390, 664)) as s:
        page = s.open()
        open_crisis_list(page)
        note = page.locator('.crisis-chat-note')
        assert note.inner_text() == 'No phone service? 988 also has an online chat.', note.inner_text()
        assert note.locator('a').get_attribute('href') == 'https://chat.988lifeline.org/'
        four = page.evaluate(REACH)
        assert sorted(x['name'] for x in four) == FOUR, four
        for line in four:
            assert line['text'] and line['chat'] and line['words'] is None, line
            assert line['text']['height'] >= 44 and line['chat']['height'] >= 44, line
            assert line['chat']['words'] == 'Chat online' and line['chat']['target'] == '_blank' and line['chat']['rel'] == 'noopener noreferrer'
        lifeline = next(x for x in four if x['name'].startswith('988'))
        assert (lifeline['text']['href'], lifeline['text']['words'], lifeline['chat']['href']) == ('sms:988', 'Text 988', 'https://chat.988lifeline.org/')
        trevor = next(x for x in four if x['name'] == 'The Trevor Project')
        assert (trevor['text']['href'], trevor['text']['words']) == ('sms:678678?&body=START', 'Text START to 678-678'), trevor
    with h.session(fixture=True, phone=False, viewport=(1280, 800)) as s:
        page = s.open()
        page.locator('.crisis-more').click()
        page.wait_for_selector('.crisis-all')
        four = page.evaluate(REACH)
        assert sorted(x['name'] for x in four) == FOUR, four
        for line in four:
            assert line['text'] is None and line['words'] and line['words'].startswith('Text '), line
            assert line['chat'] and line['chat']['href'].startswith('https://'), line


@check('B1h under Crisis, 988\'s card shows Call and "Text 988" on a phone; only the four (and Safe Place) have a text link; the printout says "call or text"', live=False)
def text_on_cards(h):
    from harness import card
    with h.session(fixture=True, viewport=(390, 664)) as s:
        page = s.open()
        page.locator('.chip', has_text='Crisis').tap()
        page.wait_for_timeout(300)
        actions = card(page, '988 Suicide & Crisis Lifeline').locator('.card-actions a')
        assert [(a.inner_text().strip(), a.get_attribute('href')) for a in actions.all()] == [('988', 'tel:988'), ('Text 988', 'sms:988')]
        with_text = page.evaluate("""[...document.querySelectorAll('.resource-item')].filter(c => c.querySelector('.card-actions a[href^="sms:"]'))
            .map(c => c.querySelector('h3').innerText).sort()""")
        assert with_text == sorted(FOUR + ['Safe Place (Text 4HELP)']), with_text
        others = page.evaluate("""[...document.querySelectorAll('.resource-item')].filter(c => !c.querySelector('.card-actions a[href^="sms:"]'))
            .map(c => c.querySelectorAll('.card-actions a').length)""")
        assert len(others) == 17 and set(others) == {1}, others
        actions.nth(1).tap()
        s.flush_usage()
        assert {'kind': 'call', 'label': '59'}.items() <= s.events('call')[-1].items(), s.events('call')
        page.locator('.resource-item .print-check').first.check()
        page.locator('.takeaway-button').tap()
        page.wait_for_selector('.takeaway-footer li')
        first = page.locator('.takeaway-footer li').first.inner_text()
        assert '988 · call or text' in first, first


# ---- B1c: the drift guard ----

@check('B1c check-crisis.js exits 0 against the frozen list and 1 against a doctored one', live=False)
def drift_script(h):
    import json, subprocess, tempfile
    from harness import BASE_URL, ROOT, fixture
    script = str(ROOT / 'scripts' / 'check-crisis.js')
    same = subprocess.run(['node', script, BASE_URL + '/api/resources'], capture_output=True, text=True, timeout=60)
    assert same.returncode == 0 and '22 bundled, 22 on the server' in same.stdout, (same.returncode, same.stdout, same.stderr)
    rows = [dict(r, hours='Mon-Fri 9:00am-5:00pm') if r['name'] == 'United Way 211' else r for r in fixture()]
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f:
        json.dump(rows, f)
    changed = subprocess.run(['node', script, f.name], capture_output=True, text=True, timeout=60)
    assert changed.returncode == 1 and '"United Way 211": hours are "Mon-Fri 9:00am-5:00pm"' in changed.stderr, (changed.returncode, changed.stderr)
