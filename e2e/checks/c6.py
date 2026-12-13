"""C6: the usage tag for the phone map test."""
from harness import check, pause


@check('C6 a pin tap sends `pin` with the resource id (and `open` still fires)', live=False)
def pin_tap_sends_pin(h):
    # The frozen list, so the ids are known to be numbers from that list.
    with h.session(fixture=True) as s:
        page = s.open()
        # B3d: the phone has no minimap; the pins are on the Map side.
        page.get_by_role('button', name='Map', exact=True).tap()
        page.wait_for_selector('.phone-map .leaflet-marker-icon')
        pause(page, 0.5)
        spot = page.evaluate("""()=>{
          const box=document.querySelector('.phone-map .leaflet-container').getBoundingClientRect();
          for(const m of document.querySelectorAll('.phone-map .leaflet-marker-icon')){
            if(/^\\d+ places/.test(m.title)) continue; // one place's pin (C4d, C4e)
            const r=m.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;
            if(x>box.x+20&&x<box.right-20&&y>box.y+20&&y<box.bottom-20&&document.elementFromPoint(x,y)?.closest('.leaflet-marker-icon')) return {x,y};
          }
          return null}""")
        assert spot, 'no marker inside the map'
        page.touchscreen.tap(spot['x'], spot['y'])
        pause(page, 0.5)
        s.flush_usage()
        pins = s.events('pin')
        assert len(pins) == 1, f'pin events: {pins} of {s.events()}'
        label = pins[0].get('label')
        assert label and label.isdigit(), f'pin label {label!r} is not a resource id'
        assert any(e.get('label') == label for e in s.events('open')), 'open did not fire for the same id'
        visit = s.events('visit')
        assert visit and visit[0].get('device') == 'mobile', f'visit row: {visit}'
