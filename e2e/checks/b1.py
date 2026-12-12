"""Group B, first paint: grey rows while a list loads (B1a), and the crisis
numbers that stand before anything has loaded (B1b to B1h)."""
import re
from harness import check, ncards, pause, rect, FIXTURE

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
        with h.session(phone=phone, viewport=size) as s:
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
        assert page.locator('.crisis-more').inner_text() == '18 more'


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
