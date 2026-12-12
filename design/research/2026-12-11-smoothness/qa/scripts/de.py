from lib import *
SP='/private/tmp/claude-501/-Users-shankyshako-Documents-Homework-AI-resourcestracker/9b9c6ee1-dd32-426d-8c8a-f316b71ae1fb/scratchpad/qa/'
OUTD=str(__import__("pathlib").Path(__file__).resolve().parents[1])+"/"
R={}
def setzip(page):
    page.tap("text=Enter a ZIP"); time.sleep(0.3); page.keyboard.type('64127',delay=40); page.tap("text=Use this ZIP"); time.sleep(1.5)
def st(page): return page.evaluate("document.querySelector('.find-column').scrollTop")
def ae(page): return page.evaluate("(()=>{const a=document.activeElement;return a.tagName+'.'+a.className+' | '+(a.closest('.resource-item')?.querySelector('.resource-titles')?.innerText||a.innerText||'').slice(0,40)})()")
def tiles(page): return page.evaluate("[...document.querySelectorAll('.leaflet-tile')].map(t=>t.src.replace(/^.*\\/(\\d+\\/\\d+\\/\\d+).*$/,'$1'))")
with sync_playwright() as p:
    b,ctx,page,cdp=launch(p)
    page.goto(URL); page.wait_for_selector('.resource-item',timeout=30000); time.sleep(2)
    setzip(page)
    # D
    page.evaluate("""()=>{const fc=document.querySelector('.find-column');const items=document.querySelectorAll('.resource-item');fc.scrollTop=items[5].offsetTop-document.querySelector('.find-head').offsetHeight-8}""")
    time.sleep(1)
    D={'list_scrollTop_before':st(page)}
    D['sticky_head_h']=page.evaluate("document.querySelector('.find-head').offsetHeight")
    D['doc_scroll']=page.evaluate("scrollY")
    btn=page.locator(".resource-item .card-actions button.action").nth(5)
    # pick one visible in viewport
    idx=page.evaluate("""()=>{const bs=[...document.querySelectorAll('.resource-item .card-actions button.action')];const h=60;return bs.findIndex(b=>{const r=b.getBoundingClientRect();return r.top>h+10&&r.bottom<innerHeight-70})}""")
    D['detail_btn_idx']=idx
    btn=page.locator(".resource-item .card-actions button.action").nth(idx)
    btn.tap(); time.sleep(1)
    D["scroll_just_after_open"]=st(page); D["sheet_open"]=page.locator('.sheet-overlay').count()
    D['focus_after_open']=ae(page)
    D['url_open']=page.url
    page.screenshot(path=SP+'d_sheet.png')
    D['body_overflow']=page.evaluate("getComputedStyle(document.body).overflow+' / html '+getComputedStyle(document.documentElement).overflow")
    # background scroll test with sheet open
    s0=st(page)
    page.mouse.move(195,30); page.mouse.wheel(0,600); time.sleep(0.6)
    D['wheel_on_overlay_edge_list_scroll_delta']=st(page)-s0
    page.mouse.move(195,420); 
    for _ in range(12): page.mouse.wheel(0,400); time.sleep(0.05)
    time.sleep(0.5)
    D['wheel_on_sheet_x12_list_scroll_delta']=st(page)-s0
    D['sheet_scrollTop']=page.evaluate("document.querySelector('.sheet').scrollTop")
    D['overlay_scrollTop']=page.evaluate("document.querySelector('.sheet-overlay').scrollTop")
    D['sheet_geom']=page.evaluate("(()=>{const r=document.querySelector('.sheet').getBoundingClientRect();return [r.top,r.bottom,innerHeight]})()")
    # touch-style scroll via CDP synthesizeScrollGesture on overlay area
    s1=st(page)
    cdp.send('Input.synthesizeScrollGesture',{'x':195,'y':420,'yDistance':-300,'gestureSourceType':'touch'})
    time.sleep(0.8)
    D['touch_scroll_on_sheet_list_delta']=st(page)-s1
    # (1) Back
    r=page.go_back(); time.sleep(1)
    D['back_result_url']=page.url
    D['back_left_site']=not page.url.startswith(URL)
    D['back_sheet_still_open']=page.locator('.sheet-overlay').count() if page.url.startswith(URL) else 'n/a (left site)'
    print('D back',page.url)
    # reload state
    page.goto(URL); page.wait_for_selector('.resource-item',timeout=30000); time.sleep(2)
    D['after_back_reload_origin_kept']=page.evaluate("document.querySelector('.location-bar').innerText")
    setzip(page)
    page.evaluate("""()=>{const fc=document.querySelector('.find-column');const items=document.querySelectorAll('.resource-item');fc.scrollTop=items[5].offsetTop-document.querySelector('.find-head').offsetHeight-8}""")
    time.sleep(1); D['list_scrollTop_before2']=st(page)
    idx=page.evaluate("""()=>{const bs=[...document.querySelectorAll('.resource-item .card-actions button.action')];const h=60;return bs.findIndex(b=>{const r=b.getBoundingClientRect();return r.top>h+10&&r.bottom<innerHeight-70})}""")
    btn=page.locator(".resource-item .card-actions button.action").nth(idx); 
    D['card_name']=page.evaluate("(i)=>[...document.querySelectorAll('.resource-item .card-actions button.action')][i].closest('.resource-item').querySelector('.resource-titles').innerText.split('\\n')[0]",idx)
    btn.tap(); time.sleep(1)
    paints(page)
    page.tap('.sheet-done'); time.sleep(1.2)
    D["scroll_just_before_done"]=st(page) if False else None; D["closed"]=page.locator('.sheet-overlay').count()==0
    D['list_scrollTop_after_done']=st(page)
    D['focus_after_done']=ae(page)
    D['done_paint']=paints(page)
    # Escape path
    btn.tap(); time.sleep(0.8); page.keyboard.press('Escape'); time.sleep(0.8)
    D['focus_after_escape']=ae(page); D['scroll_after_escape']=st(page)
    R['D']=D; print(json.dumps(D,indent=1))
    # E
    E={}
    page.evaluate("document.querySelector('.find-column').scrollTop=3000"); time.sleep(0.5)
    # zoom map via wheel
    mm=page.locator('.minimap .leaflet-container').bounding_box(); 
    t0=tiles(page)
    E['minimap_box']=mm
    page.mouse.move(mm['x']+mm['width']/2,mm['y']+mm['height']/2)
    page.evaluate("document.querySelector('.find-column').scrollTop=0"); time.sleep(0.4)
    mm=page.locator('.minimap .leaflet-container').bounding_box()
    page.mouse.move(mm['x']+mm['width']/2,mm['y']+mm['height']/2)
    page.mouse.wheel(0,-300); time.sleep(1.5)
    E['tiles_before']=tiles(page); E['zoom_before']=sorted(set(t.split('/')[0] for t in E['tiles_before']))
    page.evaluate("document.querySelector('.find-column').scrollTop=3000"); time.sleep(0.5)
    E['scroll_before']=st(page); E['found_before']=page.evaluate("document.querySelector('.found-count').innerText")
    E['markers_before']=page.evaluate("document.querySelectorAll('.leaflet-marker-icon').length")
    page.screenshot(path=SP+'e_before.png')
    m=cls_mark(page); l=lt_mark(page); paints(page)
    # to Community
    t=time.time(); page.tap(".bottom-nav button:has-text('Community')")
    seen_loading=None; ev=None; loading_last=None; tl=[]
    while time.time()-t<15:
        s=page.evaluate("({l:/Loading/i.test(document.body.innerText),e:document.querySelectorAll('.event-day,.event-card').length,nm:document.querySelector('.events-wrap')?1:0})")
        tl.append((round(time.time()-t,2),s))
        if s["l"]: loading_last=round(time.time()-t,2)
        if s['l'] and seen_loading is None: seen_loading=round(time.time()-t,2)
        if s['nm'] and ev is None: ev=round(time.time()-t,2)
        if ev is not None and time.time()-t>ev+0.3: break
        time.sleep(0.03)
    E['community_loading_text_first_seen_s']=seen_loading; E["community_content_rendered_s"]=ev; E["loading_last_seen_s"]=loading_last
    E['community_timeline_head']=tl[:3]+tl[-2:]
    E['community_events_count']=page.evaluate("document.querySelectorAll('.event-day').length")
    E['community_cls']=round(cls_since(page,m),4)
    page.screenshot(path=SP+'e_comm.png')
    m2=cls_mark(page)
    t=time.time(); page.tap(".bottom-nav button:has-text('Find')")
    page.wait_for_selector('.resource-item'); E['find_return_cards_s']=round(time.time()-t,2); time.sleep(2)
    E['scroll_after']=st(page); E['found_after']=page.evaluate("document.querySelector('.found-count').innerText")
    E['tiles_after']=tiles(page); E['zoom_after']=sorted(set(t.split('/')[0] for t in E['tiles_after']))
    E['tiles_same_set']=set(E['tiles_before'])==set(E['tiles_after'])
    E['markers_after']=page.evaluate("document.querySelectorAll('.leaflet-marker-icon').length")
    E['find_return_cls']=round(cls_since(page,m2),4)
    E['longtasks_total']=lt_since(page,l)
    E['paint']=paints(page)
    E['origin_kept']=page.evaluate("document.querySelector('.location-bar').innerText")
    page.screenshot(path=SP+'e_after.png')
    R['E']=E; print(json.dumps(E,indent=1))
    json.dump(R,open(SP+'de.json','w'),indent=1)
    b.close()
