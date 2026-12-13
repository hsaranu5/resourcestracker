/**
 * Private usage analytics, client half. Design: DESIGN.md (2026-10-29).
 *
 *   track('call', { label: String(resource.id) })
 *
 * Events are queued and sent to POST /api/usage in batches: every few seconds,
 * and when the page is hidden or closed. The server stores what was tapped, a
 * random per-session id and a coarse place; never an IP address or coordinate
 * (see server/controllers/usageController.js).
 *
 * Nothing here is visible, and nothing here may get in the way: every export
 * swallows its own errors, and the whole module goes quiet on /admin, on
 * localhost (unless REACT_APP_USAGE_DEV=1), and wherever sessionStorage is
 * unavailable.
 */

import { deviceType, isPhone } from './device';

// The one test for "this is a phone" (device.js), for the rest of the app.
export { isPhone };

const API_URL = process.env.REACT_APP_API_URL || '/api';
const ENDPOINT = `${API_URL}/usage`;

const FLUSH_MS = 5000;
const BATCH = 25;        // the server keeps at most this many per request
const MAX_QUEUE = 100;   // a tab left open offline mustn't grow without bound
const SID_KEY = 'kc_sid';
const VISIT_KEY = 'kc_visit';
const REPORTED_KEY = 'kc_reported';
const REPORT_MS = 8000;

let queue = [];
let timer = null;
let sid = null;
let wired = false;
const reported = new Set(); // "148:closed": what this visit has already said

const enabled = () => {
  if (typeof window === 'undefined') return false;
  if (/^\/admin(\/|$)/.test(window.location.pathname)) return false;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  return !local || process.env.REACT_APP_USAGE_DEV === '1';
};

// Random and meaningless: not derived from anything about the visitor, and gone
// when the tab session ends (or at "Start over").
const newSid = () => {
  const bytes = new Uint8Array(12);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

const sessionId = () => {
  if (sid) return sid;
  let id = window.sessionStorage.getItem(SID_KEY);
  if (!id) {
    id = newSid();
    window.sessionStorage.setItem(SID_KEY, id);
  }
  sid = id;
  return id;
};

const referrerHost = () => {
  try {
    const host = new URL(document.referrer).hostname;
    return host && host !== window.location.hostname ? host : undefined;
  } catch (e) {
    return undefined;
  }
};

const send = (events) => {
  const body = JSON.stringify({ sid, events });
  // A Blob of type application/json: sendBeacon with a bare string goes out as
  // text/plain, which the server's JSON parser would ignore.
  if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))) return;
  if (typeof fetch === 'function') {
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true
    }).catch(() => {});
  }
};

const flush = () => {
  try {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    while (queue.length > 0) send(queue.splice(0, BATCH));
  } catch (e) { /* analytics is best-effort */ }
};

const wire = () => {
  if (wired) return;
  wired = true;
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
};

const enqueue = (event) => {
  if (queue.length >= MAX_QUEUE) queue.shift();
  queue.push(event);
  if (!timer) timer = setTimeout(flush, FLUSH_MS);
};

/** Once per browser session: how the visitor arrived. Called on app start. */
export const startUsage = () => {
  try {
    if (!enabled()) return;
    sessionId();
    wire();
    if (window.sessionStorage.getItem(VISIT_KEY)) return;
    window.sessionStorage.setItem(VISIT_KEY, '1');
    const src = new URLSearchParams(window.location.search).get('src');
    enqueue({ kind: 'visit', device: deviceType(), src: src || undefined, ref: referrerHost() });
  } catch (e) { /* storage unavailable: stay quiet */ }
};

/**
 * Record one interaction. `label` is a name or id, `n` a count, `area` a ZIP.
 *
 * Kinds are whitelisted by the server (server/usageFunnel.js). `pin` is a place
 * chosen from a map pin, labelled with the resource id like `open` and
 * `detail`; `device` rides only on the session's `visit` row.
 */
export const track = (kind, { label, n, area } = {}) => {
  try {
    if (!enabled()) return;
    sessionId();
    wire();
    enqueue({ kind, label, n, area });
  } catch (e) { /* storage unavailable: stay quiet */ }
};

// What this visit has reported, also after a reload while storage works.
const alreadyReported = (key) => {
  if (reported.has(key)) return true;
  try {
    return (window.sessionStorage.getItem(REPORTED_KEY) || '').split(' ').includes(key);
  } catch (e) {
    return false;
  }
};
const rememberReport = (key) => {
  reported.add(key);
  try {
    const before = window.sessionStorage.getItem(REPORTED_KEY);
    window.sessionStorage.setItem(REPORTED_KEY, before ? `${before} ${key}` : key);
  } catch (e) { /* kept in memory above */ }
};

/**
 * "Something wrong here?" on a place's details: the one event the visitor is
 * answered about, so it doesn't go through track(), whose beacon never hears
 * back. Resolves true only when the server says the report is stored (201), or
 * this visit has already sent the same one. `reason`: closed, phone or moved.
 */
export const sendReport = async (id, reason) => {
  let timeout;
  try {
    if (!enabled()) return false;
    const key = `${id}:${reason}`;
    if (alreadyReported(key)) return true;
    // Storage blocked: an id that lives as long as the page.
    try { sessionId(); } catch (e) { sid = sid || newSid(); }
    const aborter = typeof AbortController === 'function' ? new AbortController() : null;
    const late = new Promise((resolve) => {
      timeout = setTimeout(() => {
        resolve(null);
        if (aborter) aborter.abort();
      }, REPORT_MS);
    });
    const sent = fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sid, events: [{ kind: 'report', label: String(id), ref: reason }] }),
      signal: aborter ? aborter.signal : undefined
    });
    const res = await Promise.race([sent, late]);
    if (!res || res.status !== 201) return false;
    rememberReport(key);
    return true;
  } catch (e) {
    return false;
  } finally {
    clearTimeout(timeout);
  }
};

export default track;
