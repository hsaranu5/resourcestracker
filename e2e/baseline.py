#!/usr/bin/env python3
"""Write e2e/baseline.json once, before any plan item changes the app.

  mainJs, mainCss   byte sizes of the built main bundle (client/build)
  firstVisitBytes   what a fresh phone profile transfers on a first visit to
                    the site as it stood, page and service worker together
                    (study S12, qa/scripts/first-visit-bytes.cjs, with the
                    worker's own requests added)

B5 and E1 compare against these, so nothing overwrites the file: delete it by
hand to measure again.
"""
import json, re, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from harness import BASELINE, ROOT  # noqa: E402


def built(kind, ext):
    files = sorted((ROOT / 'client' / 'build' / 'static' / kind).glob(f'main.*.{ext}'))
    if len(files) != 1:
        raise SystemExit(f'expected one built main.*.{ext}, found {len(files)}: build the client first')
    return files[0].stat().st_size


def first_visit_bytes(url):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 664}, is_mobile=True, has_touch=True,
                            device_scale_factor=2, service_workers='allow')
        ctx.route('**/api/usage*', lambda r: r.abort())
        total = {'bytes': 0, 'requests': 0, 'tiles': 0}

        def done(request):
            try:
                sizes = request.sizes()
            except Exception:
                return
            n = sizes['responseBodySize'] + sizes['responseHeadersSize']
            total['bytes'] += n
            total['requests'] += 1
            if re.search(r'tile\.openstreetmap|stadiamaps', request.url):
                total['tiles'] += n
        ctx.on('requestfinished', done)   # the context also reports the service worker's requests
        page = ctx.new_page()
        page.goto(url, wait_until='networkidle')
        time.sleep(3)                     # the worker installs and fills its cache after load
        b.close()
    return total


if __name__ == '__main__':
    if BASELINE.exists():
        print(f'{BASELINE.name} exists; left alone')
        sys.exit(0)
    url = sys.argv[1] if len(sys.argv) > 1 else 'https://checkpointkc.com'
    visit = first_visit_bytes(url)
    data = {
        'mainJs': built('js', 'js'),
        'mainCss': built('css', 'css'),
        'firstVisitBytes': visit['bytes'],
        'firstVisitTileBytes': visit['tiles'],
        'firstVisitRequests': visit['requests'],
        'measuredAt': time.strftime('%Y-%m-%d'),
        'measuredOn': url,
        'note': 'Sizes of the build at commit 0518d94 (code as 435a12c). Not overwritten by later items.'
    }
    BASELINE.write_text(json.dumps(data, indent=2) + '\n')
    print(json.dumps(data, indent=2))
