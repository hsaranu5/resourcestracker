"""B2: the location row. The question over one row of controls, the same
height whichever asking state is showing, a ZIP box and a search box at 16 px,
errors that take their own row, focus that lands somewhere after a choice, and
the words a rough position settles on. The rules are unit-tested
(client/src/location.test.js); these check layout, focus and real taps."""
import os
from harness import check, rect

CLOCK = '2026-12-14T16:00:00+00:00'
ASK = 'Show the closest places first?'
OLATHE = {'latitude': 38.8814, 'longitude': -94.8191}

# Measured on 2026-12-12 at f8fa9a3, before B2 changed anything (the old
# question: "Show what's closest to you?" with three 36 px buttons wrapping to
# two rows; search box 14 px, ZIP box 15 px). Question state, frozen list.
BEFORE = {
    (390, 664): {'head': 514, 'zip_head': 470, 'card_top': 648},
    (1280, 800): {'head': 249, 'zip_head': 205, 'card_top': 391},
}

HEAD = """() => { const h = document.querySelector('.find-head').getBoundingClientRect();
  const c = document.querySelector('.resource-item');
  return {head: h.height, card: c ? c.getBoundingClientRect().top : null}; }"""

# Buttons in the head whose background is the accent colour.
FILLED = """() => {
  const p = document.createElement('i'); p.style.color = 'var(--accent)'; document.body.appendChild(p);
  const accent = getComputedStyle(p).color; p.remove();
  return [...document.querySelectorAll('.find-head button')]
    .filter(b => getComputedStyle(b).backgroundColor === accent).map(b => b.className.split(' ')[0] + ':' + b.textContent.trim());
}"""

# One style rule that puts the two fields back at their old sizes.
OLD_SIZES = '.search-input{font-size:14px!important;padding:11px 0!important}.location-zip{font-size:15px!important}'

# A GPS that never answers, so "Locating…" stays on screen.
NEVER = "Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(){}}})"


def state(page):
    return page.evaluate(HEAD)


def active(page):
    return page.evaluate("""() => { const a = document.activeElement;
      return {tag: a.tagName, id: a.id, text: a.textContent.trim().slice(0, 40), cls: a.className}; }""")


def settled_text(page):
    # The words only: the radius select beside them lists five options of its own (B4c).
    return page.locator('.location-bar-settled > span').inner_text().strip()


def phone_session(h, size=(390, 664), **kw):
    return h.session(fixture=True, viewport=size, clock=CLOCK, **kw)


@check('B2 on a cold load "Use my location" is the only filled button in the head besides the active chip; the two links are underlined and 44 px tall', live=False)
def one_filled_button(h):
    for phone, size in ((True, (390, 664)), (True, (360, 640)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            filled = page.evaluate(FILLED)
            assert sorted(filled) == ['chip:All', 'location-primary:Use my location'], (size, filled)
            for name in ('Enter a ZIP', 'Skip'):
                b = page.get_by_role('button', name=name)
                box = b.bounding_box()
                assert box['height'] >= 44 - 0.5, (size, name, box)
                assert 'underline' in b.evaluate('e => getComputedStyle(e).textDecorationLine'), (size, name)
                assert b.evaluate('e => getComputedStyle(e).backgroundColor') == 'rgba(0, 0, 0, 0)', (size, name)
            assert box['width'] >= 44 - 0.5
            primary = page.locator('.location-primary').bounding_box()
            assert primary['height'] >= 44 - 0.5, primary
            # The line above says what the buttons answer, then the row.
            ask = page.locator('.location-ask')
            assert ask.inner_text().strip() == ASK
            assert ask.evaluate('e => getComputedStyle(e).fontSize') == '13px'
            assert ask.bounding_box()['y'] + ask.bounding_box()['height'] <= primary['y'] + 0.5
            assert page.get_by_role('group', name=ASK).count() == 1


@check('B2 the three asking states (question, ZIP open, "Locating…") give the head the same height ± 1 px, and the question is no taller than before', live=False)
def asking_states_same_height(h):
    for phone, size in ((True, (390, 664)), (True, (375, 667)), (True, (360, 640)), (True, (320, 568)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            s.ctx.add_init_script(NEVER)
            page = s.open()
            question = state(page)
            page.get_by_role('button', name='Use my location').click()
            page.get_by_role('button', name='Locating…').wait_for()
            page.wait_for_timeout(200)
            locating = state(page)
            assert page.locator('.location-primary').inner_text().strip() == 'Locating…'
            # Back to the question, then open the ZIP box (no answer to the fix is needed).
            page.reload()
            page.wait_for_selector('.resource-item')
            page.get_by_role('button', name='Enter a ZIP').click()
            page.wait_for_selector('#zip-input')
            page.wait_for_timeout(200)
            zip_open = state(page)
            print(f'B2 record {size}: head question {question["head"]}, locating {locating["head"]}, ZIP open {zip_open["head"]}; '
                  f'first card top {question["card"]} / {locating["card"]} / {zip_open["card"]}')
            assert abs(question['head'] - locating['head']) <= 1, (size, question, locating)
            assert abs(question['head'] - zip_open['head']) <= 1, (size, question, zip_open)
            assert zip_open['head'] > 0
            # The row is one line at every width: 44 px of controls under the question.
            row = rect(page, '.location-row')
            assert row['height'] <= 44 + 1, (size, row)
            if size in BEFORE and phone:
                assert question['head'] <= BEFORE[size]['head'] + 1, (size, question, BEFORE[size])
            # Short screens spend the line on the list: the group's name still asks it.
            ask_shown = page.locator('.location-ask').evaluate('e => getComputedStyle(e).display') != 'none'
            assert ask_shown == (size[1] >= 600), (size, ask_shown)
            assert page.get_by_role('group', name=ASK).count() == 1, size


@check('B2 first card top, per state, at 390x664 (recorded, no target): question, ZIP set, device set, rough device, skipped', live=False)
def record_card_tops(h):
    got = {}
    with phone_session(h) as s:
        page = s.open()
        got['question'] = state(page)['card']
        page.get_by_role('button', name='Skip').click()
        page.wait_for_selector('.location-bar-settled')
        page.wait_for_timeout(300)
        got['skipped'] = state(page)['card']
        assert settled_text(page).startswith('No distances') or 'No distances' in settled_text(page)
    with phone_session(h) as s:
        page = s.open()
        page.get_by_role('button', name='Enter a ZIP').click()
        page.locator('#zip-input').fill('64127')
        page.locator('#zip-input').press('Enter')
        page.wait_for_selector('.location-bar-settled', timeout=10000)
        page.wait_for_timeout(300)
        got['zip set'] = state(page)['card']
    for accuracy, label in ((50, 'device set'), (5000, 'device rough')):
        with phone_session(h, geolocation={**OLATHE, 'accuracy': accuracy}) as s:
            page = s.open()
            page.get_by_role('button', name='Use my location').click()
            page.wait_for_selector('.location-bar-settled', timeout=10000)
            page.wait_for_timeout(300)
            got[label] = state(page)['card']
    print('B2 record first card top at 390x664: ' + ', '.join(f'{k} {v}' for k, v in got.items()))
    assert all(v and 0 < v < 900 for v in got.values()), got


@check('B2 a rejected ZIP shows one role=alert sentence and keeps focus in the ZIP box; after a failed GPS fix the ZIP form is open with focus in the box and one alert under it', live=False)
def errors_take_a_row(h):
    with phone_session(h, has_touch=True) as s:
        page = s.open()
        page.get_by_role('button', name='Enter a ZIP').click()
        box = page.locator('#zip-input')
        box.fill('99999')
        page.get_by_role('button', name='Use this ZIP').tap()
        page.wait_for_selector('.location-error', timeout=10000)
        page.wait_for_timeout(200)
        alerts = page.locator('.find-head [role=alert]')
        assert alerts.count() == 1, alerts.count()
        assert alerts.inner_text().startswith('No resources listed in 99999'), alerts.inner_text()
        assert active(page)['id'] == 'zip-input', active(page)
        assert box.input_value() == '99999'
        a, z = rect(page, '[role=alert]'), rect(page, '#zip-input')
        assert a['top'] >= z['bottom'], (a, z)       # its own row, under the box
        print(f'B2 record rejected ZIP at 390x664: head {state(page)["head"]}, first card top {state(page)["card"]}')
    # Real denial: no permission was given, so the browser refuses the fix.
    with phone_session(h) as s:
        page = s.open()
        page.get_by_role('button', name='Use my location').click()
        page.wait_for_selector('#zip-input', timeout=15000)
        page.wait_for_selector('.location-error')
        page.wait_for_timeout(200)
        assert active(page)['id'] == 'zip-input', active(page)
        alerts = page.locator('.find-head [role=alert]')
        assert alerts.count() == 1 and 'Location unavailable' in alerts.inner_text(), alerts.all_inner_texts()
        a, z = rect(page, '[role=alert]'), rect(page, '#zip-input')
        assert a['top'] >= z['bottom'], (a, z)
        assert page.locator('.location-ask').inner_text().strip() == ASK
        print(f'B2 record failed GPS fix at 390x664: head {state(page)["head"]}, first card top {state(page)["card"]}')
        shot = os.environ.get('E2E_SHOT_DIR')
        if shot:
            page.screenshot(path=os.path.join(shot, 'b2-failed-fix.png'))


@check('B2 a fix with an accuracy of 5,000 m settles as "Roughly here" with a Change button that says why; one of 50 m does not', live=False)
def rough_words(h):
    for accuracy, rough in ((5000, True), (50, False)):
        with phone_session(h, geolocation={**OLATHE, 'accuracy': accuracy}) as s:
            page = s.open()
            page.get_by_role('button', name='Use my location').click()
            page.wait_for_selector('.location-bar-settled', timeout=10000)
            text = settled_text(page)
            change = page.locator('.location-bar-settled button')
            label = change.get_attribute('aria-label')
            if rough:
                assert text == 'Roughly here', text
                assert label == 'Change: your device gave only a rough location, a ZIP is closer', label
            else:
                assert text == 'Near you', text
                assert label is None
            assert change.inner_text().strip() == 'Change'


@check('B2 after a choice the cursor is on the Change button, not BODY (Skip, a ZIP by keyboard, a ZIP by tap, the device)', live=False)
def focus_after_choice(h):
    def on_change(page, how):
        a = active(page)
        assert a['tag'] == 'BUTTON' and a['text'] == 'Change', (how, a)
        assert page.locator('.location-bar-settled button').evaluate('e => e === document.activeElement'), how

    with phone_session(h) as s:
        page = s.open()
        page.get_by_role('button', name='Skip').click()
        page.wait_for_selector('.location-bar-settled')
        on_change(page, 'skip')
    with phone_session(h) as s:
        page = s.open()
        page.get_by_role('button', name='Enter a ZIP').click()
        page.locator('#zip-input').fill('64127')
        page.locator('#zip-input').press('Enter')
        page.wait_for_selector('.location-bar-settled', timeout=10000)
        on_change(page, 'zip by keyboard')
    with phone_session(h, has_touch=True) as s:
        page = s.open()
        page.get_by_role('button', name='Enter a ZIP').tap()
        page.locator('#zip-input').fill('64127')
        page.get_by_role('button', name='Use this ZIP').tap()
        page.wait_for_selector('.location-bar-settled', timeout=10000)
        on_change(page, 'zip by tap')
    with phone_session(h, geolocation={**OLATHE, 'accuracy': 30}) as s:
        page = s.open()
        page.get_by_role('button', name='Use my location').click()
        page.wait_for_selector('.location-bar-settled', timeout=10000)
        on_change(page, 'device')


FIELDS = """() => [...document.querySelectorAll('input, select, textarea')]
  .filter(e => !['checkbox', 'radio', 'hidden', 'button', 'submit', 'reset', 'image', 'file'].includes(e.type))
  .map(e => ({what: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '.' + e.className.split(' ')[0]),
              px: parseFloat(getComputedStyle(e).fontSize)}))"""


@check('B2 every input, select and textarea on the public page computes 16 px or more, and the head is as tall as with the old 14 and 15 px sizes (± 1 px)', live=False)
def sixteen_px(h):
    for phone, size in ((True, (390, 664)), (True, (320, 568)), (False, (1280, 800))):
        with h.session(phone=phone, fixture=True, viewport=size, clock=CLOCK) as s:
            page = s.open()
            seen = {}

            def sweep(where):
                for f in page.evaluate(FIELDS):
                    seen.setdefault(f['what'], []).append((where, f['px']))
                    assert f['px'] >= 16, (size, where, f)

            sweep('find')
            new_q = state(page)['head']
            page.get_by_role('button', name='Enter a ZIP').click()
            page.wait_for_selector('#zip-input')
            sweep('zip form')
            new_z = state(page)['head']
            # The same page with the two fields back at their old sizes.
            old = page.add_style_tag(content=OLD_SIZES)
            page.wait_for_timeout(200)
            assert page.locator('#zip-input').evaluate('e => getComputedStyle(e).fontSize') == '15px'
            old_z = state(page)['head']
            page.get_by_role('button', name='Back').click()
            page.wait_for_timeout(200)
            old_q = state(page)['head']
            assert page.locator('.search-input').evaluate('e => getComputedStyle(e).fontSize') == '14px'
            assert abs(new_q - old_q) <= 1, (size, 'question', new_q, old_q)
            assert abs(new_z - old_z) <= 1, (size, 'zip form', new_z, old_z)
            # The search box and the ZIP box are both on the page and counted.
            assert 'input.search-input' in seen and 'input#zip-input' in seen, seen
            # Community: whatever it holds, events and posts. Find stays in the
            # page behind it (C1), so the old sizes go first.
            old.evaluate('e => e.remove()')
            page.get_by_role('button', name='Community', exact=True).first.click()
            page.wait_for_timeout(300)
            sweep('community events')
            posts = page.get_by_role('button', name='Posts', exact=True)
            assert posts.count() == 1, 'the Community page did not open'
            posts.click()
            page.wait_for_timeout(300)
            sweep('community posts')
