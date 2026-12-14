/**
 * Private, first-party usage analytics. Design: DESIGN.md (2026-10-29).
 *
 *   POST /api/usage                      public; the site's invisible beacon
 *   GET  /api/admin/usage/summary        admin only; numbers for the Usage screen
 *   GET  /api/admin/usage/export.csv     admin only; the raw rows
 *   PATCH, DELETE /api/admin/usage/reports   admin only; a report dealt with, or removed
 *
 * What is stored, and what is not: a random per-session id the browser makes up,
 * what was tapped, and a coarse place (a ZIP the visitor typed or the nearest
 * one to a device fix, plus the city Vercel derives from the request). Never an
 * IP address, a cookie, or a coordinate; the IP is used only, hashed, as a
 * rate-limit key. Reports are for the two admins, to judge whether the site
 * helps the community.
 *
 * ingest must never get in the visitor's way: bad input is dropped, failures
 * are swallowed, and the reply is 204.
 *
 * One exception: "Something wrong here?" thanks the visitor only for a report
 * that was kept, so a batch holding a `report` gets 201 once a report row is
 * stored and 503 in every other case (nothing valid sent, over the limit, the
 * insert failed). A report never changes what visitors see.
 */

const crypto = require('crypto');
const db = require('../database');
const rateLimited = require('../rateLimit');
const { KINDS, FUNNEL_KINDS, RESOLVED, isReport, pinFunnel } = require('../usageFunnel');
const DEVICES = new Set(['mobile', 'tablet', 'desktop']);

const MAX_EVENTS = 25;
// Libraries and shelters put many people behind one address, so this is
// generous; it only has to stop a runaway script.
const RATE_MAX = 300;
const RATE_WINDOW_MS = 10 * 60 * 1000;

const TZ = 'America/Chicago';
const MAX_RANGE_DAYS = 400;
const DEFAULT_RANGE_DAYS = 30;
const TOP = 25;
const REPORTS_TOP = 100; // each one is something to check, so more than a ranking shows
const EXPORT_LIMIT = 200000;

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

// --- Ingest ----------------------------------------------------------------

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) || null : null);

const decodeHeader = (value) => {
  try { return decodeURIComponent(String(value || '')); } catch (e) { return ''; }
};

const zipOf = (value) => {
  const m = /^\s*(\d{5})(?:-?\d{4})?\s*$/.exec(String(value || ''));
  return m ? m[1] : null;
};

/** One client event → a row's values, or null when it isn't ours to keep. */
const clean = (raw, geo) => {
  if (!raw || typeof raw !== 'object' || !KINDS.has(raw.kind)) return null;

  let label = text(raw.label, 120);
  // Searches are typed free text. A phone number or email in the box is
  // someone's own, not something to keep.
  if (raw.kind === 'search' && label && (/@/.test(label) || (label.match(/\d/g) || []).length >= 7)) label = null;

  const ref = text(raw.ref, 100);
  if (raw.kind === 'report' && !isReport(label, ref)) return null;

  const n = Number.isInteger(raw.n) && raw.n >= 0 && raw.n <= 100000 ? raw.n : null;
  const device = DEVICES.has(raw.device) ? raw.device : null;
  const src = text(raw.src, 40);

  return [
    raw.kind,
    label,
    n,
    zipOf(raw.area) || geo.area,
    geo.city,
    device,
    src && /^[\w.~-]+$/.test(src) ? src.toLowerCase() : null,
    ref
  ];
};

/** POST /api/usage   body: { sid, events: [{ kind, label, n, area, device, src, ref }] } */
const ingest = async (req, res) => {
  const body = req.body || {};
  const events = Array.isArray(body.events) ? body.events : [];
  // Only a report waits for an answer that means something (see the top).
  const dropped = events.some((e) => e && e.kind === 'report') ? 503 : 204;
  try {
    const sid = typeof body.sid === 'string' && /^[\w-]{8,64}$/.test(body.sid) ? body.sid : null;
    if (!sid) return res.status(dropped).end();

    const geo = {
      city: text(decodeHeader(req.get('x-vercel-ip-city')), 80),
      area: zipOf(req.get('x-vercel-ip-postal-code'))
    };
    const rows = events.slice(0, MAX_EVENTS).map((e) => clean(e, geo)).filter(Boolean);
    if (rows.length === 0) return res.status(dropped).end();

    if (await rateLimited(`usage:${sha256(String(req.ip))}`, RATE_MAX, RATE_WINDOW_MS)) return res.status(dropped).end();

    // One statement for the whole batch. 9 columns per row (at defaults to now()).
    const values = rows.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
    await db.query(
      `INSERT INTO usage_events (sid, kind, label, n, area, city, device, src, ref) VALUES ${values}`,
      rows.flatMap((r) => [sid, ...r])
    );
    return res.status(rows.some(([kind]) => kind === 'report') ? 201 : dropped).end();
  } catch (err) {
    console.error('Usage ingest failed:', err.message);
    return res.status(dropped).end();
  }
};

// --- Reports ---------------------------------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (s) => DATE_RE.test(s) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
const addDays = (s, d) => new Date(new Date(`${s}T00:00:00Z`).getTime() + d * 86400000).toISOString().slice(0, 10);
const todayChicago = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

/** from/to as local (Chicago) calendar dates, both inclusive; defaults to the last 30 days. */
const rangeOf = (query) => {
  let to = isDate(query.to) ? query.to : todayChicago();
  let from = isDate(query.from) ? query.from : addDays(to, 1 - DEFAULT_RANGE_DAYS);
  if (from > to) [from, to] = [to, from];
  if (from < addDays(to, 1 - MAX_RANGE_DAYS)) from = addDays(to, 1 - MAX_RANGE_DAYS);
  return { from, to };
};

// The window as Chicago midnight to Chicago midnight, so a "day" in the report
// is the day the admins lived, not a UTC day. Takes two `?`: from, to.
const IN_RANGE = `e.at >= (?::date)::timestamp AT TIME ZONE '${TZ}'
    AND e.at < ((?::date) + 1)::timestamp AT TIME ZONE '${TZ}'`;

const DAY = `to_char(e.at AT TIME ZONE '${TZ}', 'YYYY-MM-DD')`;

/** GET /api/admin/usage/summary?from=YYYY-MM-DD&to=YYYY-MM-DD */
const summary = async (req, res) => {
  const { from, to } = rangeOf(req.query);
  const win = [from, to];
  const q = async (sql, params = []) => (await db.query(sql, [...win, ...params])).rows;

  // Distinct sessions per value of a column, for the "where from" tables.
  const bySessions = (column, kind) => q(
    `SELECT e.${column} AS label, count(DISTINCT e.sid) AS n
       FROM usage_events e
      WHERE ${IN_RANGE} AND e.${column} IS NOT NULL${kind ? ' AND e.kind = ?' : ''}
      GROUP BY 1 ORDER BY n DESC, label LIMIT ${TOP}`,
    kind ? [kind] : []
  );

  const byLabel = (kind) => q(
    `SELECT e.label, count(*) AS n
       FROM usage_events e
      WHERE ${IN_RANGE} AND e.kind = ? AND e.label IS NOT NULL
      GROUP BY 1 ORDER BY n DESC, label LIMIT ${TOP}`,
    [kind]
  );

  // Resources by id (the event label), with the name as it is today. A
  // resource deleted since comes back with a null name.
  const byResource = (kinds, columns, order) => q(
    `SELECT e.label AS id, r.name, ${columns}
       FROM usage_events e
       LEFT JOIN resources r ON r.id::text = e.label
      WHERE ${IN_RANGE} AND e.kind IN (${kinds.map(() => '?').join(', ')}) AND e.label IS NOT NULL
      GROUP BY e.label, r.name ORDER BY ${order} DESC, e.label LIMIT ${TOP}`,
    kinds
  );

  // "Something wrong here?": how many visits said the same of a place, and the
  // last day one did, newest first. Never the session ids themselves. `upTo` is
  // the newest row counted: what an admin then does to the group stops there.
  const reportsOf = (kind) => q(
    `SELECT e.label AS id, r.name, e.ref AS reason, count(DISTINCT e.sid) AS n,
            to_char(max(e.at) AT TIME ZONE '${TZ}', 'YYYY-MM-DD') AS last,
            max(e.id) AS "upTo"
       FROM usage_events e
       LEFT JOIN resources r ON r.id::text = e.label
      WHERE ${IN_RANGE} AND e.kind = ?
      GROUP BY e.label, r.name, e.ref
      ORDER BY max(e.at) DESC, e.label, e.ref LIMIT ${REPORTS_TOP}`,
    [kind]
  );

  try {
    const [
      [totals], daily, kinds, tabs, categories, opened, acted, searches, zeroSearches,
      areas, areaMap, cities, devices, sources, referrers, hours, reports, reportsResolved, sessionRows
    ] = await Promise.all([
      q(`SELECT count(*) FILTER (WHERE e.kind = 'visit') AS visits,
                count(DISTINCT e.sid) AS sessions,
                count(DISTINCT e.sid) FILTER (WHERE e.kind = 'call') AS called,
                count(DISTINCT e.sid) FILTER (WHERE e.kind = 'directions') AS directions,
                count(DISTINCT e.sid) FILTER (WHERE e.kind = 'website') AS website,
                count(DISTINCT e.sid) FILTER (WHERE e.kind IN ('call', 'directions', 'website')) AS acted
           FROM usage_events e WHERE ${IN_RANGE}`),
      q(`SELECT ${DAY} AS day,
                count(*) FILTER (WHERE e.kind = 'visit') AS visits,
                count(DISTINCT e.sid) AS sessions
           FROM usage_events e WHERE ${IN_RANGE} GROUP BY 1 ORDER BY 1`),
      // A report counts as one whether or not it has been dealt with since.
      q(`SELECT CASE WHEN e.kind = '${RESOLVED}' THEN 'report' ELSE e.kind END AS label, count(*) AS n FROM usage_events e
          WHERE ${IN_RANGE} GROUP BY 1 ORDER BY n DESC, label`),
      byLabel('tab'),
      byLabel('category'),
      byResource(['open', 'detail'],
        `count(*) FILTER (WHERE e.kind = 'open') AS opens,
         count(*) FILTER (WHERE e.kind = 'detail') AS details`, 'count(*)'),
      byResource(['call', 'directions', 'website'],
        `count(*) FILTER (WHERE e.kind = 'call') AS calls,
         count(*) FILTER (WHERE e.kind = 'directions') AS directions,
         count(*) FILTER (WHERE e.kind = 'website') AS websites`, 'count(*)'),
      q(`SELECT e.label, count(*) AS n, round(avg(e.n))::int AS results
           FROM usage_events e
          WHERE ${IN_RANGE} AND e.kind = 'search' AND e.label IS NOT NULL
          GROUP BY 1 ORDER BY n DESC, label LIMIT ${TOP}`),
      q(`SELECT e.label, count(*) AS n
           FROM usage_events e
          WHERE ${IN_RANGE} AND e.kind = 'search' AND e.label IS NOT NULL AND e.n = 0
          GROUP BY 1 ORDER BY n DESC, label LIMIT ${TOP}`),
      bySessions('area'),
      // Every area, uncapped: the admin map plots whatever has a centroid.
      q(`SELECT e.area,
                count(DISTINCT e.sid) AS sessions,
                count(*) FILTER (WHERE e.kind IN ('call', 'directions')) AS actions,
                count(*) FILTER (WHERE e.kind = 'search' AND e.n = 0) AS zero
           FROM usage_events e
          WHERE ${IN_RANGE} AND e.area IS NOT NULL
          GROUP BY 1 ORDER BY sessions DESC, e.area`),
      bySessions('city'),
      bySessions('device', 'visit'),
      bySessions('src', 'visit'),
      bySessions('ref', 'visit'),
      q(`SELECT extract(hour FROM e.at AT TIME ZONE '${TZ}')::int AS hour, count(*) AS visits
           FROM usage_events e WHERE ${IN_RANGE} AND e.kind = 'visit' GROUP BY 1 ORDER BY 1`),
      reportsOf('report'),
      reportsOf(RESOLVED),
      // One row per session for the phone map test (usageFunnel.js): its
      // device, which only the visit row carries, and which places it opened,
      // pinned or acted on. Order inside a session is not used. The kinds are
      // constants from our own code, written in as literals: q() puts the
      // window's two parameters first, and these stand before them in the text.
      q(`SELECT e.sid,
                max(e.device) FILTER (WHERE e.kind = 'visit') AS device,
                coalesce(
                  jsonb_agg(DISTINCT jsonb_build_object('kind', e.kind, 'label', e.label))
                    FILTER (WHERE e.label IS NOT NULL AND e.kind IN (${FUNNEL_KINDS.map((k) => `'${k}'`).join(', ')})),
                  '[]'::jsonb) AS events
           FROM usage_events e WHERE ${IN_RANGE} GROUP BY e.sid`)
    ]);

    // Every day in the window, so the chart's x-axis has no holes.
    const dayRows = new Map(daily.map((d) => [d.day, d]));
    const series = [];
    for (let day = from; day <= to; day = addDays(day, 1)) {
      const d = dayRows.get(day);
      series.push({ day, visits: d ? d.visits : 0, sessions: d ? d.sessions : 0 });
    }
    const hourRows = new Map(hours.map((h) => [h.hour, h.visits]));

    res.json({
      range: { from, to, timeZone: TZ },
      totals,
      daily: series,
      kinds,
      tabs,
      categories,
      opened,
      acted,
      searches,
      zeroSearches,
      areas,
      areaMap,
      cities,
      devices,
      sources,
      referrers,
      reports,
      reportsResolved,
      // n: phone sessions that opened a place; m: those that went from a map
      // pin to details, a call or directions on the same place.
      pinFunnel: pinFunnel(sessionRows),
      hours: Array.from({ length: 24 }, (_, hour) => ({ hour, visits: hourRows.get(hour) || 0 }))
    });
  } catch (err) {
    console.error('Usage summary failed:', err.message);
    res.status(500).json({ error: 'Could not load usage.' });
  }
};

// A group of reports as the Usage screen names it: the place, the reason, and
// the newest row it showed. Null when any of them isn't one.
const groupOf = ({ id, reason, upTo } = {}) => {
  const last = Number(upTo);
  return isReport(String(id || ''), reason) && Number.isSafeInteger(last) && last > 0
    ? { id: String(id), reason, upTo: last } : null;
};

/**
 * PATCH /api/admin/usage/reports   body: { id, reason, upTo, resolved }
 *
 * Dealt with (resolved: true), or open again (false). The rows stay, under a
 * kind the public can't send, so no second table: a new report on the same
 * place is an ordinary `report` and shows as open. Earlier ones than the dates
 * on screen go along, or a longer range would show them as open.
 */
const resolveReports = async (req, res) => {
  const { resolved } = req.body || {};
  const group = groupOf(req.body);
  if (!group || typeof resolved !== 'boolean') return res.status(400).json({ error: 'Not a report.' });
  const [was, is] = resolved ? ['report', RESOLVED] : [RESOLVED, 'report'];
  try {
    const { rowCount } = await db.query(
      'UPDATE usage_events SET kind = ? WHERE kind = ? AND label = ? AND ref = ? AND id <= ?',
      [is, was, group.id, group.reason, group.upTo]
    );
    return res.json({ changed: rowCount });
  } catch (err) {
    console.error('Resolving a report failed:', err.message);
    return res.status(500).json({ error: 'Could not update the report.' });
  }
};

/**
 * DELETE /api/admin/usage/reports?id=&reason=&upTo=&from=&to=
 *
 * For mistakes and tests. Gone for good, so only what was on screen goes: open
 * reports, inside the dates shown, up to the newest one shown.
 */
const removeReports = async (req, res) => {
  const { from, to } = req.query;
  const group = groupOf(req.query);
  if (!group || !isDate(from) || !isDate(to)) return res.status(400).json({ error: 'Not a report.' });
  try {
    const { rowCount } = await db.query(
      `DELETE FROM usage_events e
        WHERE ${IN_RANGE} AND e.kind = 'report' AND e.label = ? AND e.ref = ? AND e.id <= ?`,
      [from, to, group.id, group.reason, group.upTo]
    );
    return res.json({ changed: rowCount });
  } catch (err) {
    console.error('Removing a report failed:', err.message);
    return res.status(500).json({ error: 'Could not remove the report.' });
  }
};

// Labels are typed by the public; a cell that starts with = + - @ would run as
// a formula when an admin opens the file in Excel.
const csvCell = (value) => {
  if (value == null) return '';
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** GET /api/admin/usage/export.csv?from=&to=  — raw rows, no session id. */
const exportCsv = async (req, res) => {
  const { from, to } = rangeOf(req.query);
  try {
    const { rows } = await db.query(
      `SELECT to_char(e.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS at,
              e.kind, e.label, e.n, e.area, e.city, e.device, e.src, e.ref
         FROM usage_events e
        WHERE ${IN_RANGE}
        ORDER BY e.at, e.id
        LIMIT ${EXPORT_LIMIT}`,
      [from, to]
    );
    const cols = ['at', 'kind', 'label', 'n', 'area', 'city', 'device', 'src', 'ref'];
    const lines = [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))];
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="usage-${from}_to_${to}.csv"`,
      'Cache-Control': 'no-store'
    });
    res.send(`${lines.join('\r\n')}\r\n`);
  } catch (err) {
    console.error('Usage export failed:', err.message);
    res.status(500).json({ error: 'Could not export usage.' });
  }
};

module.exports = { ingest, summary, resolveReports, removeReports, exportCsv };
