"""Shared plumbing for the browser checks (see e2e/README.md).

Method, from the study's QA (S3): Chromium headless, the iPhone 13 descriptor
(390x664, touch), CPU slowed 4x, network at 150 ms latency / 1.6 Mbps down /
750 kbps up, and every POST to /api/usage aborted so a run never adds to the
site's statistics. CLS counts only shifts with hadRecentInput=false, so any
check that follows a tap measures element positions instead.
"""
import base64, json, os, re, time, traceback
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
FIXTURE = ROOT / 'design' / 'research' / '2026-12-11-smoothness' / 'qa' / 'fixtures' / 'resources-2026-12-12.json'
BASELINE = HERE / 'baseline.json'

BASE_URL = os.environ.get('E2E_BASE_URL', 'https://checkpointkc.com').rstrip('/')
LOCAL = bool(re.match(r'^https?://(localhost|127\.0\.0\.1)(:|/|$)', BASE_URL))
THROTTLE = os.environ.get('E2E_THROTTLE', '1') != '0'

INIT = """
window.__cls=[];window.__lt=[];
try{new PerformanceObserver(l=>{for(const e of l.getEntries()){window.__cls.push({t:e.startTime,v:e.value,inp:e.hadRecentInput})}}).observe({type:'layout-shift',buffered:true})}catch(e){}
try{new PerformanceObserver(l=>{for(const e of l.getEntries()){window.__lt.push({t:e.startTime,d:e.duration})}}).observe({type:'longtask',buffered:true})}catch(e){}
"""

# A 1x1 transparent PNG, served in place of map tiles so a run neither waits
# on nor loads a tile server.
BLANK_PNG = base64.b64decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')

_checks = []


def check(name, live=True):
    """Register a check. live=False: needs the local build (run.sh local)."""
    def wrap(fn):
        _checks.append((name, fn, live))
        return fn
    return wrap


def fixture():
    return json.loads(FIXTURE.read_text())


class Session:
    """One fresh browser profile. Close it (or use `with`)."""

    def __init__(self, pw_browser, playwright, phone=True, viewport=None, throttle=None,
                 fixture=False, clock=None, tz=None, tiles=False, geolocation=None,
                 resources=None, has_touch=None, user_agent=None, service_workers='allow',
                 reduced_motion=None, events=None, posts=None, running_clock=None):
        opts = {}
        if phone:
            opts.update(playwright.devices['iPhone 13'])
        else:
            opts['viewport'] = {'width': 1440, 'height': 900}
        if viewport:
            opts['viewport'] = {'width': viewport[0], 'height': viewport[1]}
        if tz:
            opts['timezone_id'] = tz
        if has_touch is not None:
            opts['has_touch'] = has_touch
        if user_agent:
            opts['user_agent'] = user_agent
        if reduced_motion:
            opts['reduced_motion'] = reduced_motion
        if geolocation:
            opts['geolocation'] = geolocation
            opts['permissions'] = ['geolocation']
        opts['service_workers'] = service_workers
        self.ctx = pw_browser.new_context(**opts)
        self.ctx.add_init_script(INIT)
        self.usage = []          # every usage batch the page tried to send
        self.console_errors = []

        def on_usage(route):
            try:
                body = route.request.post_data
                if body:
                    self.usage.append(json.loads(body))
            except Exception:
                pass
            route.abort()
        self.ctx.route('**/api/usage*', on_usage)

        if not tiles:
            self.ctx.route(re.compile(r'https://(tile\.openstreetmap\.org|tiles\.stadiamaps\.com)/'),
                           lambda r: r.fulfill(status=200, content_type='image/png', body=BLANK_PNG))
        if fixture or resources is not None:
            body = json.dumps(resources) if resources is not None else FIXTURE.read_text()
            self.ctx.route('**/api/resources', lambda r: r.fulfill(
                status=200, content_type='application/json', body=body))

        if events is not None:
            self.ctx.route(re.compile(r'/api/community/events(\?|$)'), lambda r: r.fulfill(
                status=200, content_type='application/json',
                body=json.dumps({'count': len(events), 'events': events})))
        if posts is not None:
            self.ctx.route(re.compile(r'/api/community/posts(\?|$)'), lambda r: r.fulfill(
                status=200, content_type='application/json',
                body=json.dumps({'count': len(posts), 'posts': posts})))

        self.page = self.ctx.new_page()
        # The usage POST is aborted above, and Chromium logs that as an error: it
        # is ours, not the page's. Any other failed request still counts.
        self.page.on('console', lambda m: self.console_errors.append(f"{m.text} {m.location.get('url', '')}".strip())
                     if m.type == 'error' and '/api/usage' not in m.location.get('url', '') else None)
        self.page.on('pageerror', lambda e: self.console_errors.append(str(e)))
        if clock:
            # Date only: timers keep running, so the app behaves as usual.
            self.page.clock.set_fixed_time(clock if isinstance(clock, datetime) else datetime.fromisoformat(clock))
        if running_clock:
            # A clock that starts at this time and runs: page.clock.fast_forward() moves it on.
            self.page.clock.install(time=datetime.fromisoformat(running_clock))
        self.cdp = self.ctx.new_cdp_session(self.page)
        if THROTTLE if throttle is None else throttle:
            self.cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
            self.cdp.send('Network.enable')
            self.cdp.send('Network.emulateNetworkConditions', {
                'offline': False, 'latency': 150,
                'downloadThroughput': 1.6 * 1024 * 1024 / 8, 'uploadThroughput': 750 * 1024 / 8})

    def open(self, path='/', wait='.resource-item', settle=0.4):
        self.page.goto(BASE_URL + path)
        if wait:
            self.page.wait_for_selector(wait, timeout=30000)
        if settle:
            self.page.wait_for_timeout(settle * 1000)
        return self.page

    def events(self, kind=None):
        """Usage events the page tried to send, flattened."""
        out = [e for batch in self.usage for e in batch.get('events', [])]
        return [e for e in out if e.get('kind') == kind] if kind else out

    def flush_usage(self):
        """Usage is batched every 5 s and on pagehide; ask for it now."""
        before = len(self.usage)
        self.page.evaluate("window.dispatchEvent(new Event('pagehide'))")
        end = time.time() + 3
        while len(self.usage) == before and time.time() < end:
            self.page.wait_for_timeout(50)
        self.page.wait_for_timeout(200)

    def close(self):
        self.ctx.close()

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


class Harness:
    def __init__(self, playwright):
        self.playwright = playwright
        self.browser = playwright.chromium.launch()

    def session(self, **kw):
        return Session(self.browser, self.playwright, **kw)

    def close(self):
        self.browser.close()


def pause(page, seconds):
    """Wait without stopping Playwright's event loop: time.sleep() would keep
    route handlers (the usage capture, the frozen list) from running."""
    page.wait_for_timeout(seconds * 1000)


def cls(page):
    return page.evaluate("window.__cls.filter(e=>!e.inp).reduce((a,e)=>a+e.v,0)")


def ncards(page):
    return page.evaluate("document.querySelectorAll('.resource-item').length")


def rect(page, selector, nth=0):
    """Bounding box of the nth match as {x,y,top,bottom,width,height}, or None."""
    return page.evaluate(
        """([s,n])=>{const e=document.querySelectorAll(s)[n];if(!e)return null;const r=e.getBoundingClientRect();
        return {x:r.x,y:r.y,top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height}}""",
        [selector, nth])


def card(page, name):
    """Locator for the card whose title is exactly `name`."""
    return page.locator('.resource-item').filter(
        has=page.locator('h3', has_text=re.compile('^' + re.escape(name) + '$')))


def search(page, text):
    """Type into the search box and wait for the list, which follows the box (C5a)."""
    page.locator('.search-input').fill(text)
    page.wait_for_timeout(300)


def find_card(page, name, words=None):
    """The card named `name`, reached through the search box: the list draws 40
    places at a time (C5a), so a place past them isn't in the page. Asserts it
    is there, so a check for something missing from a card can't pass without it."""
    search(page, words or name)
    found = card(page, name)
    assert found.count() == 1, f'{name}: {found.count()} cards'
    return found


def show_all(page):
    """Draw every place (C5a): press "Show N more places" until it is gone, and
    open the groups that stand folded after the first 40 (C5c). The
    press is made in the page: a tap or a scroll would count as the visitor
    using the list, which holds updates back (A4d, C5a)."""
    for _ in range(40):
        if not page.evaluate("(() => { const b = document.querySelector('.show-more'); if (b) b.click(); return Boolean(b); })()"):
            page.evaluate("document.querySelectorAll('.group-fold[aria-expanded=\"false\"]').forEach(b => b.click())")
            page.wait_for_timeout(20)
            return
        page.wait_for_timeout(20)
    raise AssertionError('"Show more places" never went away')


def nall(page):
    """How many cards the whole list has, drawn or not."""
    show_all(page)
    return ncards(page)


def set_zip(page, zip_code='64127'):
    page.get_by_role('button', name='Enter a ZIP').click()
    page.locator('#zip-input').fill(zip_code)
    page.locator('#zip-input').press('Enter')
    page.wait_for_selector('.location-bar-settled', timeout=10000)
    page.wait_for_timeout(300)


def run(only=None):
    from playwright.sync_api import sync_playwright
    failed, ran, skipped = [], 0, 0
    with sync_playwright() as p:
        h = Harness(p)
        for name, fn, live in _checks:
            if only and not any(o.lower() in name.lower() for o in only):
                continue
            if not live and not LOCAL:
                skipped += 1
                print(f'SKIP  {name} (local build only)')
                continue
            t = time.time()
            for attempt in (1, 2):
                try:
                    fn(h)
                    print(f'PASS  {name} ({time.time() - t:.1f}s)' + (' on retry' if attempt == 2 else ''))
                    break
                except Exception as e:  # noqa: BLE001
                    if attempt == 1 and 'Timeout' in type(e).__name__:
                        continue  # one retry, for a slow start under throttle only
                    failed.append(name)
                    print(f'FAIL  {name}: {e}')
                    if os.environ.get('E2E_TRACE'):
                        traceback.print_exc()
                    break
            ran += 1
        h.close()
    print(f'\n{ran - len(failed)} passed, {len(failed)} failed, {skipped} skipped  ({BASE_URL})')
    return 1 if failed else 0
