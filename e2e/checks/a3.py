"""A3: Directions and the address rule. The rules are unit-tested
(client/src/directions.test.js); these check them in a browser."""
import os
from harness import check, card, set_zip

DIVINE_MERCY = 'Divine Mercy Church Mobile Food Pantry'
NEW_HOPE = 'New Hope Food Pantry'


@check('A3 "Two addresses: see details" opens a sheet with a link for each address, and the fare line')
def two_addresses(h):
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        item = card(page, DIVINE_MERCY)
        assert item.locator('a[href*="google.com/maps"]').count() == 0
        item.get_by_role('button', name='Two addresses: see details').click()
        page.wait_for_selector('.sheet .sheet-addresses')
        links = page.locator('.sheet a[href*="google.com/maps"]')
        texts = [t.strip() for t in links.all_inner_texts()]
        assert texts == ['2nd Thu 1:00pm · 555 W Main Street', '3rd Sat 12:00pm · 1200 Energy Center Dr'], texts
        hrefs = [links.nth(i).get_attribute('href') for i in range(2)]
        assert all('travelmode=transit' in x for x in hrefs), hrefs
        assert '1200%20Energy%20Center%20Dr' in hrefs[1] and '38.' not in hrefs[1], hrefs[1]
        fare = page.locator('.sheet .sheet-fare')
        assert fare.inner_text().strip() == 'KC buses are no longer fare-free. Fares: ridekc.org/fares'
        assert fare.locator('a').get_attribute('href') == 'https://ridekc.org/fares'
        wide = page.evaluate("document.querySelector('.sheet').scrollWidth<=document.querySelector('.sheet').clientWidth")
        assert wide, 'the sheet scrolls sideways'
        shot = os.environ.get('E2E_SHOT_DIR')
        if shot:
            page.screenshot(path=os.path.join(shot, 'a3-two-addresses.png'))


@check('A3 a walk-in place without coordinates reads "In 66062 · distance not known", in the main list, at 390 and 320 px')
def distance_not_known(h):
    for width in (390, 320):
        with h.session(fixture=True, viewport=(width, 664), clock='2026-12-14T16:00:00+00:00') as s:
            page = s.open()
            set_zip(page, '66062')
            item = card(page, NEW_HOPE)
            assert item.locator('.distance').inner_text().strip() == 'In 66062 · distance not known'
            assert item.locator('.badge-phone').count() == 0
            assert item.locator('a[href*="travelmode=transit"]').count() == 1
            got = page.evaluate("""(name)=>{
              const c=[...document.querySelectorAll('.resource-item')].find(x=>x.querySelector('h3').innerText===name);
              const head=document.querySelector('.list-group-head');
              const r=c.getBoundingClientRect(), d=c.querySelector('.distance').getBoundingClientRect(), t=c.querySelector('h3').getBoundingClientRect();
              // Beside the name, or under it on the narrowest phones: never over it, never off the card.
              return {inside:d.right<=r.right+0.5&&d.left>=r.left&&(d.left>=t.right-0.5||d.top>=t.bottom-0.5), title:t.width,
                      before:!head||!!(c.compareDocumentPosition(head)&Node.DOCUMENT_POSITION_FOLLOWING),
                      overflow:document.documentElement.scrollWidth>window.innerWidth}}""", NEW_HOPE)
            assert got['inside'] and got['before'] and not got['overflow'] and got['title'] >= 100, (width, got)


@check("A3c Veronica's Voice has a Website link in its sheet, and a tap sends `website` with its id", live=False)
def website_tap(h):
    import re
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        # The provider's own site is not ours to load from a test.
        s.ctx.route(re.compile(r'veronicasvoice'), lambda r: r.abort())
        page = s.open()
        card(page, "Veronica's Voice").get_by_role('button', name='Details').click()
        link = page.get_by_role('link', name=re.compile('^Website'))
        assert link.get_attribute('href').startswith('https://www.veronicasvoice.org'), link.get_attribute('href')
        assert link.get_attribute('rel') == 'noopener noreferrer' and link.get_attribute('target') == '_blank'
        link.click()
        s.flush_usage()
        sent = s.events('website')
        assert [e.get('label') for e in sent] == ['53'], sent
        tel = page.locator('.sheet a[href^="tel:"]').first.get_attribute('href')
        assert re.match(r'^tel:\+?\d+(,\d+)?$', tel), tel
