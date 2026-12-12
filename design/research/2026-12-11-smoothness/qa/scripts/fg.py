from lib import *
exec(open('de.py').read().split("with sync_playwright")[0])
R={}
PAN_JS="""()=>new Promise(res=>{const mp=document.querySelector('%s .leaflet-map-pane');const tp=document.querySelector('%s .leaflet-tile-pane');let last=mp.style.transform+'|'+(document.querySelector('%s .leaflet-zoom-animated')?.style.transform||'');let lastChange=performance.now();const t0=lastChange;let changes=0;function f(){const cur=mp.style.transform+'|'+(document.querySelector('%s .leaflet-zoom-animated')?.style.transform||'');const n=performance.now();if(cur!==last){last=cur;lastChange=n;changes++}if(n-lastChange>200||n-t0>4000)res({first_to_last_change_ms:Math.round(lastChange-t0),frames_changed:changes});else requestAnimationFrame(f)}requestAnimationFrame(f)})"""
def mapflow(page,sel,tag,R,desk=False):
    F={}
    markers=page.evaluate(f"document.querySelectorAll('{sel} .leaflet-marker-icon').length"); F['markers']=markers
    # pick a marker visible in the map box far-ish from centre
    pos=page.evaluate(f"""()=>{{const c=document.querySelector('{sel} .leaflet-container').getBoundingClientRect();const ms=[...document.querySelectorAll('{sel} .leaflet-marker-icon')].map(m=>{{const r=m.getBoundingClientRect();return {{x:r.x+r.width/2,y:r.y+r.height/2,w:r.width}}}}).filter(m=>m.x>c.x+30&&m.x<c.right-30&&m.y>c.y+30&&m.y<c.bottom-30&&m.y>0&&m.y<innerHeight-60);const cx=c.x+c.width/2,cy=c.y+c.height/2;ms.sort((a,b)=>Math.hypot(b.x-cx,b.y-cy)-Math.hypot(a.x-cx,a.y-cy));return ms.slice(0,6)}}""")
    F['candidates']=len(pos)
    if not pos: F['err']='no visible marker'; R[tag]=F; return
    mk=pos[len(pos)//2]
    before_sel=page.evaluate("document.querySelector('.resource-item.selected .resource-titles')?.innerText||null")
    listsc=page.evaluate("(()=>{const e=document.querySelector('.find-column')||document.querySelector('.sidebar');return e.scrollTop})()")
    paints(page); l=lt_mark(page); m=cls_mark(page)
    pan=page.evaluate_handle(PAN_JS%(sel,sel,sel,sel))
    t=time.time()
    if desk: page.mouse.click(mk['x'],mk['y'])
    else: page.touchscreen.tap(mk['x'],mk['y'])
    F['pan']=pan.json_value()
    time.sleep(1)
    F['selected_card']=page.evaluate("document.querySelector('.resource-item.selected .resource-titles')?.innerText.split('\\n')[0]||null")
    F['popup']=page.evaluate("document.querySelector('.leaflet-popup-content')?.innerText.slice(0,60)||null")
    F['selected_in_viewport']=page.evaluate("(()=>{const e=document.querySelector('.resource-item.selected');if(!e)return null;const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()")
    F['list_scroll_before']=listsc
    F['list_scroll_after']=page.evaluate("(()=>{const e=document.querySelector('.find-column')||document.querySelector('.sidebar');return e.scrollTop})()")
    F['cls']=round(cls_since(page,m),4); F['lt']=lt_since(page,l); F['paint']=paints(page)
    R[tag]=F; print(tag,json.dumps(F))
with sync_playwright() as p:
    # PHONE F
    b,ctx,page,cdp=launch(p)
    page.goto(URL); page.wait_for_selector('.resource-item',timeout=30000); time.sleep(2)
    setzip(page)
    page.evaluate("document.querySelector('.find-column').scrollTop=0")
    # mini-map marker tap first
    mapflow(page,'.minimap','F_phone_minimap',R)
    t=time.time(); paints(page); m=cls_mark(page)
    page.tap(".map-mode-toggle:has-text('Expand')"); time.sleep(2.5)
    R['F_phone_expand']={'cls':round(cls_since(page,m),4),'paint':paints(page),'layout':page.evaluate("(()=>{const s=document.querySelector('.sidebar'),c=document.querySelector('.map-container');if(!s)return null;const a=s.getBoundingClientRect(),d=c.getBoundingClientRect();return {sidebar:[a.x,a.y,a.width,a.height],map:[d.x,d.y,d.width,d.height],divider:!!document.querySelector('.divider')&&document.querySelector('.divider').getBoundingClientRect().width}})()")}
    print(R['F_phone_expand'])
    page.screenshot(path=SP+'f_phone_split.png')
    if R['F_phone_expand']['layout']:
        mapflow(page,'.map-container','F_phone_split',R)
        page.screenshot(path=SP+'f_phone_split_after.png')
    # G on phone (fresh)
    page.tap(".map-mode-toggle:has-text('Back to list')"); time.sleep(1.5)
    page.evaluate("document.querySelector('.find-column').scrollTop=0")
    G={}
    G['tick_count_ui']=None
    page.evaluate("document.querySelector('.find-column').scrollTop=700"); time.sleep(.4)
    boxes=page.locator('.print-check')
    for i in range(2):
        el=boxes.nth(i); el.scroll_into_view_if_needed(); el.check(); time.sleep(.3)
    G['ticked']=page.evaluate("document.querySelectorAll('.print-check:checked').length")
    G['ticked_names']=page.evaluate("[...document.querySelectorAll('.print-check:checked')].map(c=>c.getAttribute('aria-label'))")
    G['btn_before_filter']=page.evaluate("document.querySelector('.takeaway-button').innerText")
    page.evaluate("document.querySelector('.find-column').scrollTop=0"); time.sleep(.3)
    page.tap(".chip-row .chip:has-text('Shelter')"); time.sleep(1)
    G['found_after_shelter']=page.evaluate("document.querySelector('.found-count').innerText")
    G['btn_after_shelter']=page.evaluate("document.querySelector('.takeaway-button').innerText")
    G['ticked_visible_after_shelter']=page.evaluate("document.querySelectorAll('.print-check:checked').length")
    page.tap('.takeaway-button'); time.sleep(1.5)
    G['takeaway_places']=page.evaluate("document.querySelectorAll('.takeaway-list > li').length")
    G['takeaway_head']=page.evaluate("document.querySelector('.takeaway-head')?.innerText.slice(0,200)||document.body.innerText.slice(0,200)")
    G['takeaway_empty_msg']=page.evaluate("document.querySelector('.takeaway-empty')?.innerText||null")
    G['url']=page.url
    page.screenshot(path=SP+'g_takeaway.png')
    r=page.go_back(); time.sleep(1)
    G['after_back_url']=page.url; G['left_site']=not page.url.startswith(URL)
    # variant: tick 2 shelter ones, then takeaway
    page.goto(URL); page.wait_for_selector('.resource-item',timeout=30000); time.sleep(1.5)
    page.tap(".chip-row .chip:has-text('Shelter')"); time.sleep(1)
    page.evaluate("document.querySelector('.find-column').scrollTop=600"); time.sleep(.3)
    for i in range(2):
        el=page.locator('.print-check').nth(i); el.scroll_into_view_if_needed(); el.check(); time.sleep(.2)
    page.evaluate("document.querySelector('.find-column').scrollTop=0")
    G['variant_shelter_ticked_btn']=page.evaluate("document.querySelector('.takeaway-button').innerText")
    page.tap('.takeaway-button'); time.sleep(1.5)
    G['variant_places']=page.evaluate("document.querySelectorAll('.takeaway-list > li').length")
    G['variant_back_in_app']=page.evaluate("1")
    page.tap("text=Back to the list"); time.sleep(1)
    G['variant_after_app_back_ticks_kept']=page.evaluate("document.querySelectorAll('.print-check:checked').length")
    G['variant_after_app_back_chip_kept']=page.evaluate("document.querySelector('.chip-active')?.innerText")
    G['variant_scroll_after_app_back']=st(page)
    R['G']=G; print(json.dumps(G,indent=1))
    b.close()
    # DESKTOP F
    b,ctx,page,cdp=launch(p,phone=False,throttle=False)
    page.goto(URL); page.wait_for_selector('.resource-item',timeout=30000); time.sleep(2)
    R['F_desk_initial_mode']=page.evaluate("({split:!!document.querySelector('.main-container'),mini:!!document.querySelector('.minimap')})")
    print(R['F_desk_initial_mode'])
    try:
        page.tap if False else None
        if R['F_desk_initial_mode']['mini']:
            page.click(".map-mode-toggle:has-text('Expand')"); time.sleep(2)
        page.screenshot(path=SP+'f_desk_split.png')
        mapflow(page,'.map-container','F_desk_split',R,desk=True)
        # divider drag
        d=page.locator('.divider').bounding_box(); R['divider_box']=d
        w0=page.evaluate("[document.querySelector('.sidebar').getBoundingClientRect().width,document.querySelector('.map-container').getBoundingClientRect().width]")
        l=lt_mark(page); m=cls_mark(page)
        cx=d['x']+d['width']/2; cy=d['y']+d['height']/2
        page.mouse.move(cx,cy); page.mouse.down()
        frames=[]
        for i in range(1,21):
            page.mouse.move(cx+10*i,cy); time.sleep(0.016)
        page.mouse.up(); time.sleep(0.15)
        page.screenshot(path=SP+'f_desk_drag_immediate.png')
        time.sleep(1.5)
        w1=page.evaluate("[document.querySelector('.sidebar').getBoundingClientRect().width,document.querySelector('.map-container').getBoundingClientRect().width]")
        cov=page.evaluate("""()=>{const c=document.querySelector('.map-container .leaflet-container').getBoundingClientRect();const tiles=[...document.querySelectorAll('.map-container .leaflet-tile')].map(t=>t.getBoundingClientRect());let tot=0,miss=0;for(let x=c.x+4;x<c.right-4;x+=16)for(let y=c.y+4;y<c.bottom-4;y+=16){tot++;if(!tiles.some(r=>x>=r.x&&x<r.right&&y>=r.y&&y<r.bottom))miss++}return {samples:tot,uncovered:miss,pct:+(100*miss/tot).toFixed(1),loaded:document.querySelectorAll('.map-container .leaflet-tile-loaded').length,total:tiles.length,mapbox:[c.width,c.height]}}""")
        R['divider']={'widths_before':w0,'widths_after':w1,'tile_gap':cov,'cls':round(cls_since(page,m),4),'lt':lt_since(page,l)}
        print(R['divider'])
        page.screenshot(path=SP+'f_desk_drag_settled.png')
    except Exception as e:
        R['F_desk_err']=repr(e); print(e)
    b.close()
json.dump(R,open(SP+'fg.json','w'),indent=1)
