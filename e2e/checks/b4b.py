"""B4b: a phone on its side, and larger text. All layout, so it is measured in a
browser, with the frozen list and the time fixed at Monday 10:00. One page load
serves several sizes where it can: the state survives page.set_viewport_size.

Larger text is simulated the way the study did (qa/scripts/b4-larger-text.cjs):
the type sizes are px, so a bigger root font size changes nothing; instead every
computed font size and every px line height is multiplied by 1.3."""
import re
from harness import check, set_zip
from checks.b3 import MON_1000
from checks.b1 import MAIN_JS, open_without_script

KC = {'latitude': 39.0997, 'longitude': -94.5786, 'accuracy': 50}
SIDE = ((667, 375), (740, 360))
BIG_ROOMY = ((390, 664), (360, 640))
BIG_SHORT = ((375, 553), (320, 568))

# The geometry of the first screen on its side.
SIDE_JS = """() => {
  const q = (s) => document.querySelector(s);
  const box = (e) => { const r = e.getBoundingClientRect(); return {top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height}; };
  return {
    header: box(q('.header')), strip: box(q('.crisis-strip')), nav: box(q('.bottom-nav')),
    view: box(q('.view-row')), sw: box(q('.view-switch')), card: box(q('.resource-item')),
    lines: [...document.querySelectorAll('.crisis-line, .crisis-more')].map(box),
    brand: box(q('.header h1')), actions: [...document.querySelectorAll('.header-action')].map(box),
    buttons: [...document.querySelectorAll('.bottom-nav button')].map((b) => ({...box(b),
      iconRight: box(b.querySelector('svg')).right, wordLeft: box(b.querySelector('span')).left,
      iconTop: box(b.querySelector('svg')).top, wordTop: box(b.querySelector('span')).top, word: b.innerText.trim()})),
    sideways: document.documentElement.scrollWidth - innerWidth,
    w: innerWidth, h: innerHeight };
}"""

# Every computed font size and px line height times 1.3, as the study did.
BIGGER = """() => {
  const K = 1.3, els = [...document.querySelectorAll('body *')];
  els.forEach((e) => { e.style.removeProperty('font-size'); e.style.removeProperty('line-height'); });
  const f = els.map((e) => parseFloat(getComputedStyle(e).fontSize));
  const lh = els.map((e) => getComputedStyle(e).lineHeight);
  els.forEach((e, i) => {
    e.style.setProperty('font-size', f[i] * K + 'px', 'important');
    if (lh[i].endsWith('px')) e.style.setProperty('line-height', parseFloat(lh[i]) * K + 'px', 'important'); }); }"""
SMALLER = """() => document.querySelectorAll('body *').forEach((e) => { e.style.removeProperty('font-size'); e.style.removeProperty('line-height'); })"""

# What larger text did to the first screen: what is cut, what overlaps, what runs off.
BIG_JS = """() => {
  const q = (s) => document.querySelector(s);
  const box = (e) => { const r = e.getBoundingClientRect(); return {top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width}; };
  const W = innerWidth;
  const above = (e) => e.getBoundingClientRect().top < q('.bottom-nav').getBoundingClientRect().top;
  const visible = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  // A box that hides what overflows it and is too small for its own content: a cut word. The
  // head, the strip and the first card only; text that a card clamps to some lines on purpose
  // (-webkit-line-clamp) and the visually-hidden text are meant to be cut.
  const scope = [...document.querySelectorAll('.header, .crisis-strip, .find-head, .resource-item:first-of-type')]
    .flatMap((r) => [r, ...r.querySelectorAll('*')]);
  const cut = scope.filter((e) => {
    if (!visible(e) || e.closest('.leaflet-container') || e.closest('.visually-hidden')) return false;
    const s = getComputedStyle(e);
    if (e.tagName === 'SELECT' || e.tagName === 'INPUT' || s.webkitLineClamp !== 'none') return false;
    if (e.classList.contains('visually-hidden') || e.classList.contains('crisis-all')) return false;
    const hides = s.overflowX !== 'visible' || s.overflowY !== 'visible';
    return hides && (e.scrollWidth - e.clientWidth > 1 || e.scrollHeight - e.clientHeight > 1);
  }).map((e) => e.className || e.tagName);
  // Text that runs out of the screen's edge.
  const off = [...document.querySelectorAll('.App *')].filter((e) => {
    if (!visible(e) || e.closest('.leaflet-container') || e.closest('.crisis-all')) return false;
    const r = e.getBoundingClientRect();
    if (e.closest('.find-column') && r.top > q('.bottom-nav').getBoundingClientRect().top) return false;
    return r.right > W + 1 || r.left < -1;
  }).map((e) => e.className || e.tagName);
  // Two things of the same row drawn over each other.
  const over = [];
  for (const sel of ['.header', '.crisis-row', '.view-row', '.location-bar', '.chip-row', '.header-right']) {
    const p = q(sel); if (!p) continue;
    const kids = [...p.children].filter(visible).map((c) => [c, box(c)]);
    for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
      const a = kids[i][1], b = kids[j][1];
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 1 && h > 1) over.push([sel, kids[i][0].className || kids[i][0].tagName, kids[j][0].className || kids[j][0].tagName]);
    } }
  const lines = [...document.querySelectorAll('.crisis-line, .crisis-more')];
  const fields = [...document.querySelectorAll('.search-input, .location-zip, .radius-select')].map((e) => parseFloat(getComputedStyle(e).fontSize));
  return {
    sideways: document.documentElement.scrollWidth - innerWidth, cut, off, over, fields,
    crisis: lines.map((e) => ({...box(e), text: e.innerText.replace(/\\s+/g, ' ').trim(), clipped: e.scrollWidth - e.clientWidth})),
    crisisBottom: Math.max(...lines.map((e) => box(e).bottom)),
    header: box(q('.header')).height, strip: box(q('.crisis-strip')).height,
    sw: q('.view-switch') ? box(q('.view-switch')) : null, nav: box(q('.bottom-nav')),
    card: box(q('.resource-item')), name: box(q('.resource-item h3')),
    badge: box(q('.resource-item .badge-row')), w: W, h: innerHeight, shown: lines.every(above) };
}"""


def asked(h, size):
    return h.session(phone=True, fixture=True, viewport=size, clock=MON_1000, geolocation=KC)


def look(page, size):
    page.set_viewport_size({'width': size[0], 'height': size[1]})
    page.wait_for_timeout(300)
    return page.evaluate(SIDE_JS)


@check('B4b on its side at 667x375 and 740x360: the header and the crisis strip share one 49 px row, the List/Map switch ends above the nav, every nav button is at least 44 px with its icon beside its word, and nothing scrolls sideways', live=False)
def on_its_side(h):
    with asked(h, SIDE[0]) as s:
        page = s.open()
        for state in ('question', 'skipped'):
            if state == 'skipped':
                page.get_by_role('button', name='Skip').click()
                page.wait_for_selector('.location-bar-settled')
            for size in SIDE:
                m = look(page, size)
                where = (state, size)
                assert m['sideways'] <= 0, (where, m['sideways'])
                # One row: the header, then the strip, both 49 px, no overlap, the strip reaching the screen's edge.
                assert abs(m['header']['height'] - 49) <= 1 and abs(m['strip']['height'] - 49) <= 1, (where, m['header'], m['strip'])
                assert abs(m['header']['top'] - m['strip']['top']) <= 1 and m['strip']['left'] >= m['header']['right'] - 0.5, (where, m['header'], m['strip'])
                assert abs(m['strip']['right'] - size[0]) <= 1, (where, m['strip'])
                # Everything in the row is whole: the brand, "Start over", the theme button, the four crisis targets.
                for e in [m['brand'], *m['actions'], *m['lines']]:
                    assert e['top'] >= -0.5 and e['bottom'] <= 49 + 0.5 and e['left'] >= -0.5 and e['right'] <= size[0] + 0.5, (where, e)
                row = sorted(m['lines'], key=lambda e: e['left'])
                assert len(row) == 4, row
                for a, b in zip(row, row[1:]):
                    assert b['left'] - a['right'] >= 4, (where, a, b)
                # The title and "Start over" are apart, and the theme button ends before the strip begins.
                assert m['actions'][0]['left'] - m['brand']['right'] >= 4, (where, m['brand'], m['actions'][0])
                assert m['actions'][-1]['right'] <= m['strip']['left'] + 0.5, (where, m['actions'], m['strip'])
                # The nav: 45 px, two buttons at least 44 px tall, icon then word on one line.
                assert m['nav']['height'] <= 46, (where, m['nav'])
                assert len(m['buttons']) == 2, m['buttons']
                for b in m['buttons']:
                    assert b['height'] >= 44 - 0.5, (where, b)
                    assert b['iconRight'] <= b['wordLeft'] + 0.5 and abs((b['iconTop'] + 10) - (b['wordTop'] + 8)) < 14, (where, b)
                assert [b['word'] for b in m['buttons']] == ['Find', 'Community']
                # The switch is whole and above the nav's top; recorded: the first card's top.
                assert m['view']['bottom'] <= m['nav']['top'], (where, m['view'], m['nav'])
                assert m['sw']['bottom'] <= m['nav']['top'], (where, m['sw'], m['nav'])
                page.wait_for_timeout(500)
                card = page.evaluate("document.querySelector('.resource-item').getBoundingClientRect().top")
                print(f'B4b {size[0]}x{size[1]} {state}: row 49, switch ends {m["sw"]["bottom"]:.0f}, nav top {m["nav"]["top"]:.0f}, first card top {card:.0f}')
    # With Safari's bars: 667x331, recorded only.
    with asked(h, (667, 331)) as s:
        page = s.open()
        m = look(page, (667, 331))
        assert m['sideways'] <= 0, m['sideways']
        print(f'B4b 667x331 (recorded): switch ends {m["sw"]["bottom"]:.0f}, nav top {m["nav"]["top"]:.0f}')


@check('B4b on its side at 640x360 the numbers still share the row with the header; at 568x320 and 480x320 they wrap to more lines and nothing is cut, overlapping or sideways', live=False)
def side_widths(h):
    with asked(h, (667, 375)) as s:
        page = s.open()
        for size in ((640, 360), (568, 320), (480, 320)):
            m = look(page, size)
            where = size
            assert m['sideways'] <= 0, (where, m['sideways'])
            one_row = abs(m['header']['height'] - 49) <= 1
            assert one_row == (size[0] >= 640), (where, m['header'])
            for e in [m['brand'], *m['actions'], *m['lines']]:
                assert e['left'] >= -0.5 and e['right'] <= size[0] + 0.5 and e['top'] >= -0.5 and e['bottom'] <= m['header']['bottom'] + 0.5, (where, e, m['header'])
            lines = m['lines']
            for i, a in enumerate(lines):
                for b in lines[i + 1:]:
                    wide = min(a['right'], b['right']) - max(a['left'], b['left'])
                    high = min(a['bottom'], b['bottom']) - max(a['top'], b['top'])
                    assert not (wide > 1 and high > 1), (where, a, b)
            print(f'B4b {size[0]}x{size[1]}: header {m["header"]["height"]:.0f} px tall, view row ends {m["view"]["bottom"]:.0f}, nav top {m["nav"]["top"]:.0f}')


@check('B4b at 360x320 (an upright phone whose page shrank for the keyboard) with a ZIP being typed: the page is 360 px wide, the header and the strip are stacked, and the ZIP field ends above the nav', live=False)
def keyboard_shrunk(h):
    with asked(h, (360, 320)) as s:
        page = s.open()
        page.get_by_role('button', name='Enter a ZIP').click()
        page.locator('#zip-input').fill('6412')
        page.locator('#zip-input').focus()
        page.wait_for_timeout(300)
        m = page.evaluate("""() => { const q = (s) => document.querySelector(s); const r = (e) => e.getBoundingClientRect();
          const col = q('.find-column'), zip = q('#zip-input'), nav = r(q('.bottom-nav'));
          zip.scrollIntoView({block: 'nearest'});
          return {sideways: document.documentElement.scrollWidth - innerWidth, w: innerWidth,
            header: r(q('.header')), strip: r(q('.crisis-strip')), zip: r(zip), nav, grid: getComputedStyle(q('.App')).display}; }""")
        assert m['sideways'] <= 0 and m['w'] == 360, m
        assert m['grid'] == 'flex', m['grid']
        assert m['strip']['top'] >= m['header']['bottom'] - 1 and abs(m['strip']['left']) <= 1, (m['header'], m['strip'])
        assert m['zip']['bottom'] <= m['nav']['top'], (m['zip'], m['nav'])
        print(f'B4b 360x320 typing a ZIP: field ends {m["zip"]["bottom"]:.0f}, nav top {m["nav"]["top"]:.0f}')


@check('B4b on its side the opened crisis list is a panel from the row to the nav that scrolls in itself, "Hide" stays reachable and closes it, and the page behind does not move', live=False)
def side_crisis_list(h):
    with asked(h, SIDE[0]) as s:
        page = s.open()
        page.get_by_role('button', name='Skip').click()
        page.wait_for_selector('.location-bar-settled')
        before = page.evaluate("document.querySelector('.resource-item').getBoundingClientRect().top")
        for size in SIDE:
            page.set_viewport_size({'width': size[0], 'height': size[1]})
            page.wait_for_timeout(250)
            page.get_by_role('button', name='19 more').click()
            page.wait_for_selector('.crisis-all')
            m = page.evaluate("""() => { const q = (s) => document.querySelector(s); const r = (e) => e.getBoundingClientRect();
              const all = q('.crisis-all'), hide = [...document.querySelectorAll('.crisis-more')][0];
              const last = [...all.querySelectorAll('a')].pop();
              return {all: r(all), nav: r(q('.bottom-nav')), strip: r(q('.crisis-strip')), hide: r(hide), hideText: hide.innerText.trim(),
                scrolls: all.scrollHeight > all.clientHeight, sideways: document.documentElement.scrollWidth - innerWidth,
                card: r(q('.resource-item')).top, atTop: document.elementFromPoint(r(hide).left + 5, r(hide).top + 5) === hide,
                firstRow: r(all.querySelector('a')), w: innerWidth}; }""")
            assert m['hideText'] == 'Hide', m
            assert m['all']['top'] >= m['strip']['bottom'] - 4 and m['all']['bottom'] <= m['nav']['top'] + 0.5, (size, m['all'], m['strip'], m['nav'])
            assert m['all']['left'] >= -0.5 and m['all']['right'] <= size[0] + 0.5 and m['sideways'] <= 0, (size, m['all'])
            assert m['scrolls'], (size, 'the list scrolls in itself')
            assert m['hide']['height'] >= 44 - 0.5 and m['atTop'] and m['hide']['bottom'] <= m['strip']['bottom'] + 0.5, (size, m['hide'])
            assert m['firstRow']['height'] >= 44 - 0.5, (size, m['firstRow'])
            assert abs(m['card'] - before) <= 1, (size, m['card'], before)
            # Scrolled to its end, the last row is whole and above the nav.
            page.evaluate("document.querySelector('.crisis-all').scrollTop = 99999")
            page.wait_for_timeout(100)
            tail = page.evaluate("""() => { const a = [...document.querySelectorAll('.crisis-all a')].pop().getBoundingClientRect();
              const all = document.querySelector('.crisis-all').getBoundingClientRect(); return {a: a.bottom, all: all.bottom, nav: document.querySelector('.bottom-nav').getBoundingClientRect().top}; }""")
            assert tail['a'] <= tail['all'] + 1 and tail['all'] <= tail['nav'] + 0.5, (size, tail)
            page.get_by_role('button', name='Hide').click()
            page.wait_for_timeout(200)
            assert page.locator('.crisis-all').count() == 0
            print(f'B4b {size[0]}x{size[1]} opened list: {m["all"]["top"]:.0f} to {m["all"]["bottom"]:.0f}, nav top {m["nav"]["top"]:.0f}')


def settle(page, state):
    if state == 'zip form':
        page.get_by_role('button', name='Enter a ZIP').click()
        page.wait_for_selector('#zip-input')
    elif state == 'zip':
        page.locator('#zip-input').fill('64127')
        page.locator('#zip-input').press('Enter')
        page.wait_for_selector('.location-bar-settled', timeout=10000)
    elif state == 'skipped':
        page.get_by_role('button', name='Change').click()
        page.get_by_role('button', name='Skip').click()
        page.wait_for_selector('.location-bar-settled')
    page.wait_for_timeout(300)


def bigger(page, size):
    page.set_viewport_size({'width': size[0], 'height': size[1]})
    page.wait_for_timeout(250)
    page.evaluate(BIGGER)
    page.wait_for_timeout(150)
    return page.evaluate(BIG_JS)


def judge(m, where, roomy):
    """What larger text must not do. Returns the list of failures, so one run names them all."""
    bad = []
    if m['sideways'] > 0:
        bad.append((where, 'sideways', m['sideways']))
    if m['cut']:
        bad.append((where, 'a box cuts its own words', m['cut']))
    if m['off']:
        bad.append((where, 'something runs off the screen', m['off']))
    if m['over']:
        bad.append((where, 'two things overlap', m['over']))
    if not (m['fields'] and all(abs(f - 20.8) < 0.2 for f in m['fields'])):
        bad.append((where, 'fields are not 20.8 px', m['fields']))
    # The crisis numbers show whole: inside the screen, not clipped, whatever the line count.
    if len(m['crisis']) != 4 or [c['text'].split(' ')[0] for c in m['crisis']][:2] != ['988', '211']:
        bad.append((where, 'the crisis row', m['crisis']))
    for c in m['crisis']:
        if not (c['left'] >= -0.5 and c['right'] <= m['w'] + 0.5 and c['clipped'] <= 1 and c['height'] >= 44 - 0.5):
            bad.append((where, 'a crisis target is cut', c))
    if roomy:
        if m['sw']['bottom'] > m['nav']['top']:
            bad.append((where, 'the switch ends below the nav top', m['sw']['bottom'], m['nav']['top']))
        if m['crisisBottom'] > m['nav']['top']:
            bad.append((where, 'the crisis numbers end below the nav top', m['crisisBottom'], m['nav']['top']))
    return bad


@check('B4b larger text (every font size and px line height x 1.3, fields 20.8 px) at 390x664 and 360x640: nothing scrolls sideways, is cut, overlaps or runs off, and the crisis numbers and the List/Map switch end above the nav; at 375x553 and 320x568 the numbers show whole (the switch is recorded)', live=False)
def larger_text(h):
    got, problems = {}, []
    for state in ('question', 'zip form', 'zip', 'skipped'):
        with asked(h, BIG_ROOMY[0]) as s:
            page = s.open()
            for step in {'question': [], 'zip form': ['zip form'], 'zip': ['zip form', 'zip'], 'skipped': ['skipped']}[state]:
                if step == 'skipped':
                    page.get_by_role('button', name='Skip').click()
                    page.wait_for_selector('.location-bar-settled')
                    page.wait_for_timeout(300)
                else:
                    settle(page, step)
            for size in BIG_ROOMY + BIG_SHORT:
                m = bigger(page, size)
                problems += judge(m, (state, size), size in BIG_ROOMY)
                got[(state, size)] = (round(m['card']['top']), round(m['sw']['bottom']), round(m['nav']['top']), round(m['header']), round(m['strip']))
                page.evaluate(SMALLER)
    for size in BIG_ROOMY + BIG_SHORT:
        print(f'B4b larger text {size[0]}x{size[1]} first card top / switch end / nav top / header / strip: ' + '; '.join(
            f'{st} {got[(st, size)]}' for st in ('question', 'zip form', 'zip', 'skipped')))
    assert not problems, problems


MAIN_CSS = re.compile(r'/static/css/main\.[0-9a-f]+\.css')
FIRST_NUMBER = "() => { const r = document.querySelector('.crisis-row a.crisis-line').getBoundingClientRect(); return {left: r.left, top: r.top}; }"
STATIC_ROW = """() => { const r = (s) => document.querySelector(s).getBoundingClientRect();
  const h = r('.first-paint .header'), c = r('.first-paint .crisis-strip'), a = r('.first-paint a.crisis-line');
  return {header: {top: h.top, bottom: h.bottom, right: h.right}, strip: {top: c.top, bottom: c.bottom, left: c.left}, number: {left: a.left, top: a.top},
    display: getComputedStyle(document.querySelector('.first-paint')).display, w: innerWidth}; }"""


@check('B4b with the main script held back 5 s at 667x375, the first crisis number moves by at most 8 px when the app takes over; with the stylesheet held back as well, the page\'s own <style> already puts the header and the strip in one row', live=False)
def static_paint_side(h):
    with h.session(phone=True, viewport=SIDE[0], fixture=True) as s:
        page, held, asked_for = open_without_script(s)
        before = page.evaluate(FIRST_NUMBER)
        page.wait_for_timeout(5000)
        assert len(held) == 1 and page.locator('.first-paint').count() == 1
        held[0].continue_()
        page.wait_for_selector('.resource-item', timeout=30000)
        assert page.locator('.first-paint').count() == 0
        after = page.evaluate(FIRST_NUMBER)
        moved = max(abs(after['left'] - before['left']), abs(after['top'] - before['top']))
        assert moved <= 8, (before, after)
        print(f'B4b static first paint at 667x375: the first number moved {moved:.1f} px')
    # The same page with the app's stylesheet held back too: nothing but the <style> in index.html decides
    # where things stand. (A browser does not paint before that stylesheet arrives, so this is the layout
    # the page would have if it were slow or failed; the check is that the rule is there and the same.)
    with h.session(phone=True, viewport=SIDE[0], fixture=True) as s:
        script, sheet = [], []
        s.ctx.route(MAIN_JS, lambda route: script.append(route))
        s.ctx.route(MAIN_CSS, lambda route: sheet.append(route))
        from harness import BASE_URL
        s.page.goto(BASE_URL + '/', wait_until='commit')
        s.page.wait_for_selector('.first-paint a.crisis-line', state='attached', timeout=10000)
        s.page.wait_for_timeout(300)
        assert len(sheet) == 1 and len(script) == 1, (len(sheet), len(script))
        m = s.page.evaluate(STATIC_ROW)
        assert m['display'] == 'grid', m
        assert abs(m['header']['top'] - m['strip']['top']) <= 1 and m['strip']['left'] >= m['header']['right'] - 0.5, m
        assert m['number']['left'] >= m['strip']['left'] - 0.5 and m['number']['top'] < m['header']['bottom'], m
        # Where the numbers stand without the stylesheet, against with it (recorded).
        sheet[0].continue_()
        s.page.wait_for_timeout(500)
        styled = s.page.evaluate(STATIC_ROW)
        print(f'B4b static first number without the stylesheet ({m["number"]["left"]:.0f}, {m["number"]["top"]:.0f}), with it ({styled["number"]["left"]:.0f}, {styled["number"]["top"]:.0f})')
        script[0].abort()
