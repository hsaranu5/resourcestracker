"""B4: the first card above the fold on phones. Everything here is layout, so it is
measured in a browser: where the first card's name and badge end against the bottom
nav's top, the rows of the head, 44 px targets, the header's words, and the 100dvh
rules. The time is fixed at Monday 10:00 and the list is the frozen one."""
import re
from harness import check, rect
from checks.b3 import MON_1000
from checks.b1 import open_without_script

SIZES = ((390, 664), (375, 667), (360, 740), (360, 640))
STATES = ('question', 'zip', 'open')

# The first card, the nav and the chips, read in one go. A chip's row is told by its
# middle: "Open now" is 44 px tall in a 33 px row, so its top is not its row's.
FOLD = """() => {
  const q = (s) => document.querySelector(s);
  const card = q('.resource-item');
  const box = (e) => { const r = e.getBoundingClientRect(); return {top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height}; };
  const rows = new Set([...document.querySelectorAll('.find-controls .chip-row .chip')].map((c) => {
    const r = c.getBoundingClientRect(); return Math.round((r.top + r.height / 2) / 12); }));
  const crisis = [...document.querySelectorAll('.find-controls .chip')].find((c) => /Crisis/.test(c.textContent));
  const controls = [...document.querySelectorAll('.location-row button, .location-row input')];
  const count = q('.found-count');
  return {
    card: box(card), h3: box(card.querySelector('h3')), badge: box(card.querySelector('.badge-row')),
    nav: box(q('.bottom-nav')), head: box(q('.find-head')), header: box(q('.header')),
    chips: document.querySelectorAll('.find-controls .chip-row .chip').length, rows: rows.size,
    crisis: box(crisis), tops: controls.map((e) => e.getBoundingClientRect().top),
    count: box(count), countText: count.innerText.trim(), view: {w: innerWidth, h: innerHeight},
    sideways: document.documentElement.scrollWidth - innerWidth,
    columnSideways: q('.find-column').scrollWidth - q('.find-column').clientWidth };
}"""


def state_page(s, state):
    page = s.open()
    if state == 'zip':
        page.get_by_role('button', name='Enter a ZIP').click()
        page.wait_for_selector('#zip-input')
    elif state == 'open':
        page.locator('button.chip-switch').click()
    page.wait_for_timeout(400)
    return page


@check('B4 at 390x664, 375x667, 360x740 and 360x640, cold, with the ZIP form open and with "Open now" on: the first card\'s name and badge end above the nav, the location controls share one row, the chips take three rows, the count shows and nothing scrolls sideways', live=False)
def above_the_fold(h):
    got = {}
    for size in SIZES:
        for state in STATES:
            with h.session(phone=True, fixture=True, viewport=size, clock=MON_1000) as s:
                page = state_page(s, state)
                m = page.evaluate(FOLD)
                where = (size, state)
                assert m['h3']['bottom'] <= m['nav']['top'], (where, m['h3'], m['nav'])
                assert m['badge']['bottom'] <= m['nav']['top'], (where, m['badge'], m['nav'])
                assert m['chips'] == 10 and m['rows'] == 3, (where, m['chips'], m['rows'])
                assert len(m['tops']) >= 3 and max(m['tops']) - min(m['tops']) <= 1, (where, m['tops'])
                # The count is drawn: words, inside the screen and above the nav.
                assert re.search(r'\d', m['countText']), (where, m['countText'])
                assert m['count']['top'] >= 0 and m['count']['bottom'] <= m['nav']['top'], (where, m['count'])
                assert m['count']['left'] >= 0 and m['count']['right'] <= m['view']['w'], (where, m['count'])
                assert m['sideways'] <= 0 and m['columnSideways'] <= 0, (where, m['sideways'], m['columnSideways'])
                if state == 'open':
                    assert page.locator('button.chip-switch').get_attribute('aria-pressed') == 'true'
                if state == 'zip':
                    assert page.locator('#zip-input').is_visible()
                got[where] = (round(m['card']['top']), round(m['h3']['bottom']), round(m['badge']['bottom']), round(m['nav']['top']))
    print('B4 first card top / h3 end / badge end / nav top: ' + str(got))


@check('B4 the Crisis chip stands inside the screen above the bottom nav at 390x664, 375x667, 360x740 and 360x640, in all three states', live=False)
def crisis_chip_on_screen(h):
    for size in SIZES:
        for state in STATES:
            with h.session(phone=True, fixture=True, viewport=size, clock=MON_1000) as s:
                page = state_page(s, state)
                m = page.evaluate(FOLD)
                c = m['crisis']
                assert c['top'] >= 0 and c['left'] >= 0 and c['right'] <= m['view']['w'], (size, state, c)
                assert c['bottom'] <= m['nav']['top'], (size, state, c, m['nav'])


@check('B4 the location pills, both switch buttons, "Take list", every crisis number and "N more" are at least 44 px tall (cold, and with the ZIP form open)', live=False)
def targets_44(h):
    for size in ((390, 664), (360, 640)):
        for state in ('question', 'zip'):
            with h.session(phone=True, fixture=True, viewport=size, clock=MON_1000) as s:
                page = state_page(s, state)
                # The asking row's other answers ("Enter a ZIP", "Skip", "Cancel") are text links, not
                # pills: they are what a thumb meets, so they are what is measured.
                sel = ['.location-primary', '.location-textlink', '.view-half', '.takeaway-button', '.crisis-line', '.crisis-more']
                for one in sel:
                    n = page.locator(one).count()
                    assert n >= 1, (size, state, one)
                    for i in range(n):
                        box = rect(page, one, i)
                        assert box['height'] >= 44 - 0.5, (size, state, one, i, box['height'])
                assert page.locator('.view-half').count() == 2
                assert page.locator('.crisis-line').count() == 3


@check('B4 at 390x664, typing "food" in the search box and pressing Enter leaves the first card\'s name and badge above the nav', live=False)
def search_enter_fold(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        page = s.open()
        page.locator('.search-input').click()
        page.keyboard.type('food')
        page.wait_for_timeout(400)
        page.keyboard.press('Enter')
        page.wait_for_timeout(400)
        m = page.evaluate(FOLD)
        assert page.locator('.search-input').input_value() == 'food'
        assert m['h3']['bottom'] <= m['nav']['top'], (m['h3'], m['nav'])
        assert m['badge']['bottom'] <= m['nav']['top'], (m['badge'], m['nav'])
        print(f"B4 after Enter on 'food': first card top {round(m['card']['top'])}, badge end {round(m['badge']['bottom'])}, nav {round(m['nav']['top'])}")


STYLES = """() => { const out = {};
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch (e) { continue; }
    for (const r of rules) if (r.selectorText === '#root' || r.selectorText === '.App') out[r.selectorText] = r.style.height;
  }
  return out; }"""


def rule_body(css, selector):
    m = re.search(r'(?:^|[}\s,])' + re.escape(selector) + r'\{([^}]*)\}', css)
    assert m, selector
    return m.group(1)


@check('B4 the rules for #root and .App end in height 100dvh, and the built main.css keeps height:100vh before height:100dvh in both', live=False)
def dvh_rules(h):
    with h.session(phone=True, fixture=True, viewport=(390, 664), clock=MON_1000) as s:
        page = s.open()
        got = page.evaluate(STYLES)
        assert got == {'#root': '100dvh', '.App': '100dvh'}, got
        href = page.evaluate("[...document.styleSheets].map(s => s.href).filter(Boolean).find(h => /main\\.[0-9a-f]+\\.css/.test(h))")
        css = page.evaluate("(h) => fetch(h).then(r => r.text())", href)
        for selector in ('#root', '.App'):
            body = rule_body(css, selector)
            parts = [d for d in body.split(';') if d.startswith('height:')]
            assert parts == ['height:100vh', 'height:100dvh'], (selector, body)


HEADER = """() => { const r = (e) => e.getBoundingClientRect();
  const b = document.querySelector('.header-action'); const lab = b.querySelector('.header-action-label');
  const theme = document.querySelector('.header-action-icon');
  return {header: r(document.querySelector('.header')).height, text: b.innerText.trim(),
    words: getComputedStyle(lab).display, label: r(lab).width, button: {left: r(b).left, right: r(b).right, height: r(b).height},
    brand: r(document.querySelector('.header-brand')).right, theme: {width: r(theme).width, height: r(theme).height, left: r(theme).left},
    right: r(document.querySelector('.header')).right, sideways: document.documentElement.scrollWidth - innerWidth }; }"""


@check('B4 the header\'s button reads "Start over" at 390x664, 375, 360 and 320x568, 44 px tall, clear of the title and the theme button, and the header is 65 px at 390x664 (49 px at 320x568, B4c)', live=False)
def start_over_words(h):
    for size in ((390, 664), (375, 667), (360, 640), (320, 568)):
        with h.session(phone=True, fixture=True, viewport=size, clock=MON_1000) as s:
            page = s.open()
            m = page.evaluate(HEADER)
            assert m['text'] == 'Start over' and m['words'] != 'none' and m['label'] > 40, (size, m)
            assert abs(m['button']['height'] - 44) <= 0.5, (size, m)
            assert m['brand'] + 8 <= m['button']['left'], (size, m)
            assert m['button']['right'] <= m['theme']['left'], (size, m)
            assert abs(m['theme']['width'] - 44) <= 0.5, (size, m)
            assert m['sideways'] <= 0, (size, m)
            # Under 600 px tall B4c takes the header to 49 px (2 px of padding).
            assert abs(m['header'] - (65 if size[1] >= 600 else 49)) <= 1, (size, m['header'])
            assert page.get_by_role('button', name='Start over').count() == 1
            print(f"B4 header at {size[0]}x{size[1]}: {round(m['header'])} px, title ends {round(m['brand'])}, button {round(m['button']['left'])} to {round(m['button']['right'])}")


STATIC = "() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return {header: r('.header').height, strip: r('.crisis-strip').top, stripH: r('.crisis-strip').height}; }"


@check('B4 the static first paint keeps the header 65 px and the crisis strip where the app puts it (+-1 px) at 390x664 and 320x568', live=False)
def static_paint_matches(h):
    for size in ((390, 664), (320, 568)):
        with h.session(phone=True, viewport=size, fixture=True) as s:
            page, held, asked = open_without_script(s)
            before = page.evaluate(STATIC)
            held[0].continue_()
            page.wait_for_selector('.resource-item', timeout=30000)
            assert page.locator('.first-paint').count() == 0
            after = page.evaluate(STATIC)
            for k in before:
                assert abs(before[k] - after[k]) <= 1, (size, k, before, after)
