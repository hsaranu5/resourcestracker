#!/usr/bin/env node
/**
 * Local stand-in for the live site, for e2e/run.sh local.
 *
 *   node e2e/serve.js [port]
 *
 * Serves client/build as Vercel does (vercel.json: unknown paths fall back to
 * index.html, except under /static/, where a missing file is a 404) and
 * answers the public API from the frozen list of 2026-12-12, so no check ever
 * touches the database. Nothing is stored: usage POSTs get a 204 and are
 * dropped.
 *
 * A check can make one path misbehave, the way a file does after a release
 * (a service worker's own requests can't be intercepted from the test):
 *
 *   /__e2e/answer?path=/static/js/x.js&as=page-once   the page, 200 text/html, once; then the file
 *   /__e2e/answer?path=/static/js/x.js&as=404         404 every time
 *   /__e2e/answer?path=/&as=hold                      never answered (the socket stays open)
 *   /__e2e/answer?path=/&as=delay:6000                answered after 6 s
 *   /__e2e/answer?path=/static/js/x.js&as=file        back to normal
 *
 * It can also play a second release: /__e2e/release?as=b serves index.html and
 * asset-manifest.json naming every built file with a "b" added to its hash
 * (main.1a2b3c4d.js -> main.1a2b3c4db.js; the same bytes), so two builds with
 * different script names can be visited in one browser. ?as=a goes back. The
 * renamed files can be made to fail with /__e2e/answer like any other path.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const BUILD = path.join(ROOT, 'client', 'build');
const FIXTURE = path.join(ROOT, 'design', 'research', '2026-12-11-smoothness', 'qa', 'fixtures', 'resources-2026-12-12.json');
const PORT = Number(process.argv[2] || process.env.PORT || 4311);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8', '.woff2': 'font/woff2'
};

const json = (res, body, status = 200) => {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Encoding': 'gzip' });
  res.end(zlib.gzipSync(text));
};

const api = (req, res, pathname) => {
  if (pathname === '/api/resources') return json(res, fs.readFileSync(FIXTURE, 'utf8'));
  if (pathname === '/api/community/events') return json(res, { count: 0, events: [] });
  if (pathname === '/api/community/posts') return json(res, { count: 0, posts: [] });
  if (pathname === '/api/usage') { res.writeHead(204); return res.end(); }
  return json(res, { error: 'Not in the local stand-in.' }, 404);
};

const odd = new Map();   // path -> 'page-once' | '404' | 'hold' | 'delay:<ms>'
let release = 'a';       // 'b': the build under other file names

// "b" after the 8-digit hash of a file under /static/, in text that names them.
const HASHED = /([0-9a-f]{8})(\.chunk\.js|\.js|\.css)(?!\.map)/g;
const asRelease = (text) => text.replace(HASHED, '$1b$2');
const BACK = /(\/static\/(?:js|css)\/[^/]*\.[0-9a-f]{8})b(\.chunk\.js|\.js|\.css)$/;

const handler = (req, res, late) => {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost');
  if (pathname.startsWith('/api/')) return api(req, res, pathname);
  if (pathname === '/__e2e/answer') {
    if (searchParams.get('as') === 'file') odd.delete(searchParams.get('path'));
    else odd.set(searchParams.get('path'), searchParams.get('as'));
    res.writeHead(204);
    return res.end();
  }
  if (pathname === '/__e2e/release') {
    release = searchParams.get('as') === 'b' ? 'b' : 'a';
    res.writeHead(204);
    return res.end();
  }
  const mode = odd.get(pathname) || '';
  if (mode === 'hold') return undefined;
  const wait = /^delay:(\d+)$/.exec(mode);
  if (wait && !late) return setTimeout(() => handler(req, res, true), Number(wait[1]));
  if (odd.get(pathname) === '404') {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('Not found');
  }
  if (odd.get(pathname) === 'page-once') {
    odd.delete(pathname);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(fs.readFileSync(path.join(BUILD, 'index.html')));
  }

  const renamed = BACK.exec(pathname);
  const real = renamed && release === 'b' ? renamed[1] + renamed[2] : pathname;
  let file = path.join(BUILD, path.normalize(decodeURIComponent(real)));
  if (!file.startsWith(BUILD)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (pathname.startsWith('/static/')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end('Not found');
    }
    file = path.join(BUILD, 'index.html');
  }
  if (release === 'b' && /(index\.html|asset-manifest\.json)$/.test(file)) {
    const body = zlib.gzipSync(asRelease(fs.readFileSync(file, 'utf8')));
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)], 'Cache-Control': 'no-cache', 'Content-Encoding': 'gzip' });
    return res.end(body);
  }
  const hashed = /\/static\//.test(file);
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  const headers = { 'Content-Type': type, 'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache' };
  // Text goes out gzipped, as the live host sends it, so the throttled load
  // times mean the same thing here.
  if (/gzip/.test(req.headers['accept-encoding'] || '') && /javascript|css|html|json|svg|plain/.test(type)) {
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
    return res.end(zlib.gzipSync(fs.readFileSync(file)));
  }
  res.writeHead(200, headers);
  return fs.createReadStream(file).pipe(res);
};
http.createServer((req, res) => handler(req, res, false)).listen(PORT, '127.0.0.1', () => {
  console.log(`e2e stand-in on http://127.0.0.1:${PORT}`);
});
