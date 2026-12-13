"""B4c: the settled location row and the short screens. The radius is one select
at the row's start; under 600 px tall the header and the crisis strip are 49 px
and the card's badge stands above its name (by CSS alone). All layout, so it is
measured in a browser at the time fixed at Monday 10:00 and with the frozen list.
One page load serves several sizes: the state survives page.set_viewport_size."""
from harness import check, set_zip
from checks.b3 import MON_1000, SUN_2200, chip, set_radius
from checks.b1 import open_without_script

KC = {'latitude': 39.0997, 'longitude': -94.5786, 'accuracy': 50}
ROOMY = ((390, 664), (375, 667), (360, 740), (360, 640))
SHORT = ((375, 553), (360, 560))
ALL_SIZES = ROOMY + SHORT + ((320, 568),)

# Everything the bullets measure, in one go.
MEASURE = """() => {
  const q = (s) => document.querySelector(s);
  const box = (e) => { const r = e.getBoundingClientRect(); return {top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height}; };
  const card = q('.resource-item'), h3 = card.querySelector('h3'), badge = card.querySelector('.badge-row');
  const rows = new Set([...document.querySelectorAll('.find-controls .chip-row .chip')].map((c) => {
    const r = c.getBoundingClientRect(); return Math.round((r.top + r.height / 2) / 12); }));
  const sel = q('.radius-select'), change = q('.location-bar-settled .location-link'), count = q('.found-count');
  const lh = parseFloat(getComputedStyle(h3).lineHeight);
  return {
    card: box(card), h3: box(h3), badge: box(badge), nav: box(q('.bottom-nav')), header: box(q('.header')).height,
    strip: box(q('.crisis-strip')).height, line1: box(h3).top + lh, chips: rows.size,
    select: sel ? {box: box(sel), font: parseFloat(getComputedStyle(sel).fontSize)} : null,
    change: change ? box(change) : null,
    countText: count.innerText.trim(), count: box(count),
    nameFirst: !!(h3.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING),
    sideways: document.documentElement.scrollWidth - innerWidth,
    targets: [...document.querySelectorAll('.header-action, .crisis-line, .crisis-more')].map((e) => box(e).height),
    words: q('.location-bar-settled') ? q('.location-bar-settled > span').innerText.trim() : null,
    view: {w: innerWidth, h: innerHeight} };
}"""


def measure(page, size):
    page.set_viewport_size({'width': size[0], 'height': size[1]})
    page.wait_for_timeout(250)
    return page.evaluate(MEASURE)


def row_of(m):
    return (round(m['card']['top']), round(m['badge']['bottom']), round(m['h3']['bottom']), round(m['line1']), round(m['nav']['top']))


def check_fold(m, where):
    """The bullets that hold at every size: the badge and the name's first line end above the nav."""
    assert m['badge']['bottom'] <= m['nav']['top'], (where, 'badge', m['badge'], m['nav'])
    assert m['line1'] <= m['nav']['top'], (where, 'first line', m['line1'], m['nav'])
    assert m['sideways'] <= 0, (where, m['sideways'])
    assert m['count']['top'] >= 0 and m['count']['bottom'] <= m['nav']['top'], (where, m['count'])
    assert m['count']['left'] >= 0 and m['count']['right'] <= m['view']['w'], (where, m['count'])
    assert any(c.isdigit() for c in m['countText']), (where, m['countText'])


def settled_checks(m, where, state):
    if state == 'skipped':
        assert m['select'] is None and m['words'] == 'No distances', (where, m['select'], m['words'])
    else:
        want = 'Near 64127' if state == 'zip' else 'Near you'
        assert m['words'] == want, (where, m['words'])
        s = m['select']
        assert s and s['box']['height'] >= 44 - 0.5 and s['font'] >= 16, (where, s)
        # One row: the select and "Change" are both 44 px tall and share a top.
        assert abs(s['box']['top'] - m['change']['top']) <= 1, (where, s['box'], m['change'])
        assert m['change']['right'] <= m['view']['w'] and s['box']['left'] >= 0, (where, m['change'])


def settle(page, state):
    if state == 'zip':
        set_zip(page, '64127')
    elif state == 'device':
        page.get_by_role('button', name='Use my location').click()
        page.wait_for_selector('.location-bar-settled', timeout=10000)
    else:
        page.get_by_role('button', name='Skip').click()
        page.wait_for_selector('.location-bar-settled')
    page.wait_for_timeout(300)


def asked(h, size):
    """A phone session at `size`, the time at Monday 10:00, with a GPS in Kansas City."""
    return h.session(phone=True, fixture=True, viewport=size, clock=MON_1000, geolocation=KC)


@check('B4c with a ZIP, device location and skipped, at 390x664, 375x667, 360x740 and 360x640: the badge and name end above the nav, the select and Change share a row and are 44 px, the words are "Near 64127", "Near you" and "No distances", the chips take three rows and nothing scrolls sideways', live=False)
def roomy_screens(h):
    for state in ('zip', 'device', 'skipped'):
        with asked(h, ROOMY[0]) as s:
            page = s.open()
            settle(page, state)
            for size in ROOMY:
                m = measure(page, size)
                where = (state, size)
                check_fold(m, where)
                assert m['h3']['bottom'] <= m['nav']['top'], (where, m['h3'], m['nav'])
                assert m['chips'] == 3, (where, m['chips'])
                settled_checks(m, where, state)
                # The badge stays under the name on a screen this tall.
                assert m['badge']['top'] > m['h3']['top'], (where, m['badge'], m['h3'])


@check('B4c the radius select: "How far to look", one option "Within N mi" for each of 1, 3, 5, 10 and 25, 16 px text, 44 px tall; a choice narrows the list; skipped has none', live=False)
def radius_select(h):
    with asked(h, (390, 664)) as s:
        page = s.open()
        set_zip(page, '64127')
        select = page.get_by_role('combobox', name='How far to look')
        assert select.count() == 1
        assert select.evaluate('e => [...e.options].map(o => o.textContent)') == [
            'Within 1 mi', 'Within 3 mi', 'Within 5 mi', 'Within 10 mi', 'Within 25 mi']
        assert select.input_value() == '10'
        box = select.bounding_box()
        assert box['height'] >= 44 - 0.5, box
        assert select.evaluate('e => parseFloat(getComputedStyle(e).fontSize)') >= 16
        # It is the first control of the row, and the old pills are gone.
        assert page.locator('.location-bar-settled').evaluate('e => e.firstElementChild.tagName') == 'SELECT'
        assert page.locator('.radius-pill').count() == 0
        before = page.locator('.resource-item').count()
        select.select_option('1')
        page.wait_for_timeout(300)
        assert select.input_value() == '1'
        after = page.locator('.resource-item').count()
        assert after < before, (before, after)
        miles = page.evaluate("""[...document.querySelectorAll('.resource-item .distance')]
          .map((d) => parseFloat(d.textContent)).filter((n) => !Number.isNaN(n))""")
        assert miles and max(miles) <= 1, miles
    with asked(h, (390, 664)) as s:
        page = s.open()
        settle(page, 'skipped')
        assert page.get_by_role('combobox').count() == 0
        assert page.locator('.location-bar-settled').inner_text().split() == ['No', 'distances', 'Change']


@check('B4c in the dark theme the select takes the page\'s colours (text on the card colour, the border colour), light and dark', live=False)
def select_colours(h):
    for theme in ('light', 'dark'):
        with asked(h, (390, 664)) as s:
            s.ctx.add_init_script(f"localStorage.setItem('theme', '{theme}')")
            page = s.open()
            set_zip(page, '64127')
            got = page.evaluate("""() => {
              const probe = (prop) => { const p = document.createElement('i'); p.style[prop === 'text' ? 'color' : 'backgroundColor'] = 'var(--' + prop + ')';
                document.body.appendChild(p); const v = prop === 'text' ? getComputedStyle(p).color : getComputedStyle(p).backgroundColor; p.remove(); return v; };
              const c = getComputedStyle(document.querySelector('.radius-select'));
              return {theme: document.documentElement.dataset.theme, color: c.color, bg: c.backgroundColor, text: probe('text'), card: probe('card')}; }""")
            assert got['theme'] == theme, got
            assert got['color'] == got['text'] and got['bg'] == got['card'], got


@check('B4c at 375x553 and 360x560, in the question, ZIP form, ZIP set, device set and skipped states: the badge and the first line of the name end above the nav, the badge is above the name while the name stays first in the DOM, the settled first card is no lower than the question state\'s', live=False)
def short_screens(h):
    got = {}
    tops = {}

    def record(page, state, sizes):
        for size in sizes:
            m = measure(page, size)
            where = (state, size)
            if size[0] > 320:
                check_fold(m, where)
            else:
                # 320x568 is recorded, not held to the nav (its chips take four rows).
                assert m['sideways'] <= 0 and m['count']['bottom'] <= m['nav']['top'], (where, m['sideways'], m['count'])
            assert m['nameFirst'], (where, 'the name comes first in the document')
            if size[1] < 600:
                assert m['badge']['top'] < m['h3']['top'], (where, 'badge above name', m['badge'], m['h3'])
                assert abs(m['header'] - 49) <= 1 and abs(m['strip'] - 49) <= 1, (where, m['header'], m['strip'])
            got[(state, size)] = row_of(m)
            tops[(state, size)] = m['card']['top']
            if state in ('zip', 'device', 'skipped'):
                settled_checks(m, where, state)

    with asked(h, SHORT[0]) as s:
        page = s.open()
        record(page, 'question', ALL_SIZES)
        page.get_by_role('button', name='Enter a ZIP').click()
        page.wait_for_selector('#zip-input')
        page.wait_for_timeout(300)
        record(page, 'zip form', ALL_SIZES)
        page.locator('#zip-input').fill('64127')
        page.locator('#zip-input').press('Enter')
        page.wait_for_selector('.location-bar-settled', timeout=10000)
        page.wait_for_timeout(300)
        record(page, 'zip', ALL_SIZES)
    for state in ('device', 'skipped'):
        with asked(h, SHORT[0]) as s:
            page = s.open()
            settle(page, state)
            record(page, state, ALL_SIZES)
    for size in ALL_SIZES:
        for state in ('zip', 'device', 'skipped'):
            assert tops[(state, size)] <= tops[('question', size)] + 1, (size, state, tops[(state, size)], tops[('question', size)])
    for size in ALL_SIZES:
        print(f'B4c {size[0]}x{size[1]} first card top / badge end / h3 end / first line end / nav top: ' + '; '.join(
            f'{st} {got[(st, size)]}' for st in ('question', 'zip form', 'zip', 'device', 'skipped')))


@check('B4c under 600 px tall the header is 49 px at 320x568 (and 65 at 390x664), the crisis strip 49, and every header and crisis target stays 44 px', live=False)
def short_bars(h):
    with asked(h, (320, 568)) as s:
        page = s.open()
        m = measure(page, (320, 568))
        assert abs(m['header'] - 49) <= 1 and abs(m['strip'] - 49) <= 1, (m['header'], m['strip'])
        assert len(m['targets']) == 6 and min(m['targets']) >= 44 - 0.5, m['targets']
        m = measure(page, (390, 664))
        assert abs(m['header'] - 65) <= 1 and abs(m['strip'] - 59) <= 1, (m['header'], m['strip'])


@check('B4c with the main script held back 5 s, the first crisis number moves by at most 8 px when the app takes over, at 375x553 and 360x560; the page carries the under-600-px rule', live=False)
def static_paint_short(h):
    link = "() => { const r = document.querySelector('.crisis-row a.crisis-line').getBoundingClientRect(); return {left: r.left, top: r.top}; }"
    for size in SHORT:
        with h.session(phone=True, viewport=size, fixture=True) as s:
            page, held, requested = open_without_script(s)
            # The inline <style> of index.html says it by itself (the app's stylesheet says it too).
            inline = page.evaluate("""() => { const out = [];
              for (const sh of document.styleSheets) { if (!sh.ownerNode || sh.ownerNode.tagName !== 'STYLE') continue;
                for (const r of sh.cssRules) if (r.media && /max-height:\\s*599px/.test(r.conditionText || r.media.mediaText))
                  for (const x of r.cssRules) out.push(x.selectorText + ' ' + x.style.paddingTop + ' ' + x.style.paddingBottom); }
              return out; }""")
            assert len(inline) == 1 and inline[0].endswith(' 2px 2px'), inline
            assert sorted(inline[0].split(' 2px')[0].split(', ')) == ['.crisis-strip', '.header'], inline
            before = page.evaluate(link)
            page.wait_for_timeout(5000)
            assert len(held) == 1 and page.locator('.first-paint').count() == 1
            held[0].continue_()
            page.wait_for_selector('.resource-item', timeout=30000)
            assert page.locator('.first-paint').count() == 0
            after = page.evaluate(link)
            moved = max(abs(after['left'] - before['left']), abs(after['top'] - before['top']))
            assert moved <= 8, (size, before, after)
            print(f'B4c static first paint at {size[0]}x{size[1]}: the first number moved {moved:.1f} px')


@check('B4c at Sun 22:00 with ZIP 64127, Veterans and 25 mi, B3g\'s line ends above the nav at 375x667 and 360x640; recorded: the first card\'s badge end at 390x664 skipped and with ZIP 64127', live=False)
def night_line_and_badge(h):
    with h.session(phone=True, fixture=True, viewport=(375, 667), clock=SUN_2200) as s:
        page = s.open()
        set_zip(page, '64127')
        chip(page, 'Veterans').click()
        set_radius(page, 25)
        page.wait_for_timeout(300)
        for size in ((375, 667), (360, 640)):
            page.set_viewport_size({'width': size[0], 'height': size[1]})
            page.wait_for_timeout(250)
            m = page.evaluate("""() => ({line: document.querySelector('.night-line').getBoundingClientRect().bottom,
              nav: document.querySelector('.bottom-nav').getBoundingClientRect().top,
              text: document.querySelector('.night-line').textContent.trim()})""")
            assert m['text'] == 'No Veterans place listed open within 25 mi.', m
            assert m['line'] <= m['nav'], (size, m)
    got = {}
    for state in ('skipped', 'zip'):
        with h.session(phone=True, fixture=True, viewport=(390, 664), clock=SUN_2200) as s:
            page = s.open()
            if state == 'zip':
                set_zip(page, '64127')
            else:
                page.get_by_role('button', name='Skip').click()
                page.wait_for_selector('.location-bar-settled')
                page.wait_for_timeout(300)
            m = page.evaluate(MEASURE)
            got[state] = (round(m['card']['top']), round(m['badge']['bottom']), round(m['nav']['top']))
    print('B4c at Sun 22:00, 390x664, first card top / badge end / nav top: ' + str(got))
