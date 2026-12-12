from lib import *
import sys
SP='/private/tmp/claude-501/-Users-shankyshako-Documents-Homework-AI-resourcestracker/9b9c6ee1-dd32-426d-8c8a-f316b71ae1fb/scratchpad/qa/'
R={}
def waitcount(page, before, timeout=8):
    t=time.time()
    while time.time()-t<timeout:
        c=page.evaluate("document.querySelector('.found-count')?.innerText")
        if c!=before: return round((time.time()-t)*1000), c
        time.sleep(0.02)
    return None, c
def act(page,name,fn,wait=True):
    m=cls_mark(page); l=lt_mark(page)
    paints(page)
    before=page.evaluate("document.querySelector('.found-count')?.innerText")
    t=time.time(); fn()
    ms,c=waitcount(page,before) if wait else (None,None)
    time.sleep(1.0)
    r={'found':c,'cards':ncards(page),'update_ms':ms,'cls':round(cls_since(page,m),4),'longtasks':lt_since(page,l)}
    r["paint"]=paints(page); print(name,r); R[name]=r; return r
with sync_playwright() as p:
    b,ctx,page,cdp=launch(p)
    page.goto(URL); page.wait_for_selector('.resource-item',timeout=30000); time.sleep(2)
    print('initial found',page.evaluate("document.querySelector('.found-count').innerText"), page.evaluate("document.querySelector('.location-bar').innerText"))
    page.screenshot(path=SP+'b0.png')
    # B
    page.tap("text=Enter a ZIP"); time.sleep(0.5)
    print('after tap ZIP active:',page.evaluate("document.activeElement.id||document.activeElement.tagName"))
    m=cls_mark(page); l=lt_mark(page)
    page.keyboard.type('64127',delay=60)
    before=page.evaluate("document.querySelector('.found-count').innerText")
    t=time.time(); page.tap("text=Use this ZIP")
    ms,c=waitcount(page,before); time.sleep(1.5)
    ae=page.evaluate("(()=>{const a=document.activeElement;return a.tagName+'.'+a.className+' '+(a.innerText||'').slice(0,30)})()")
    R["B_paint"]=paints(page); R['B']={'cls':round(cls_since(page,m),4),'update_ms':ms,'found':c,'active':ae,'cards':ncards(page),'lt':lt_since(page,l),'bar':page.evaluate("document.querySelector('.location-bar').innerText")}
    print('B',R['B'])
    # C
    # note: tap by chip text
    def chip(n): return lambda: page.tap(f".chip-row .chip:has-text('{n}')")
    act(page,'C_food',chip('Food'))
    act(page,'C_health',chip('Health'))
    act(page,'C_all',chip('All'))
    json.dump(R,open(SP+'bcd.json','w'),indent=1)
    page.screenshot(path=SP+'c.png')
    b.close()
