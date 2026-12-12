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
