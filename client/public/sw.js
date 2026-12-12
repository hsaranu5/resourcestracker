/* eslint-disable no-restricted-globals */

/**
 * App shell cache — the smallest thing that makes the offline copy usable.
 *
 * The app has saved a standby copy of the catalogue to localStorage since well
 * before this file existed (serverList.js), but it can only be read once the app's
 * JavaScript has run, and with no connection the page never loaded at all. So
 * the feature only helped if the tab was already open. Caching the shell fixes
 * exactly that: the app boots with no network, then reads the copy it already
 * had.
 *
 * Deliberately not a full PWA — no install prompt, no push. It stores the page
 * and the files the page names, once, so a second visit with no connection
 * starts (see install() and swap()). The API is never cached: stale hours and stale closures are worse
 * than none, and localStorage is already the honest, timestamped fallback that
 * tells the visitor how old the data is.
 */

// v2: v1 could hold the page stored as a script (see the fetch handler); a
// new name throws every such entry away. Kept for the offline start below: the
// cache's layout is the same, only more of it is filled in.
const SHELL = 'kc-shell-v2';
const PAGE = '/index.html';
// The build's own list of its files. The page never mentions the map file, the
// admin file or the ZIP table, so this is where a build's whole set is read.
const BUILD_FILES = '/asset-manifest.json';

/**
 * The scripts and styles a page's HTML names, as paths under /static/. Every one
 * of them has to be stored before the page is worth answering offline: with the
 * HTML alone the visitor gets a blank page and never sees the saved list or the
 * crisis numbers.
 */
function pagePaths(html) {
  const found = [];
  const tags = String(html).match(/<(?:script|link)\b[^>]*>/gi) || [];
  tags.forEach((tag) => {
    const isLink = /^<link/i.test(tag);
    if (isLink && !/\srel\s*=\s*["']?stylesheet/i.test(tag)) return;
    const attr = tag.match(/\s(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const value = attr && (attr[1] || attr[2] || attr[3]);
    if (!value || value.indexOf('/static/') !== 0) return;
    const path = value.split(/[?#]/)[0];
    if (found.indexOf(path) === -1) found.push(path);
  });
  return found;
}

/** Every /static/ file a build's asset-manifest.json lists (maps included). */
function manifestPaths(manifest) {
  const files = manifest && manifest.files;
  if (!files || typeof files !== 'object') return [];
  return Object.keys(files).map((k) => files[k]).filter((v) => typeof v === 'string' && v.indexOf('/static/') === 0);
}

/** The ZIP table's chunk (webpackChunkName "kc-zips"), or null. */
function zipTablePath(manifest) {
  const hit = manifestPaths(manifest).filter((v) => /\/kc-zips\.[^/]*\.js$/.test(v));
  return hit.length ? hit[0] : null;
}

/** Do two pages name the same files? Order does not matter. */
function sameFiles(a, b) {
  return a.length === b.length && a.every((p) => b.indexOf(p) !== -1);
}

/** The stored /static/ paths that no build in `kept` names: these are deleted. */
function strayPaths(stored, kept) {
  return stored.filter((p) => p.indexOf('/static/') === 0 && kept.indexOf(p) === -1);
}

/** The admin page is never answered from the copy: its people need the live one. */
function isAdminPath(pathname) {
  return /^\/admin(\/|$)/.test(pathname);
}

/** A saved page is whole when it names at least one file and every one is stored. */
function pageIsWhole(names, stored) {
  return names.length > 0 && names.every((p) => stored.indexOf(p) !== -1);
}

// How long the network has to answer for the page before the saved page is
// used. A4d gives the list 4 s more after that, so a dead signal ends in the
// saved list within about 8 s.
const PAGE_WAIT_MS = 4000;

const isHtml = (response) => /^text\/html\b/i.test(response.headers.get('content-type') || '');

/** One file of a page: it has to answer 200 and not be the page itself (A4c). */
async function fetchFile(path) {
  const response = await fetch(path);
  if (!response.ok || isHtml(response)) throw new Error('bad answer for ' + path);
  return response;
}

async function storeFiles(cache, paths) {
  // All fetched before any is stored, so one failure leaves the cache as it was.
  const responses = await Promise.all(paths.map(fetchFile));
  await Promise.all(paths.map((p, i) => cache.put(p, responses[i])));
}

/** The build's file list, saved next to the page so a later swap knows what the old build named. */
async function saveBuildFiles(cache) {
  try {
    const response = await fetch(BUILD_FILES, { cache: 'no-cache' });
    if (!response.ok) return null;
    const copy = response.clone();
    const manifest = JSON.parse(await response.text());
    if (!manifestPaths(manifest).length) return null;
    await cache.put(BUILD_FILES, copy);
    return manifest;
  } catch (e) {
    return null;
  }
}

/** Best effort, never throws: a missing 2.3 KB file must not cost a visitor the offline start. */
async function storeZipTable(cache, manifest) {
  try {
    const path = zipTablePath(manifest);
    if (!path) return;
    const response = await fetch(path);
    if (response.ok && /javascript/i.test(response.headers.get('content-type') || '')) {
      await cache.put(path, response);
    }
  } catch (e) { /* the ZIP form says so itself and offers Retry */ }
}

async function install() {
  const cache = await caches.open(SHELL);
  const page = await fetch('/', { cache: 'no-cache' });
  if (!page.ok || !isHtml(page)) throw new Error('no page');
  const names = pagePaths(await page.clone().text());
  if (!names.length) throw new Error('the page names no files');
  // Required: if one fails the install fails, and the browser tries again on a
  // later visit. The page goes in last, so it is never stored without its files.
  await storeFiles(cache, names);
  await cache.put(PAGE, page);
  try { await cache.add('/manifest.json'); } catch (e) { /* not needed to start */ }
  await storeZipTable(cache, await saveBuildFiles(cache));
}

/**
 * A released page, after the visitor has been answered from the network. The
 * saved page is replaced only once every file the new one names is stored, so a
 * connection that drops between the new HTML and its new script leaves the old
 * page and its files in place instead of HTML whose script was never saved.
 */
async function swap(html) {
  const names = pagePaths(html);
  if (!names.length) return;                 // not our page (a portal's login page, say)
  const cache = await caches.open(SHELL);
  const saved = await cache.match(PAGE, { ignoreVary: true });
  const savedNames = saved ? pagePaths(await saved.text()) : [];
  const missing = [];
  for (const p of names) {
    if (!(await cache.match(p, { ignoreVary: true }))) missing.push(p);
  }
  if (saved && sameFiles(names, savedNames) && !missing.length) return;
  await storeFiles(cache, missing);

  const oldBuild = await cache.match(BUILD_FILES, { ignoreVary: true });
  const oldPaths = oldBuild ? await oldBuild.json().then(manifestPaths, () => []) : [];
  await cache.put(PAGE, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  const manifest = await saveBuildFiles(cache);

  // Files that neither this build nor the one it replaces names are dropped.
  // When either list can't be read, nothing is: a stray file costs a few KB, a
  // missing one costs the offline start.
  if (manifest && oldPaths.length && savedNames.length) {
    const kept = names.concat(savedNames, manifestPaths(manifest), oldPaths);
    const stored = (await cache.keys()).map((r) => new URL(r.url).pathname);
    await Promise.all(strayPaths(stored, kept).map((p) => cache.delete(p)));
  }
  await storeZipTable(cache, manifest);
}

/** The saved page, only when every file it names is stored too (B3e's rule). */
async function wholeSavedPage() {
  const cache = await caches.open(SHELL);
  const saved = await cache.match(PAGE, { ignoreVary: true });
  if (!saved) return null;
  const names = pagePaths(await saved.clone().text());
  const stored = [];
  for (const p of names) {
    if (await cache.match(p, { ignoreVary: true })) stored.push(p);
  }
  return pageIsWhole(names, stored) ? saved : null;
}

/**
 * What a page load is answered with: the network's answer, or, when it hasn't
 * come in PAGE_WAIT_MS and `mayUseCopy`, the saved page. With no whole saved
 * page the wait is as long as the network takes. A failed request gets the
 * saved page as it always did.
 */
function answerPage(answer, mayUseCopy) {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (how, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      how(value);
    };
    const timer = mayUseCopy ? setTimeout(() => {
      wholeSavedPage().then((saved) => { if (saved) finish(resolve, saved); }, () => {});
    }, PAGE_WAIT_MS) : 0;
    answer.then(
      (response) => finish(resolve, response),
      () => caches.match(PAGE, { ignoreVary: true }).then((saved) => finish(resolve, saved), (e) => finish(reject, e))
    );
  });
}

// One swap at a time: two page loads in a row would otherwise race over which
// HTML is stored last.
let swapping = Promise.resolve();
function swapLater(html) {
  swapping = swapping.then(() => swap(html)).catch(() => { /* the old page stays */ });
  return swapping;
}

self.addEventListener('install', (event) => {
  event.waitUntil(install().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never serve the API from cache: an out-of-date closure or set of hours can
  // send someone on a walk to a locked door. Let it fail, and let the app fall
  // back to the standby copy, which says how old it is.
  if (url.pathname.startsWith('/api/')) return;

  // Navigations: network first so a released change is picked up, shell second
  // so the app still boots with no connection, and also when the network has
  // not answered in PAGE_WAIT_MS and a whole saved page is there. The request
  // goes on either way, and its answer is swapped in for the next visit.
  if (request.mode === 'navigate') {
    let swapped = Promise.resolve();
    const answer = fetch(request).then((response) => {
      // Only a good page counts as a release; an error page must not
      // replace the saved one.
      if (response.ok && isHtml(response)) swapped = response.clone().text().then(swapLater);
      return response;
    });
    event.waitUntil(answer.then(() => swapped, () => { /* nothing came */ }));
    event.respondWith(answerPage(answer, !isAdminPath(url.pathname)));
    return;
  }

  // Static assets: cache first, and fill the cache as they're fetched.
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((hit) => (
      hit || fetch(request).then((response) => {
        // Never keep a page as a script or a style. A host that answers an
        // unknown path with index.html sends "200 text/html" for a file that
        // is gone after a release; stored here, it would be served as that
        // script for good, and no Retry could ever succeed.
        const isPage = /^text\/html\b/i.test(response.headers.get('content-type') || '');
        if (response.ok && !isPage && (request.destination === 'script' || request.destination === 'style' || request.destination === 'font')) {
          const copy = response.clone();
          caches.open(SHELL).then((cache) => cache.put(request, copy));
        }
        return response;
      })
    ))
  );
});
