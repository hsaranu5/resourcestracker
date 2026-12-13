"""A8: "Something wrong here?". What a tap sends and when it thanks are
unit-tested (client/src/report.test.js); here the real sheet, with the server's
answer played by the check."""
import json
from harness import check, find_card

PLACE = 'Swope Health'
OPEN = '.sheet .report-open'
STATUS = '.sheet .report-status'
REASON = '.sheet .report-reasons button'
THANKS = 'Thanks. The team will see this.'
FAILED = "That didn't go through. Please try again later."


def answer_with(page, status):
    """Answer usage POSTs with `status` (None: never), over the harness's abort.
    Returns the reports sent so far, as it fills."""
    sent = []

    def on(route):
        events = json.loads(route.request.post_data or '{}').get('events', [])
        mine = [e for e in events if e.get('kind') == 'report']
        sent.extend(mine)
        if not mine:
            route.abort()
        elif status is not None:
            route.fulfill(status=status, body='')
    page.unroute('**/api/usage*')
    page.route('**/api/usage*', on)
    return sent


def details(page, name=PLACE):
    find_card(page, name).get_by_role('button', name='Details').click()
    page.wait_for_selector(OPEN)


def says(page, words, timeout=12000):
    page.locator(STATUS).filter(has_text=words).wait_for(timeout=timeout)


def swope(page):
    return page.evaluate("""(n)=>fetch('/api/resources').then(r=>r.json())
        .then(d=>String((Array.isArray(d)?d:d.resources).find(r=>r.name===n).id))""", PLACE)


@check('A8 the last line of the details opens three 44 px reasons; one tap sends one report, once a visit')
def one_report(h):
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        sent = answer_with(page, 201)
        place = swope(page)
        assert page.locator('.report').count() == 0, 'on the list'
        details(page)
        last = page.evaluate("document.querySelector('.sheet').lastElementChild.className")
        assert last == 'report', last
        assert page.locator(OPEN).bounding_box()['height'] >= 44
        page.locator(OPEN).click()
        page.wait_for_selector(REASON)
        page.wait_for_timeout(200)
        got = page.evaluate("""(q)=>{const sheet=document.querySelector('.sheet').getBoundingClientRect();
          const b=[...document.querySelectorAll(q)];return {
          names:b.map(e=>e.textContent),heights:b.map(e=>e.getBoundingClientRect().height),
          seen:b.every(e=>{const r=e.getBoundingClientRect();return r.top>=sheet.top&&r.bottom<=sheet.bottom+0.5}),
          first:document.activeElement===b[0],wide:document.querySelector('.sheet').scrollWidth<=document.querySelector('.sheet').clientWidth}}""", REASON)
        assert got['names'] == ['It was closed', 'The phone number is wrong', 'It moved or is gone'], got
        assert min(got['heights']) >= 44 and got['seen'] and got['first'] and got['wide'], got
        page.get_by_role('button', name='It was closed').click()
        says(page, THANKS)
        assert [(e['label'], e['ref']) for e in sent] == [(place, 'closed')], sent
        assert page.locator(STATUS).get_attribute('role') == 'status'
        page.locator('.sheet-done').click()
        details(page)
        assert page.locator(STATUS).inner_text() == ''
        page.locator(OPEN).click()
        page.get_by_role('button', name='It was closed').click()
        says(page, THANKS)
        page.wait_for_timeout(300)
        assert len(sent) == 1, sent


@check('A8 a 503, a 204 and no answer at all say it did not go through, and never thank')
def not_stored(h):
    for status in (503, 204, None):
        with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00', viewport=(360, 560)) as s:
            page = s.open()
            sent = answer_with(page, status)
            details(page)
            page.evaluate("""()=>{window.__said=[];new MutationObserver(()=>window.__said.push(
                document.querySelector('.report-status').textContent)).observe(
                document.querySelector('.report-status'),{childList:true,characterData:true,subtree:true})}""")
            page.locator(OPEN).click()
            page.get_by_role('button', name='It was closed').click()
            says(page, FAILED)
            said = page.evaluate('window.__said')
            assert THANKS not in said, (status, said)
            assert page.locator(REASON).count() == 3 and len(sent) == 1, (status, sent)
            page.wait_for_timeout(200)
            below = page.evaluate("""(q)=>[...document.querySelectorAll(q)].pop().getBoundingClientRect().bottom
                - document.querySelector('.sheet').getBoundingClientRect().bottom""", REASON)
            assert below <= 0.5, (status, below)


@check('A8 offline says so and queues nothing')
def offline(h):
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        sent = answer_with(page, 201)
        details(page)
        page.locator(OPEN).click()
        s.ctx.set_offline(True)
        page.get_by_role('button', name='It was closed').click()
        says(page, "You're offline. Please try again later.")
        s.ctx.set_offline(False)
        page.wait_for_timeout(6000)  # past the 5 s in which queued events go out
        assert sent == [], sent


@check('A8 with sessionStorage blocked a report is still sent and thanked')
def no_storage(h):
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        s.ctx.add_init_script("""Object.defineProperty(window,'sessionStorage',{configurable:true,
            get(){throw new DOMException('blocked','SecurityError')}})""")
        page = s.open()
        sent = answer_with(page, 201)
        details(page)
        page.locator(OPEN).click()
        page.get_by_role('button', name='It moved or is gone').click()
        says(page, THANKS)
        assert [e['ref'] for e in sent] == ['moved'], sent
