from lib import *
exec(open('de.py').read().split("with sync_playwright")[0])
R={}
TRACK="""(sel)=>{const mp=document.querySelector(sel+' .leaflet-map-pane');
let sc=document.querySelector('.resource-item').parentElement;while(sc&&!(['auto','scroll'].includes(getComputedStyle(sc).overflowY)&&sc.scrollHeight>sc.clientHeight))sc=sc.parentElement;
window.__sc=sc;
const sig=()=>mp.style.transform+'|'+[...document.querySelectorAll(sel+' .leaflet-zoom-animated')].map(e=>e.style.transform).join(',')+'|'+[...new Set([...document.querySelectorAll(sel+' .leaflet-tile')].map(t=>t.src.split('/').slice(-3)[0]))].join(',');
let last=sig(),lastS=sc.scrollTop;const t0=performance.now();let lm=t0,ls=t0,mc=0,sch=0;
window.__track=new Promise(res=>{(function f(){const n=performance.now();const c=sig();if(c!==last){last=c;lm=n;mc++}if(sc.scrollTop!==lastS){lastS=sc.scrollTop;ls=n;sch++}
if(n-Math.max(lm,ls)>300&&n-t0>400||n-t0>5000)res({map_motion_ms:Math.round(lm-t0),map_changes:mc,list_scroll_ms:Math.round(ls-t0),list_scroll_changes:sch,list_scroll_final:sc.scrollTop,scroller:sc.className,scroller_h:sc.clientHeight});else requestAnimationFrame(f)})()})}"""
def mapflow(page,sel,tag,desk=False,pick=1):
    F={}
    page.wait_for_selector(sel+' .leaflet-marker-icon')
    pos=page.evaluate(f"""()=>{{const c=document.querySelector('{sel} .leaflet-container').getBoundingClientRect();const ms=[...document.querySelectorAll('{sel} .leaflet-marker-icon')].map(m=>{{const r=m.getBoundingClientRect();return {{x:r.x+r.width/2,y:r.y+r.height/2,cl:m.className.includes('cluster')}}}}).filter(m=>m.x>c.x+30&&m.x<c.right-30&&m.y>Math.max(c.y,0)+20&&m.y<Math.min(c.bottom,innerHeight)-20);const cx=c.x+c.width/2,cy=c.y+c.height/2;ms.sort((a,b)=>Math.hypot(b.x-cx,b.y-cy)-Math.hypot(a.x-cx,a.y-cy));return ms}}""")
    singles=[p_ for p_ in pos if not p_['cl']]
    F['visible_markers']=len(pos); F['single_markers']=len(singles)
    mk=(singles or pos)[min(pick,len((singles or pos))-1)]
    F['tapped_cluster']=mk['cl']
    page.evaluate(TRACK,sel)
    paints(page); l=lt_mark(page); m=cls_mark(page)
    if desk: page.mouse.click(mk['x'],mk['y'])
    else: page.touchscreen.tap(mk['x'],mk['y'])
    F['track']=page.evaluate("window.__track")
    time.sleep(0.5)
    F['selected_card']=page.evaluate("document.querySelector('.resource-item.selected .resource-titles')?.innerText.split('\\n')[0]||null")
    F['popup']=page.evaluate("document.querySelector('.leaflet-popup-content')?.innerText.split('\\n')[0]||null")
    F['selected_in_viewport']=page.evaluate("(()=>{const e=document.querySelector('.resource-item.selected');if(!e)return null;const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()")
    F['cls']=round(cls_since(page,m),4); F['lt']=lt_since(page,l); F['paint']=paints(page)
    R[tag]=F; print(tag,json.dumps(F)); return F
with sync_playwright() as p:
    b,ctx,page,cdp=launch(p)
    page.goto(URL); page.wait_for_selector('.resource-item',timeout=30000); time.sleep(2)
    setzip(page)
    page.evaluate("document.querySelector('.find-column').scrollTop=0"); time.sleep(.5)
    mapflow(page,'.minimap','F_phone_minimap')
    page.screenshot(path=SP+'f_phone_mini_after.png')
    page.evaluate("document.querySelector('.find-column').scrollTop=0"); time.sleep(.5)
    page.tap(".map-mode-toggle:has-text('Expand')"); time.sleep(2.5)
    mapflow(page,'.map-container','F_phone_split',pick=0)
    page.screenshot(path=SP+'f_phone_split_after.png')
    page.tap(".map-mode-toggle:has-text('Back to list')"); time.sleep(1.5)
    R['F_phone_back_to_list']={'scroll':st(page),'origin':page.evaluate("document.querySelector('.location-bar').innerText"),'selected':page.evaluate("document.querySelector('.resource-item.selected .resource-titles')?.innerText.split('\\n')[0]||null")}
    print(R['F_phone_back_to_list'])
    # G scroll after in-app back
    page.evaluate("document.querySelector('.find-column').scrollTop=2000"); time.sleep(.5)
    s0=st(page); page.tap('.takeaway-button'); time.sleep(1.5); 
    R['G_scroll']={'before_open':s0}
    page.tap("text=Back to the list"); time.sleep(1.5); R['G_scroll']['after_in_app_back']=st(page); print(R['G_scroll'])
    b.close()
    b,ctx,page,cdp=launch(p,phone=False,throttle=False)
    page.goto(URL); page.wait_for_selector('.resource-item',timeout=30000); time.sleep(2)
    page.click(".map-mode-toggle:has-text('Expand')"); time.sleep(2.5)
    mapflow(page,'.map-container','F_desk_split',desk=True,pick=0)
    page.screenshot(path=SP+'f_desk_marker.png')
    b.close()
json.dump(R,open(SP+'f2.json','w'),indent=1)
