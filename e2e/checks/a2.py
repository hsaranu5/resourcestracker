"""A2: the takeaway. The rules are unit-tested (client/src/takeaway.test.js);
these need a real browser: its own confirm dialog, and paper."""
import re
from harness import check, find_card, set_zip, show_all, pause

START_OVER = 'button[title^="Clear this browser"]'
ASK = 'Clear your list, location and filters from this device?'


def ticks(page):
    return page.evaluate("[...document.querySelectorAll('.print-check')].filter(b=>b.checked).length")


def tick_first(page, n):
    page.evaluate("(n)=>[...document.querySelectorAll('.print-check')].slice(0,n).forEach(b=>b.click())", n)


@check('A2 "Start over" asks when there is something to lose: Cancel keeps it, OK clears it')
def start_over_asks(h):
    with h.session(fixture=True) as s:
        page = s.open()
        seen = []

        def answer(accept):
            def on_dialog(d):
                seen.append((d.type, d.message))
                d.accept() if accept else d.dismiss()
            return on_dialog

        # Nothing ticked, no location: no dialog, a clean reload at once.
        on_dialog = answer(True)
        page.on('dialog', on_dialog)
        with page.expect_navigation():
            page.locator(START_OVER).click()
        page.wait_for_selector('.resource-item')
        assert seen == [], seen
        page.remove_listener('dialog', on_dialog)

        set_zip(page, '64127')
        tick_first(page, 2)
        assert ticks(page) == 2
        requests = []
        page.on('request', lambda r: requests.append(r.url))
        on_dialog = answer(False)
        page.on('dialog', on_dialog)
        page.locator(START_OVER).click()
        pause(page, 0.5)
        assert seen == [('confirm', ASK)], seen
        assert ticks(page) == 2, 'Cancel lost a tick'
        assert page.locator('.location-bar-settled').count() == 1 and '64127' in page.locator('.location-bar-settled').inner_text()
        loaded = [u for u in requests if '/api/usage' not in u]
        assert loaded == [], loaded
        page.remove_listener('dialog', on_dialog)

        page.on('dialog', answer(True))
        with page.expect_navigation():
            page.locator(START_OVER).click()
        page.wait_for_selector('.resource-item')
        assert len(seen) == 2, seen
        assert ticks(page) == 0
        assert page.locator('.location-bar-settled').count() == 0
        assert page.get_by_role('button', name='Enter a ZIP').count() == 1


def pdf_pages(data):
    return len(re.findall(rb'/Type\s*/Page(?![s\w])', data))


@check('A2 for 1, 5 and 12 places the stated page count is the printed one (Letter)')
def stated_pages_are_printed_pages(h):
    for n, want in ((1, 1), (5, 2), (12, 4)):
        with h.session(fixture=True, phone=False, clock='2026-12-14T16:00:00+00:00') as s:
            page = s.open()
            tick_first(page, n)
            page.locator('.takeaway-button').click()
            page.wait_for_selector('.takeaway-list li')
            assert page.locator('.takeaway-list li').count() == n
            said = int(re.search(r'about (\d+) pages?', page.locator('.takeaway-pages').inner_text()).group(1))
            printed = pdf_pages(page.pdf(format='Letter'))
            assert said == printed == want, f'{n} places: says {said}, prints {printed}'


ST_MARYS = "St. Mary's Food Kitchen"
LONGEST = ('Photo ID and proof of residency (Spring Hill, Gardner, Hillsdale, Paola, Olathe 66062); '
           'Social Security cards for children. Others: 1st & 3rd Thu via Harvesters.')


@check("A2b the popup of a place with no phone reads \"Not confirmed\", never \"Call first\"")
def popup_not_confirmed(h):
    from harness import card
    with h.session(fixture=True, phone=False, clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        on_card = find_card(page, ST_MARYS).locator('.badge-warn').inner_text().strip()
        assert on_card == 'Not confirmed', on_card
        page.get_by_role('button', name='Expand map').click()
        card(page, ST_MARYS).locator('h3').click()
        page.wait_for_selector('.leaflet-popup-content .popup-body', timeout=10000)
        body = page.locator('.leaflet-popup-content .popup-body').filter(has=page.locator('h3', has_text=ST_MARYS)).first
        said = body.locator('.popup-warn').inner_text().strip()
        assert said == 'Not confirmed', said
        assert 'Call first' not in body.inner_text(), body.inner_text()


@check('A2b at 360x640 the longest "who it\'s for" takes one line on the card, and shows whole in the sheet and on paper')
def eligibility_one_line(h):
    with h.session(fixture=True, viewport=(360, 640), clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        show_all(page)
        got = page.evaluate("""(longest)=>{
          const lines=[...document.querySelectorAll('.resource-item .eligibility')];
          const one=Math.min(...lines.map(l=>l.getBoundingClientRect().height));
          const tall=lines.filter(l=>l.getBoundingClientRect().height>one+2).length;
          const mine=lines.find(l=>l.querySelector('.eligibility-text').textContent===longest);
          const t=mine&&mine.querySelector('.eligibility-text');
          const item=mine&&mine.closest('.resource-item');
          return {n:lines.length,one,tall,found:!!mine,cut:t?t.scrollWidth>t.clientWidth:null,
                  wide:t?t.getBoundingClientRect().right<=item.getBoundingClientRect().right:null,
                  name:item?item.querySelector('h3').innerText:null,
                  overflow:document.documentElement.scrollWidth>window.innerWidth}}""", LONGEST)
        assert got['found'], got
        assert got['n'] == 127, got           # 173 records say something, 46 only that all are welcome
        assert got['tall'] == 0 and got['one'] < 24, got
        assert got['cut'] and got['wide'] and not got['overflow'], got
        from harness import card
        item = card(page, got['name'])
        item.get_by_role('button', name='Details').click()
        assert LONGEST in page.locator('.sheet').inner_text()
        page.locator('.sheet-done').click()
        item.locator('.print-check').check()
        page.locator('.takeaway-button').click()
        page.wait_for_selector('.takeaway-list li')
        assert LONGEST in page.locator('.takeaway-list li').inner_text()
