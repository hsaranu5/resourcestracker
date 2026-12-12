// The rules the service worker (public/sw.js) uses to keep a page that starts
// with no connection: which files a page names, which a build lists, and which
// stored files no build names any more. The worker itself is checked in a real
// browser (e2e/checks/b3.py, "B3e ..."); here its plain functions are read out
// of the file and run.
import fs from 'fs';
import path from 'path';
import vm from 'vm';

const source = fs.readFileSync(path.resolve(__dirname, '../public/sw.js'), 'utf8');
const sandbox = { self: { addEventListener() {}, location: { origin: 'https://example.test' } }, URL, Promise };
vm.createContext(sandbox);
vm.runInContext(source, sandbox);
const { pagePaths, manifestPaths, zipTablePath, sameFiles, strayPaths } = sandbox;

const PAGE = '<!doctype html><html><head><meta charset="utf-8"/><link rel="icon" href="/favicon.ico"/>'
  + '<link rel="manifest" href="/manifest.json"/><script>var x="<b>";window.a=1</script>'
  + '<script defer="defer" src="/static/js/main.45953f86.js"></script>'
  + '<link href="/static/css/main.11b6d1d3.css" rel="stylesheet"></head><body><div id="root"></div></body></html>';

test('a page names its script and its stylesheet, and nothing else', () => {
  expect(pagePaths(PAGE)).toEqual(['/static/js/main.45953f86.js', '/static/css/main.11b6d1d3.css']);
});

test('the icon, the web manifest, inline scripts and other hosts are not files of the page', () => {
  const html = '<link rel="icon" href="/static/x.ico"/><link rel="manifest" href="/manifest.json"/>'
    + '<script src="https://cdn.example/lib.js"></script><script>1</script>'
    + '<script src="/static/js/a.js?v=2"></script><script src=\'/static/js/b.js\'></script><script src="/static/js/a.js"></script>';
  expect(pagePaths(html)).toEqual(['/static/js/a.js', '/static/js/b.js']);
});

test('a page that names no file (a login page from a hotspot) gives an empty list', () => {
  expect(pagePaths('<html><body>Sign in to the wifi</body></html>')).toEqual([]);
  expect(pagePaths('')).toEqual([]);
});

const MANIFEST = {
  files: {
    'main.js': '/static/js/main.45953f86.js',
    'kc-zips.js': '/static/js/kc-zips.e0f5acc8.chunk.js',
    'static/js/383.5fa6c383.chunk.js': '/static/js/383.5fa6c383.chunk.js',
    'index.html': '/index.html',
    'main.45953f86.js.map': '/static/js/main.45953f86.js.map'
  },
  entrypoints: ['static/js/main.45953f86.js']
};

test('a build lists every file under /static/, maps included, and the ZIP table is found by its name', () => {
  expect(manifestPaths(MANIFEST)).toEqual([
    '/static/js/main.45953f86.js', '/static/js/kc-zips.e0f5acc8.chunk.js',
    '/static/js/383.5fa6c383.chunk.js', '/static/js/main.45953f86.js.map'
  ]);
  expect(zipTablePath(MANIFEST)).toBe('/static/js/kc-zips.e0f5acc8.chunk.js');
});

test('a manifest that cannot be read, or has no ZIP table, gives nothing', () => {
  expect(manifestPaths(null)).toEqual([]);
  expect(manifestPaths({})).toEqual([]);
  expect(manifestPaths({ files: 'no' })).toEqual([]);
  expect(zipTablePath(null)).toBeNull();
  expect(zipTablePath({ files: { 'main.js': '/static/js/main.1.js' } })).toBeNull();
  expect(zipTablePath({ files: { 'x.map': '/static/js/kc-zips.e0f5acc8.chunk.js.map' } })).toBeNull();
});

test('pages that name the same files are the same release, in any order', () => {
  expect(sameFiles(['/static/a.js', '/static/b.css'], ['/static/b.css', '/static/a.js'])).toBe(true);
  expect(sameFiles(['/static/a.js'], ['/static/b.js'])).toBe(false);
  expect(sameFiles(['/static/a.js'], ['/static/a.js', '/static/b.css'])).toBe(false);
});

test('only stored /static/ files that no build names are strays', () => {
  const stored = ['/index.html', '/manifest.json', '/asset-manifest.json',
    '/static/js/main.old.js', '/static/js/main.a.js', '/static/js/main.b.js', '/static/js/383.b.chunk.js'];
  expect(strayPaths(stored, ['/static/js/main.a.js', '/static/js/main.b.js', '/static/js/383.b.chunk.js']))
    .toEqual(['/static/js/main.old.js']);
  expect(strayPaths(['/index.html'], [])).toEqual([]);
});

test('the page is stored only after every file it names, and a bad answer counts as a failure', () => {
  expect(source).toMatch(/await storeFiles\(cache, names\);\s*await cache\.put\(PAGE, page\)/);
  expect(source).toMatch(/!response\.ok \|\| isHtml\(response\)/);
  // The table is fetched on its own and its failure swallowed.
  expect(source).toMatch(/async function storeZipTable[\s\S]*catch \(e\)/);
  expect(source).toMatch(/\/javascript\/i\.test/);
});

// ---- B3i: a page load that never answers --------------------------------
// The worker's fetch handler is run against a small stand-in for its
// environment: a cache of named responses, a network the test answers by hand,
// and timers the test moves on.

test('the admin page is never answered from the copy, and a saved page is whole only with every file', () => {
  expect(sandbox.isAdminPath('/admin')).toBe(true);
  expect(sandbox.isAdminPath('/admin/events')).toBe(true);
  expect(sandbox.isAdminPath('/')).toBe(false);
  expect(sandbox.isAdminPath('/administer')).toBe(false);
  expect(sandbox.pageIsWhole(['/static/a.js', '/static/b.css'], ['/static/b.css', '/static/a.js'])).toBe(true);
  expect(sandbox.pageIsWhole(['/static/a.js', '/static/b.css'], ['/static/a.js'])).toBe(false);
  expect(sandbox.pageIsWhole([], [])).toBe(false);
});

class FakeResponse {
  constructor(body, init = {}) {
    this.body = body;
    this.ok = init.ok !== false;
    const type = (init.headers && init.headers['Content-Type']) || 'text/html; charset=utf-8';
    this.headers = { get: (k) => (/content-type/i.test(k) ? type : null) };
  }
  clone() { return this; }
  text() { return Promise.resolve(this.body); }
}

function worker({ saved = true, files = true, path = '/' }) {
  const stored = new Map();
  if (saved) stored.set('/index.html', new FakeResponse(PAGE));
  if (saved && files) {
    stored.set('/static/js/main.45953f86.js', new FakeResponse('js', { headers: { 'Content-Type': 'text/javascript' } }));
    stored.set('/static/css/main.11b6d1d3.css', new FakeResponse('css', { headers: { 'Content-Type': 'text/css' } }));
  }
  const cache = {
    match: (k) => Promise.resolve(stored.get(typeof k === 'string' ? k : new URL(k.url).pathname)),
    put: (k, v) => { stored.set(typeof k === 'string' ? k : new URL(k.url).pathname, v); return Promise.resolve(); },
    keys: () => Promise.resolve([...stored.keys()].map((k) => ({ url: 'https://example.test' + k })))
  };
  const timers = [];
  let netResolve;
  let netReject;
  const handlers = {};
  const env = {
    self: { addEventListener: (type, fn) => { handlers[type] = fn; }, location: { origin: 'https://example.test' } },
    URL, Promise, Response: FakeResponse,
    caches: { open: () => Promise.resolve(cache), match: (k) => cache.match(k), keys: () => Promise.resolve(['kc-shell-v2']) },
    fetch: (r) => (r && r.mode === 'navigate'
      ? new Promise((res, rej) => { netResolve = res; netReject = rej; })
      : Promise.resolve(new FakeResponse('{}', { headers: { 'Content-Type': 'application/json' } }))),
    setTimeout: (fn, ms) => { timers.push({ fn, ms, live: true }); return timers.length; },
    clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].live = false; }
  };
  vm.createContext(env);
  vm.runInContext(source, env);
  const waiting = [];
  let answered;
  const event = {
    request: { method: 'GET', url: 'https://example.test' + path, mode: 'navigate' },
    respondWith: (p) => { answered = p; },
    waitUntil: (p) => waiting.push(p)
  };
  handlers.fetch(event);
  const result = { stored, answered: () => answered, waiting: () => Promise.all(waiting) };
  result.pass = async (ms) => {          // let `ms` go by: run the timers that are due
    timers.filter((t) => t.live && t.ms <= ms).forEach((t) => { t.live = false; t.fn(); });
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
  };
  result.network = (html) => netResolve(new FakeResponse(html));
  result.networkFails = () => netReject(new Error('offline'));
  result.timers = timers;
  return result;
}

const settled = (p) => Promise.race([p.then((v) => ({ v })), new Promise((r) => setTimeout(() => r('pending'), 20))]);
const NEW_PAGE = PAGE.replace('45953f86', '0badf00d');

test('B3i the network answers before 4 s: its page is used, and the timer is gone', async () => {
  const w = worker({});
  w.network(NEW_PAGE);
  const got = await w.answered();
  expect(got.body).toBe(NEW_PAGE);
  expect(w.timers.every((t) => !t.live)).toBe(true);
});

test('B3i no answer in 4 s and a whole saved page: the saved page is used, and a late answer is swapped in for next time', async () => {
  const w = worker({});
  expect(w.timers.map((t) => t.ms)).toEqual([4000]);
  expect(await settled(w.answered())).toBe('pending');
  await w.pass(4000);
  const got = await w.answered();
  expect(got.body).toBe(PAGE);
  // The network answers at 6 s: the visitor already has a page; the swap stores B for the next visit.
  w.network(NEW_PAGE);
  w.stored.set('/static/js/main.0badf00d.js', new FakeResponse('js', { headers: { 'Content-Type': 'text/javascript' } }));
  await w.waiting();
  expect(w.stored.get('/index.html').body).toBe(NEW_PAGE);
});

test('B3i no whole saved page: nothing is answered from a copy, however long the network takes', async () => {
  for (const options of [{ saved: false }, { files: false }]) {
    const w = worker(options);
    await w.pass(4000);
    expect(await settled(w.answered())).toBe('pending');
    w.network(NEW_PAGE);
    expect((await w.answered()).body).toBe(NEW_PAGE);
  }
});

test('B3i /admin is never answered from the copy: no timer is set', async () => {
  const w = worker({ path: '/admin' });
  expect(w.timers).toEqual([]);
  expect(await settled(w.answered())).toBe('pending');
  w.network(NEW_PAGE);
  expect((await w.answered()).body).toBe(NEW_PAGE);
});

test('B3i a request that fails still gets the saved page, as before', async () => {
  const w = worker({});
  w.networkFails();
  expect((await w.answered()).body).toBe(PAGE);
});
