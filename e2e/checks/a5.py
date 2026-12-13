"""A5: "Copy as text". The words are unit-tested (client/src/copyList.test.js);
here the real clipboard, and who is offered the button."""
from harness import check, rect

COPY = '.takeaway-copy'
DONE = 'Copied. Paste it into a text or a note.'
IPAD = ('Mozilla/5.0 (iPad; CPU OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) '
        'Version/16.5 Mobile/15E148 Safari/604.1')


def takeaway_of_two(page):
    page.evaluate("[...document.querySelectorAll('.print-check')].slice(0,2).forEach(b=>b.click())")
    page.locator('.takeaway-button').click()
    page.wait_for_selector('.takeaway-list li')
    names = page.locator('.takeaway-list li h2').all_inner_texts()
    assert len(names) == 2, names
    return names


@check('A5 on a phone the copy puts both places on the clipboard, says so, and counts as a copy, not a printout')
def copies(h):
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        s.ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
        page = s.open()
        names = takeaway_of_two(page)
        box = rect(page, COPY)
        assert box['height'] >= 44, box
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        page.locator(COPY).click()
        page.get_by_text(DONE).wait_for(timeout=5000)
        got = page.evaluate('navigator.clipboard.readText()')
        assert all(n in got for n in names) and '988' in got and 'Monday, December 14, 2026' in got, got
        assert 'Open now' not in got and 'Closed' not in got, got
        s.flush_usage()
        assert [e.get('n') for e in s.events('copy')] == [2], s.events()
        assert s.events('print') == [], s.events('print')
        page.emulate_media(media='print')
        shown = page.evaluate("(q)=>getComputedStyle(document.querySelector(q)).display", COPY)
        assert shown == 'none', shown


@check('A5 with no clipboard the same text stands in a box, selected')
def by_hand(h):
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        s.ctx.add_init_script("Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true})")
        page = s.open()
        names = takeaway_of_two(page)
        page.locator(COPY).click()
        page.wait_for_selector('.takeaway-byhand textarea')
        got = page.evaluate("""()=>{const t=document.querySelector('.takeaway-byhand textarea');
          return {text:t.value,picked:t.value.slice(t.selectionStart,t.selectionEnd)===t.value,
                  focus:document.activeElement===t,readOnly:t.readOnly,
                  size:parseFloat(getComputedStyle(t).fontSize),
                  fits:document.documentElement.scrollWidth<=window.innerWidth}}""")
        assert all(n in got['text'] for n in names), got
        assert got['picked'] and got['focus'] and got['readOnly'] and got['size'] >= 16 and got['fits'], got
        assert page.locator('.takeaway-copied').inner_text() == ''


@check('A5 no copy on a computer, a touchscreen kiosk or an iPad')
def not_on_shared_screens(h):
    for kw in ({}, {'has_touch': True}, {'has_touch': True, 'user_agent': IPAD}):
        with h.session(fixture=True, phone=False, viewport=(1280, 800), **kw) as s:
            page = s.open()
            takeaway_of_two(page)
            assert page.get_by_role('button', name='Print this page').count() == 1
            assert page.locator(COPY).count() == 0, kw
