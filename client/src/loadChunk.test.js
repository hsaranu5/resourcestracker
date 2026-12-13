/**
 * A4c: the rule for files loaded on demand.
 */
import fs from 'fs';
import path from 'path';
import { loadChunk } from './loadChunk';

const online = (value) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value });
afterEach(() => online(true));

test('it resolves to the module', async () => {
  await expect(loadChunk(() => Promise.resolve({ default: 7 }))).resolves.toEqual({ default: 7 });
});

test('every call makes a fresh import: a Retry really asks again', async () => {
  let calls = 0;
  const importer = () => {
    calls += 1;
    return calls === 1 ? Promise.reject(new Error('Loading chunk 7 failed')) : Promise.resolve({ default: 'table' });
  };
  await expect(loadChunk(importer)).rejects.toMatchObject({ stale: false });
  await expect(loadChunk(importer, { retry: true })).resolves.toEqual({ default: 'table' });
  expect(calls).toBe(2);
});

test('a first failure is never "out of date"; a Retry that fails while online is', async () => {
  const gone = () => Promise.reject(new Error('Loading chunk 7 failed'));
  await expect(loadChunk(gone)).rejects.toMatchObject({ stale: false });
  await expect(loadChunk(gone, { retry: true })).rejects.toMatchObject({ stale: true });
});

test('a Retry that fails while offline is just no connection', async () => {
  online(false);
  await expect(loadChunk(() => Promise.reject(new Error('net')), { retry: true })).rejects.toMatchObject({ stale: false });
});

test('an importer that throws at once is a failure too', async () => {
  await expect(loadChunk(() => { throw new Error('boom'); })).rejects.toMatchObject({ stale: false });
});

test('the host answers 404, not the page, for a missing file under /static/, and /admin still gets the page', () => {
  const config = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../vercel.json'), 'utf8'));
  const catchAll = config.rewrites.find((r) => r.destination === '/index.html');
  // Vercel reads `source` as a path pattern; as a regular expression it says the same.
  const pattern = new RegExp(`^${catchAll.source}$`);
  expect(pattern.test('/static/js/none.js')).toBe(false);
  expect(pattern.test('/static/css/none.css')).toBe(false);
  expect(pattern.test('/admin')).toBe(true);
  expect(pattern.test('/')).toBe(true);
  expect(pattern.test('/some/deep/link')).toBe(true);
  expect(pattern.test('/statics')).toBe(true);
  expect(config.rewrites[0]).toEqual({ source: '/api/(.*)', destination: '/api' });
  // Leaving /static/ out of the catch-all is not enough: Vercel adds a rule of
  // its own after ours that answers anything left with the page (seen live,
  // 2026-12-13), so a missing file needs a 404 of its own.
  expect(config.rewrites[2]).toEqual({ source: '/static/(.*)', destination: '/404.html', statusCode: 404 });
  expect(fs.existsSync(path.resolve(__dirname, '../public/404.html'))).toBe(true);
});

test('the service worker never stores a page as a script or a style', () => {
  const sw = fs.readFileSync(path.resolve(__dirname, '../public/sw.js'), 'utf8');
  expect(sw).toMatch(/isPage = \/\^text\\\/html\\b\/i\.test\(response\.headers\.get\('content-type'\)/);
  expect(sw).toMatch(/response\.ok && !isPage &&/);
});
