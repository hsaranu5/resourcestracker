from lib import *
exec(open('de.py').read().split("with sync_playwright")[0])
with sync_playwright() as p:
    b,ctx,page,cdp=launch(p)
    page.goto(URL); page.wait_for_selector('.resource-item',timeout=30000); time.sleep(2); setzip(page)
    page.evaluate("document.querySelector('.find-column').scrollTop=2000"); time.sleep(.5)
    s0=st(page); page.tap('.takeaway-button'); time.sleep(1.5)
    sy=page.evaluate("scrollY")
    page.tap("text=Back to the list"); time.sleep(1.5)
    print('fresh: before',s0,'after',st(page),'win scrollY in takeaway',sy,'cards',ncards(page))
    # phone split geometry
    page.evaluate("document.querySelector('.find-column').scrollTop=0")
    page.tap(".map-mode-toggle:has-text('Expand')"); time.sleep(2)
    print(page.evaluate("(()=>{const q=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.y),Math.round(r.height)]};return {innerH:innerHeight,header:q('header')||q('.App-header'),crisis:q('.crisis-strip'),sidebar:q('.sidebar'),controls:q('.find-controls'),list:q('.resource-list'),map:q('.map-container'),bottomnav:q('.bottom-nav')}})()"))
    page.screenshot(path=SP+'f_phone_split_geom.png')
    b.close()
