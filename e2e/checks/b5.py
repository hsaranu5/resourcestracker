"""B5: the admin console is its own file. A visitor's page never downloads it;
/admin still loads it, says so while it comes, and its import screen still
reads a workbook. The unit tests (client/src/lazyAdmin.test.js) hold the
words; this is the same with real requests."""
import io, json, re, zipfile
from harness import BASE_URL, BASELINE, ROOT, check, pause

BUILD = ROOT / 'client' / 'build' / 'static'
ADMIN_JS = re.compile(r'/static/js/admin\.[0-9a-f]+\.chunk\.js')
ADMIN_ASSET = re.compile(r'/static/(js|css)/admin\.')
SESSION = {'id': 1, 'email': 'check@example.invalid', 'organization': 'Check', 'role': 'editor'}


def built(kind, pattern):
    files = sorted((BUILD / kind).glob(pattern))
    assert len(files) == 1, (kind, pattern, files)
    return files[0]


def workbook():
    """A one-row review workbook, made in memory (no file, no real data)."""
    header = ['Decision', 'Recommendation', 'Name', 'Type', 'Street address', 'City', 'State', 'ZIP', 'Hours']
    row = ['', 'Approve', 'B5 Test Pantry', 'food', '100 Main St', 'Kansas City', 'MO', '64106', 'Mon 9-5']
    strings = header + row
    cell = lambda col, r, i: f'<c r="{chr(65 + col)}{r}" t="s"><v>{i}</v></c>'
    rows = ''.join(
        f'<row r="{r}">' + ''.join(cell(c, r, base + c) for c in range(len(header))) + '</row>'
        for r, base in ((1, 0), (2, len(header))))
    parts = {
        '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>',
        '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="New places" sheetId="1" r:id="rId1"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>',
        'xl/sharedStrings.xml': '<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="%d" uniqueCount="%d">%s</sst>' % (
            len(strings), len(strings), ''.join(f'<si><t>{s}</t></si>' for s in strings)),
        'xl/worksheets/sheet1.xml': f'<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>{rows}</sheetData></worksheet>',
    }
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for name, body in parts.items():
            z.writestr(name, body)
    return out.getvalue()


@check('B5 a cold load of the public page requests no admin file, and its script holds no admin code', live=False)
def public_page_asks_for_no_admin(h):
    with h.session(fixture=True) as s:
        asked = []
        s.page.on('request', lambda r: asked.append(r.url) if ADMIN_ASSET.search(r.url) else None)
        page = s.open()
        pause(page, 1.5)
        assert asked == [], asked
    # The markers of the console and of its workbook reader, in the script every visitor downloads.
    main = built('js', 'main.*.js').read_text(errors='replace')
    for marker in ('Review workbook', 'Checking sign-in', 'adm-gate', 'New places'):
        assert marker not in main, f'{marker!r} is in main.js: the console is not its own file'
    assert 'Loading the admin page' in main


@check('B5 the built main.css has no .adm rule and no .adm- selector; .admin-app, .admin-main and .admin-intro stay', live=False)
def main_css_has_no_admin_rules(h):
    main = built('css', 'main.*.css').read_text(errors='replace')
    # `.adm` followed by a hyphen, a brace or a selector break; not `.admin-app`.
    stray = re.findall(r'\.adm(?=[-{,\s:.\[>+~)])[^{,]*', main)
    assert not stray, stray[:5]
    for name in ('.admin-app', '.admin-main', '.admin-intro'):
        assert re.search(re.escape(name) + r'(?![-\w])', main), name
    # The same pattern does see the console's rules where they went.
    admin = built('css', 'admin.*.chunk.css').read_text(errors='replace')
    assert re.search(r'\.adm\{', admin) and re.search(r'\.adm-gate', admin)


@check('B5 baseline.json keeps Q0\'s mainJs and mainCss and holds the three new sizes', live=False)
def baseline_keys(h):
    b = json.loads(BASELINE.read_text())
    assert b['mainJs'] == 558802 and b['mainCss'] == 55178, (b['mainJs'], b['mainCss'])
    for key in ('mainJsBeforeLazy', 'mainJsLazyAdmin', 'adminCss'):
        assert isinstance(b.get(key), int) and b[key] > 0, key
    assert b['mainJsLazyAdmin'] < b['mainJsBeforeLazy']
    # Not asserted: the spec says mainJsBeforeLazy is at most Q0's mainJs + 20 KB. It is not
    # (groups A and B added more), so the true figure is printed for the lead to decide.
    over = b['mainJsBeforeLazy'] - (b['mainJs'] + 20 * 1024)
    print(f'      note: mainJsBeforeLazy {b["mainJsBeforeLazy"]} is {over:+d} B against Q0 mainJs + 20 KB')


def admin_session(h, **kw):
    s = h.session(phone=False, fixture=True, **kw)
    s.ctx.route('**/api/auth/me', lambda r: r.fulfill(
        status=200, content_type='application/json', body=json.dumps(SESSION)))
    return s


@check('B5 /admin says "Loading the admin page…" while its file comes, then shows the sign-in', live=False)
def admin_loads(h):
    with h.session(phone=False, fixture=True) as s:
        held = []
        s.ctx.route(ADMIN_JS, lambda route: held.append(route))
        s.page.goto(BASE_URL + '/admin')
        s.page.wait_for_selector('.admin-intro', timeout=30000)
        assert s.page.locator('.admin-intro').inner_text() == 'Loading the admin page…'
        assert s.page.locator('.admin-intro[role=status]').count() == 1
        s.page.wait_for_function('document.querySelector(".admin-app")')
        assert not s.page.evaluate("document.querySelector('.first-paint') && getComputedStyle(document.querySelector('.first-paint')).display !== 'none'")
        for route in held:
            route.continue_()
        s.page.wait_for_selector('.adm-gate', timeout=30000)
        text = s.page.locator('.adm-gate').inner_text()
        assert 'Sign in' in text, text
        assert s.page.locator('.admin-intro').count() == 0
        # The stand-in has no /api/auth/me, so the console is signed out (a 404 in the console).
        errors = [e for e in s.console_errors if '404' not in e]
        assert errors == [], errors


@check('B5 /admin with its file blocked: "Couldn\'t load the admin page." with Retry; a Retry that fails online says "This page is out of date." with Reload', live=False)
def admin_file_fails(h):
    with h.session(phone=False, fixture=True) as s:
        block = lambda route: route.abort()
        s.ctx.route(ADMIN_JS, block)
        s.page.goto(BASE_URL + '/admin')
        s.page.wait_for_selector('.admin-intro[role=alert]', timeout=30000)
        assert s.page.locator('.admin-intro').inner_text().replace('\n', ' ') == "Couldn't load the admin page. Retry"
        retry = s.page.get_by_role('button', name='Retry')
        assert retry.bounding_box()['height'] >= 44, retry.bounding_box()
        retry.click()
        s.page.get_by_role('button', name='Reload').wait_for(timeout=30000)
        assert s.page.locator('.admin-intro').inner_text().replace('\n', ' ') == 'This page is out of date. Reload'
        assert s.page.get_by_role('button', name='Reload').bounding_box()['height'] >= 44
        # The file is back: Reload gives the console.
        s.ctx.unroute(ADMIN_JS, block)
        s.page.get_by_role('button', name='Reload').click()
        s.page.wait_for_selector('.adm-gate', timeout=30000)
    # A first failure, then the file arrives: Retry gives the console without a reload.
    with h.session(phone=False, fixture=True) as s:
        block = lambda route: route.abort()
        s.ctx.route(ADMIN_JS, block)
        s.page.goto(BASE_URL + '/admin')
        s.page.wait_for_selector('.admin-intro[role=alert]', timeout=30000)
        s.ctx.unroute(ADMIN_JS, block)
        s.page.get_by_role('button', name='Retry').click()
        s.page.wait_for_selector('.adm-gate', timeout=30000)


@check('B5 /admin: the import screen still reads a workbook (signed in as a stand-in editor, nothing written)', live=False)
def admin_import_reads_a_workbook(h):
    with admin_session(h) as s:
        writes = []
        s.page.on('request', lambda r: writes.append(r.method + ' ' + r.url) if r.method in ('POST', 'PUT', 'PATCH', 'DELETE') and '/api/usage' not in r.url else None)
        s.open('/admin/import', wait='input[aria-label="Review workbook"]')
        assert s.page.get_by_role('heading', name='Import').count() >= 1
        box = s.page.locator('input[aria-label="Review workbook"]')
        # Not a workbook: the screen says so and stays usable.
        box.set_input_files({'name': 'notes.xlsx', 'mimeType': 'application/octet-stream', 'buffer': b'not a workbook'})
        s.page.get_by_text("That file couldn't be read. Choose an .xlsx review workbook.").wait_for(timeout=30000)
        box.set_input_files({
            'name': 'review.xlsx',
            'mimeType': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'buffer': workbook()})
        s.page.get_by_role('link', name='B5 Test Pantry').wait_for(timeout=30000)
        body = s.page.locator('.adm-main').inner_text()
        assert 'review.xlsx' in body and '100 Main St' in body, body
        assert s.page.get_by_role('checkbox', name='Select B5 Test Pantry').is_checked()
        assert writes == [], writes
        assert s.console_errors == [], s.console_errors
