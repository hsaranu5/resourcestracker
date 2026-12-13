"""The QR follow-up: a list goes from a shared computer to a phone. The code is
read off a picture of the screen, by a decoder the page doesn't use, and the
link it holds is opened on a phone."""
import base64
from pathlib import Path
from harness import BASE_URL, check, pause

JSQR = Path(__file__).resolve().parents[2] / 'client/node_modules/jsqr/dist/jsQR.js'
READ = """async (png) => { const i = new Image(); i.src = 'data:image/png;base64,' + png; await i.decode();
  const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height); const r = jsQR(d.data, d.width, d.height); return r && r.data; }"""


def read_screen(h, png):
    with h.session(phone=False, throttle=False) as s:
        s.page.add_script_tag(path=str(JSQR))
        return s.page.evaluate(READ, base64.b64encode(png).decode())


@check('QR at 1280x800 and 1024x600, light and dark, "Put it on my phone" draws a code a camera reads; the list is in no address, request or storage of the computer, and not on paper; the link opens the same places on a phone, and Back there goes to the list', live=False)
def carries(h):
    for size, dark in (((1280, 800), False), ((1024, 600), True)):
        with h.session(phone=False, fixture=True, viewport=size) as s:
            asked = []
            s.ctx.on('request', lambda r: asked.append(r.url + ' ' + (r.post_data or '')))
            page = s.open()
            if dark:
                page.evaluate("document.documentElement.dataset.theme = 'dark'")
            for _ in range(3):
                page.locator('.print-check:not(:checked)').first.check()
            page.locator('.takeaway-button').click()
            page.wait_for_selector('.takeaway-list')
            names = page.locator('.takeaway-list h2').all_inner_texts()
            assert not any('/qr.' in u for u in asked), 'the code\'s file came before it was asked for'
            page.get_by_role('button', name='Put it on my phone').click()
            page.wait_for_selector('.carry-code')
            box = page.locator('.carry-code').bounding_box()
            assert box['width'] == box['height'] == 280 and box['y'] + 280 <= size[1], (size, box)
            link = read_screen(h, page.screenshot())
            assert link and link.startswith(BASE_URL + '/#list=') and link.count(',') == 2, (size, link)
            ids = link.split('#list=')[1]
            s.flush_usage()
            kept = page.evaluate("JSON.stringify([location.href, history.state, {...sessionStorage}])")
            assert ids not in kept and not any(ids in u for u in asked), kept
            page.emulate_media(media='print')
            assert not page.locator('.carry').is_visible()
        with h.session(phone=True, fixture=True) as s:
            page = s.open('/' + link.split('/', 3)[3], wait='.takeaway-list')
            assert sorted(page.locator('.takeaway-list h2').all_inner_texts()) == sorted(names)
            assert page.evaluate('location.href') == BASE_URL + '/'
            assert page.get_by_role('button', name='Put it on my phone').count() == 0
            page.locator('.takeaway-page h1').tap()
            page.go_back()
            page.wait_for_selector('.takeaway', state='detached')
            pause(page, 0.3)
            assert page.evaluate('location.href') == BASE_URL + '/'
            assert 'Take 3' in page.locator('.takeaway-button').inner_text()
            s.flush_usage()
            assert [e.get('n') for e in s.events('carry')] == [3], s.events('carry')
