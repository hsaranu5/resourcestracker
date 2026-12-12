import json, os, tempfile, time
from playwright.sync_api import sync_playwright
# The study's own measuring scripts (S3), kept as they ran. They print numbers and
# assert nothing: the checks that pass or fail are in e2e/checks/.
#   E2E_BASE_URL=https://checkpointkc.com python e2e/s3/a.py
URL=os.environ.get("E2E_BASE_URL","https://checkpointkc.com")
SP=os.path.join(tempfile.gettempdir(),"checkpointkc-e2e","")
os.makedirs(SP,exist_ok=True)
OUT=SP
INIT = """
window.__cls=[];window.__lt=[];window.__t0=performance.now();
try{new PerformanceObserver(l=>{for(const e of l.getEntries()){window.__cls.push({t:e.startTime,v:e.value,inp:e.hadRecentInput})}}).observe({type:'layout-shift',buffered:true})}catch(e){}
window.__paint=[];addEventListener("click",e=>{const ts=e.timeStamp;const lbl=(e.target.innerText||e.target.className||"").toString().slice(0,20);requestAnimationFrame(()=>requestAnimationFrame(()=>window.__paint.push({lbl,ms:Math.round(performance.now()-ts)})))},true);
try{new PerformanceObserver(l=>{for(const e of l.getEntries()){window.__lt.push({t:e.startTime,d:e.duration})}}).observe({type:'longtask',buffered:true})}catch(e){}
"""
def launch(p, phone=True, throttle=True):
    b = p.chromium.launch()
    if phone:
        ctx = b.new_context(**p.devices['iPhone 13'])
    else:
        ctx = b.new_context(viewport={'width':1440,'height':900})
    ctx.add_init_script(INIT)
    ctx.route("**/api/usage*", lambda r: r.abort())
    page = ctx.new_page()
    cdp = ctx.new_cdp_session(page)
    if throttle:
        cdp.send('Emulation.setCPUThrottlingRate',{'rate':4})
        cdp.send('Network.enable')
        cdp.send('Network.emulateNetworkConditions',{'offline':False,'latency':150,'downloadThroughput':1.6*1024*1024/8,'uploadThroughput':750*1024/8})
    return b, ctx, page, cdp
def cls(page): return page.evaluate("window.__cls.filter(e=>!e.inp).reduce((a,e)=>a+e.v,0)")
def cls_mark(page): return page.evaluate("window.__cls.length")
def cls_since(page,i): return page.evaluate("(i)=>window.__cls.slice(i).filter(e=>!e.inp).reduce((a,e)=>a+e.v,0)",i)
def lt_mark(page): return page.evaluate("window.__lt.length")
def lt_since(page,i): return page.evaluate("(i)=>{const a=window.__lt.slice(i).filter(e=>e.d>50);return {n:a.length,total:a.reduce((s,e)=>s+e.d,0),max:Math.max(0,...a.map(e=>e.d))}}",i)
def ncards(page): return page.evaluate("document.querySelectorAll('.resource-item').length")
def paints(page): return page.evaluate("window.__paint.splice(0)")
