#!/usr/bin/env node
/**
 * Local stand-in for the live site, for e2e/run.sh local.
 *
 *   node e2e/serve.js [port]
 *
 * Serves client/build as Vercel does (unknown paths fall back to index.html)
 * and answers the public API from the frozen list of 2026-12-12, so no check
 * ever touches the database. Nothing is stored: usage POSTs get a 204 and are
 * dropped.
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

http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname.startsWith('/api/')) return api(req, res, pathname);

  let file = path.join(BUILD, path.normalize(decodeURIComponent(pathname)));
  if (!file.startsWith(BUILD)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(BUILD, 'index.html');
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
}).listen(PORT, '127.0.0.1', () => {
  console.log(`e2e stand-in on http://127.0.0.1:${PORT}`);
});
