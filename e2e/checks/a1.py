"""A1: open status. The rules are unit-tested (client/src/lib.test.js); these
checks prove the badge on screen follows them, in a browser set to another zone."""
from harness import check, card, find_card, show_all

SWOPE = 'Swope Health'


def badge(page, name):
    return card(page, name).locator('.badge-row .badge').first.inner_text().strip()


@check('A1b a browser in UTC shows Kansas City hours: Swope open at Mon 14:00, closed at 12:30')
def badge_in_kc_time(h):
    # 20:00 UTC on Monday 14 December 2026 is 14:00 in Kansas City.
    with h.session(fixture=True, tz='UTC', clock='2026-12-14T20:00:00+00:00') as s:
        page = s.open()
        find_card(page, SWOPE, 'swope')
        assert badge(page, SWOPE) == 'Open now', badge(page, SWOPE)
    with h.session(fixture=True, tz='UTC', clock='2026-12-14T18:30:00+00:00') as s:
        page = s.open()
        find_card(page, SWOPE, 'swope')
        text = badge(page, SWOPE)
        assert text.startswith('Closed'), text


@check('A1h the list, the detail sheet and the map popup show one status for a place')
def one_status_everywhere(h):
    # Monday 10:00 in Kansas City. A desktop, so the split map and its popups exist.
    with h.session(fixture=True, phone=False, clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        find_card(page, SWOPE, 'swope')
        on_card = badge(page, SWOPE)
        assert on_card == 'Open now', on_card
        card(page, SWOPE).get_by_role('button', name='Details').click()
        in_sheet = page.locator('.sheet-badges .badge').first.inner_text().strip()
        assert in_sheet == on_card, in_sheet
        page.locator('.sheet-done').click()
        page.get_by_role('button', name='Expand map').click()
        card(page, SWOPE).locator('h3').click()
        page.wait_for_selector('.leaflet-popup-content .popup-status .badge', timeout=10000)
        popup = page.locator('.leaflet-popup-content')
        names = popup.locator('h3').all_inner_texts()
        assert SWOPE in names, names
        body = popup.locator('.popup-body').filter(has=page.locator('h3', has_text=SWOPE)).first
        assert body.locator('.popup-status .badge').inner_text().strip() == on_card


def event(ident, title, starts, ends=None):
    return {'id': ident, 'title': title, 'description': '', 'organization': 'Test Org', 'category': 'food',
            'locationName': 'Somewhere', 'address': '', 'startsAt': starts, 'endsAt': ends,
            'status': 'scheduled', 'cancellationNote': '', 'contactPhone': '', 'mappable': False}


@check('A1e events show Kansas City days and times in a UTC browser, and a start-only event ends with its day')
def events_in_kc_time(h):
    events = [
        event('gone', 'Yesterday bus', '2026-12-13T18:00:00Z'),            # Sun 12:00, no end: over
        event('early', 'Morning bus', '2026-12-14T14:00:00Z'),             # Mon 8:00, no end: still today
        event('noon', 'Noon pantry', '2026-12-14T18:00:00Z', '2026-12-14T20:00:00Z'),
        event('late', 'Late meal', '2026-12-15T04:30:00Z'),                # Mon 22:30 in Kansas City
    ]
    # 15:00 UTC on Monday is 9:00 in Kansas City.
    with h.session(fixture=True, tz='UTC', clock='2026-12-14T15:00:00+00:00', events=events) as s:
        page = s.open()
        page.locator('.bottom-nav button', has_text='Community').tap()
        page.wait_for_selector('.event-day')
        days = page.evaluate("""()=>[...document.querySelectorAll('.event-day')].map(d=>({
            label:d.querySelector('.event-day-label').innerText,
            cards:[...d.querySelectorAll('.event-card')].map(c=>c.innerText)}))""")
        assert [d['label'].lower() for d in days] == ['today'], [d['label'] for d in days]
        cards = days[0]['cards']
        text = '\n'.join(cards)
        assert len(cards) == 3 and 'Yesterday bus' not in text, text
        noon = next(c for c in cards if 'Noon pantry' in c)
        assert '12:00 PM' in noon and '2:00 PM' in noon, noon
        assert any('Late meal' in c and '10:30 PM' in c for c in cards), text
        assert any('Morning bus' in c and '8:00 AM' in c for c in cards), text


@check('A1d a badge turns over by itself when its time comes, with no input')
def badge_follows_the_clock(h):
    # Monday 11:58 in Kansas City: Swope closes for lunch at 12:00.
    with h.session(fixture=True, running_clock='2026-12-14T17:58:00+00:00') as s:
        page = s.open()
        find_card(page, SWOPE, 'swope')
        assert badge(page, SWOPE) == 'Closing soon', badge(page, SWOPE)
        page.clock.fast_forward('03:00')
        page.wait_for_function(
            """(name)=>[...document.querySelectorAll('.resource-item')].some(c=>c.querySelector('h3').innerText===name&&/^Closed/.test(c.querySelector('.badge-row .badge').innerText))""",
            arg=SWOPE, timeout=5000)


@check('A1f at 320 px no closed badge takes a row it did not have, and "opens" stays in the page')
def opens_fits_a_small_phone(h):
    # Sunday 22:00 in Kansas City, when most places are closed.
    measure = """()=>{
      const out={closed:0,opens:0,changed:0,taller:[],shown:0,unsaid:0};
      for(const c of document.querySelectorAll('.resource-item')){
        const row=c.querySelector('.badge-row'); const b=row&&row.querySelector('.badge-closed');
        if(!b) continue;
        out.closed++;
        const word=b.querySelector('.badge-opens');
        if(word){
          out.opens++;
          if(!/opens/.test(b.textContent)) out.unsaid++;
          if(word.getBoundingClientRect().width>2) out.shown++;
        }
        // Only the words A1f changed: these read "Closed now" before it.
        if(!/^Closed · /.test(b.textContent)) continue;
        out.changed++;
        const with_=row.getBoundingClientRect().height;
        const copy=b.cloneNode(true); const keep=b.innerHTML;
        b.textContent='Closed now';
        const without=row.getBoundingClientRect().height;
        b.innerHTML=keep;
        if(with_>without+1) out.taller.push(c.querySelector('h3').innerText+' '+copy.textContent);
      }
      return out;}"""
    with h.session(fixture=True, viewport=(320, 568), clock='2026-12-21T04:00:00+00:00') as s:
        page = s.open()
        show_all(page)
        got = page.evaluate(measure)
        assert got['closed'] >= 100 and got['opens'] >= 60 and got['changed'] > got['opens'], got
        assert got['unsaid'] == 0, got
        assert got['shown'] == 0, 'the word "opens" is drawn at 320 px: %r' % got
        assert got['taller'] == [], got['taller']
        text = badge(page, SWOPE)
        assert text.replace('\n', ' ').replace('  ', ' ') in ('Closed · Mon 8:30 am', 'Closed · opens Mon 8:30 am'), text
    # At 390 px the word is drawn.
    with h.session(fixture=True, clock='2026-12-21T04:00:00+00:00') as s:
        page = s.open()
        find_card(page, SWOPE, 'swope')
        assert badge(page, SWOPE) == 'Closed · opens Mon 8:30 am', badge(page, SWOPE)
