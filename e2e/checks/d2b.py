"""D2b: what a thumb has to hit. The things people came for (call, directions,
details, the tick, the takeaway, the crisis numbers) are 44 x 44 px; every
other button, link and field meets WCAG 2.2's 2.5.8 (AA): 24 x 24 px, or far
enough from its neighbours."""
from harness import check, rect, set_zip
from checks.b3 import CLOCK

PHONE, WIDE = (390, 664), (1280, 800)

# Every visible target under 24 px one way, unless a 24 px circle on its centre
# touches no other target (or the circle of another small one), or it is a link
# inside a sentence. Both exceptions are the rule's own.
SMALL = """() => {
  const seen = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [role=button], .leaflet-marker-icon.leaflet-interactive')]
    .filter(e => !e.disabled && !e.closest('[inert]') && e.checkVisibility({visibilityProperty: true}))
    .map(e => { const label = e.matches('input[type=checkbox], input[type=radio]') && e.closest('label');
      const r = (label || e).getBoundingClientRect();
      return {e, r, x: r.left + r.width / 2, y: r.top + r.height / 2, small: r.width < 23.9 || r.height < 23.9}; })
    .filter(t => t.r.width > 2 && t.r.height > 2);
  const inSentence = t => getComputedStyle(t.e).display === 'inline'
    && t.e.parentElement.textContent.trim().length > t.e.textContent.trim().length + 10;
  const near = (t, o) => { if (o.small) return Math.hypot(t.x - o.x, t.y - o.y) < 24;
    const dx = Math.max(o.r.left - t.x, 0, t.x - o.r.right), dy = Math.max(o.r.top - t.y, 0, t.y - o.r.bottom);
    return Math.hypot(dx, dy) < 12; };
  return {count: seen.length, bad: seen.filter(t => t.small && !inSentence(t) && seen.some(o => o !== t && !o.e.contains(t.e) && !t.e.contains(o.e) && near(t, o)))
    .map(t => `${t.e.className || t.e.tagName} "${(t.e.textContent || t.e.value || '').trim().slice(0, 30)}" ${t.r.width.toFixed(0)}x${t.r.height.toFixed(0)}`)};
}"""


def at_least_44(page, selectors, where):
    for sel in selectors:
        boxes = page.evaluate("""s => [...document.querySelectorAll(s)].filter(e => e.checkVisibility())
          .map(e => { const r = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 40), r.width, r.height]; })""", sel)
        assert boxes, (where, sel, 'none on the page')
        short = [b for b in boxes if b[1] < 43.9 or b[2] < 43.9]
        assert short == [], (where, sel, short[:5])


@check('D2b a tap on the word "Add" ticks the place, says "Added", opens no details and picks no card; a second tap undoes it, and neither moves the card', live=False)
def tick_label(h):
    for phone, size in ((True, PHONE), (False, WIDE)):
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            item = page.locator('.resource-item').nth(1)
            name = item.locator('h3').inner_text()
            word, box = item.locator('.card-tick-word'), item.locator('.print-check')
            item.locator('.card-actions').scroll_into_view_if_needed()
            before = rect(page, '.resource-item', 1)
            assert word.inner_text() == 'Add'
            assert page.get_by_role('checkbox', name=f'Add {name} to the printed list', exact=True).count() == 1
            for want in (True, False):
                # The label's own corner the first time: not the box, not the word.
                r = rect(page, '.card-tick', 1)
                page.mouse.click(*((r['left'] + 3, r['bottom'] - 3) if want else (r['left'] + 22, r['bottom'] - 8)))
                assert box.is_checked() == want, (size, want)
                assert word.inner_text() == ('Added' if want else 'Add')
                assert page.get_by_role('checkbox', name=f'Added: {name}, on the printed list', exact=True).count() == int(want)
                assert page.locator('.sheet').count() == 0 and page.locator('.resource-item.selected').count() == 0
                assert rect(page, '.resource-item', 1) == before, (size, want)
            w, i = rect(page, '.card-tick-word', 1), rect(page, '.resource-item .resource-icon', 1)
            assert w['right'] <= i['left'] and w['left'] >= before['left'], (size, w, i)


@check('D2b every action on a card and in the details, the tick, the takeaway button and every crisis link are 44 x 44 px', live=False)
def forty_four(h):
    for phone, size in ((True, PHONE), (True, (320, 568)), (False, WIDE)):
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            at_least_44(page, ['.card-actions .action', '.card-tick', '.takeaway-button', '.crisis-line', '.crisis-more'], size)
            page.locator('.crisis-more').click()
            at_least_44(page, ['.crisis-all a', '.crisis-more'], size)
            page.locator('.crisis-more').click()
            page.locator('.resource-item').first.get_by_role('button', name='Details', exact=True).click()
            page.wait_for_selector('.sheet')
            at_least_44(page, ['.sheet-action', '.sheet-add', '.sheet-done', '.report-open'], size)


@check('D2b no other button, link or field on the public pages is under 24 x 24 px without the room around it that WCAG 2.5.8 asks for', live=False)
def sweep(h):
    found = {}

    def look(page, where):
        got = page.evaluate(SMALL)
        assert got['count'] >= 3, (where, got)
        if got['bad']:
            found[where] = got['bad'][:8]

    for phone, size in ((True, PHONE), (False, WIDE)):
        kind = 'phone' if phone else 'computer'
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            look(page, f'{kind}: the question')
            page.get_by_role('button', name='Enter a ZIP').click()
            look(page, f'{kind}: the ZIP form')
            page.get_by_role('button', name='Back', exact=True).click()
            set_zip(page)
            page.locator('.search-input').fill('food')
            page.wait_for_timeout(300)
            look(page, f'{kind}: the list')
            page.locator('.crisis-more').click()
            look(page, f'{kind}: the crisis list')
            page.locator('.crisis-more').click()
            for n in range(3):
                page.locator('.resource-item').nth(n).get_by_role('button', name='Details', exact=True).click()
                page.wait_for_selector('.sheet')
                look(page, f'{kind}: details {n}')
                page.locator('.report-open').click()
                look(page, f'{kind}: the report {n}')
                page.locator('.sheet-done').click()
                page.wait_for_selector('.sheet', state='detached')
            page.locator('.takeaway-button').first.click()
            page.wait_for_selector('.takeaway')
            look(page, f'{kind}: the takeaway')
            page.go_back()
            page.wait_for_selector('.takeaway', state='detached')
            page.get_by_role('button', name='Map', exact=True).last.click() if phone else page.get_by_role('button', name='Expand map').click()
            page.wait_for_selector('.leaflet-marker-icon')
            page.wait_for_timeout(500)
            got = page.evaluate(SMALL)
            # Markers stand where the places are, which the rule leaves out
            # ("essential"); C4e groups the ones that would overlap.
            bad = [b for b in got['bad'] if 'leaflet-marker-icon' not in b]
            if bad:
                found[f'{kind}: the map'] = bad[:8]
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            page.locator('.bottom-nav button, .header-tabs button').filter(has_text='Community').locator('visible=true').click()
            page.wait_for_timeout(700)
            look(page, f'{kind}: Community')
    assert found == {}, found
