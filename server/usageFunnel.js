/**
 * The usage log's vocabulary, and the phone map test (the study's section 6).
 *
 * Kept free of the database so `npm run test:server` can run it: there is no
 * Postgres test harness, and the summary's SQL is only smoke-checked against
 * the real table.
 */

const KINDS = new Set([
  'visit', 'tab', 'category', 'search', 'open', 'detail', 'pin', 'call', 'directions',
  'website', 'crisis', 'event_call', 'event_directions', 'print', 'copy', 'carry', 'location', 'report'
]);

// "Something wrong here?" in a place's details: the only things a `report` can
// say (in `ref`). Its label is the place's id. Nothing is typed.
const REPORT_REASONS = new Set(['closed', 'phone', 'moved']);
// A report an admin has dealt with keeps its row under this kind. Not in KINDS:
// nobody can send it.
const RESOLVED = 'report_resolved';
const isReport = (label, ref) => /^\d{1,10}$/.test(label || '') && REPORT_REASONS.has(ref);

// What counts as opening a place, by any route. List "Details" records only
// `detail`, a card or pin tap records `open`, and a pin tap also records `pin`.
const OPENED = new Set(['open', 'detail', 'pin']);
// What a pin tap has to be followed (or preceded) by on the same place.
const FOLLOWED = new Set(['detail', 'call', 'directions']);
const FUNNEL_KINDS = [...new Set([...OPENED, ...FOLLOWED])];

/**
 * N and M of the test that decides the bottom sheet.
 *
 *   rows: one per session: { device, events: [{ kind, label }] }
 *         device comes from the session's `visit` row; label is a resource id.
 *
 *   n  phone sessions that opened a place by any route
 *   m  those in which one place has a `pin` and a `detail`, `call` or `directions`
 *
 * Order is ignored on purpose: events carry no client timestamp or sequence,
 * batches are not awaited, and each row is stamped by the server on insert, so
 * the order inside a session isn't reliable. Tablets and desktops are left out.
 */
const pinFunnel = (rows) => {
  let n = 0;
  let m = 0;
  for (const row of rows || []) {
    if (!row || row.device !== 'mobile') continue;
    const events = (Array.isArray(row.events) ? row.events : []).filter((e) => e && e.label != null);
    if (!events.some((e) => OPENED.has(e.kind))) continue;
    n += 1;
    const pinned = new Set(events.filter((e) => e.kind === 'pin').map((e) => String(e.label)));
    if (events.some((e) => FOLLOWED.has(e.kind) && pinned.has(String(e.label)))) m += 1;
  }
  return { n, m };
};

module.exports = { KINDS, FUNNEL_KINDS, RESOLVED, isReport, pinFunnel };
