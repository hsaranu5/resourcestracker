from lib import *
with sync_playwright() as p:
    b,ctx,page,cdp=launch(p)
    jsb=[0]; 
    def onresp(r):
        try:
            if r.request.resource_type=='script':
                jsb[0]+=0
        except: pass
    cdp.on('Network.loadingFinished', lambda e: None)
    sizes={}
    cdp.on('Network.responseReceived', lambda e: sizes.__setitem__(e['requestId'],(e['response']['url'],e['type'])))
    enc={}
    cdp.on('Network.loadingFinished', lambda e: enc.__setitem__(e['requestId'],e['encodedDataLength']))
    t0=time.time()
    page.goto(URL,wait_until='commit')
    first=None; nomatch=None; empty_seen=False; samples=[]
    while time.time()-t0<8:
        s=page.evaluate("({c:document.querySelectorAll('.resource-item').length,nm:/No resources match/.test(document.body.innerText),t:performance.now()})")
        if s['nm'] and not empty_seen: empty_seen=True; nomatch=round(time.time()-t0,2)
        if s['c']>0 and first is None: first=round(time.time()-t0,2)
        samples.append((round(time.time()-t0,2),s['c'],s['nm']))
        time.sleep(0.05)
    print('first card',first,'nomatch at',nomatch)
    print(samples[::10][:20])
    js=sum(v for k,v in enc.items() if sizes.get(k,('',''))[1]=='Script')
    allb=sum(enc.values())
    print('js bytes',js,'total',allb)
    print([ (u.split('/')[-1][:40],enc.get(k)) for k,(u,t) in sizes.items() if t=='Script'])
    print('cls',cls(page), page.evaluate("window.__cls"))
    print(page.evaluate("document.activeElement.tagName"))
    page.screenshot(path='/private/tmp/claude-501/-Users-shankyshako-Documents-Homework-AI-resourcestracker/9b9c6ee1-dd32-426d-8c8a-f316b71ae1fb/scratchpad/qa/a.png')
    print(page.evaluate("""()=>{const out=[];document.querySelectorAll('*').forEach(e=>{const s=getComputedStyle(e);if((s.overflowY=='auto'||s.overflowY=='scroll')&&e.scrollHeight>e.clientHeight)out.push(e.className+' '+e.scrollHeight+'/'+e.clientHeight)});return out}"""))
    print(page.evaluate("document.scrollingElement.scrollHeight"), page.evaluate("innerHeight"))
    b.close()
