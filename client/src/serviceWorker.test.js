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
