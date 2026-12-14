/**
 * POST /api/usage: what is kept, and what the visitor's browser is told.
 * Then what an admin may do with a report.
 * The database and the rate limit are stand-ins, put in place before the
 * controller loads: these tests must never reach DATABASE_URL.
 */
const test = require('node:test');
const assert = require('node:assert');

const stub = (path, exports) => {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports };
};
let inserts;
let fail;
let limited;
stub('../database', {
  query: async (sql, params) => {
    if (fail) throw new Error('no database');
    inserts.push({ sql, params });
    return { rows: [], rowCount: 2 };
  }
});
stub('../rateLimit', async () => limited);
const { ingest, resolveReports, removeReports } = require('./usageController');

const SID = 'abcdef0123456789abcdef01';
const post = async (body) => {
  let status;
  await ingest(
    { body, ip: '127.0.0.1', get: () => undefined },
    { status(code) { status = code; return this; }, end() {} }
  );
  return status;
};
/** The stored rows as { sid, kind, label, ref }. */
const stored = () => inserts.flatMap(({ params }) => {
  const rows = [];
  for (let i = 0; i < params.length; i += 9) {
    rows.push({ sid: params[i], kind: params[i + 1], label: params[i + 2], ref: params[i + 8] });
  }
  return rows;
});
const report = (ref, label = '148') => ({ kind: 'report', label, ref });

test.beforeEach(() => { inserts = []; fail = false; limited = false; });

test('a report with one of the three reasons is stored, and answered 201', async () => {
  for (const ref of ['closed', 'phone', 'moved']) {
    assert.strictEqual(await post({ sid: SID, events: [report(ref)] }), 201);
  }
  assert.deepStrictEqual(stored(), ['closed', 'phone', 'moved'].map((ref) => ({ sid: SID, kind: 'report', label: '148', ref })));
});

test('a report with another reason, or no place, is dropped and answered 503', async () => {
  const bad = [
    report('rude'), report(undefined), report('Closed'), report({ a: 1 }),
    { kind: 'report', ref: 'closed' }, report('closed', ''), report('closed', 'Swope'), report('closed', '1; 2'), report('closed', 148)
  ];
  for (const e of bad) assert.strictEqual(await post({ sid: SID, events: [e] }), 503, JSON.stringify(e));
  assert.deepStrictEqual(inserts, []);
});

test('a dropped report beside a good event: the event is kept, the report is not thanked', async () => {
  assert.strictEqual(await post({ sid: SID, events: [{ kind: 'visit' }, report('rude')] }), 503);
  assert.deepStrictEqual(stored().map((r) => r.kind), ['visit']);
  assert.strictEqual(await post({ sid: SID, events: [{ kind: 'visit' }, report('closed')] }), 201);
});

test('a failed insert, the limit or a bad session: 503 for a report, 204 for a visit', async (t) => {
  t.mock.method(console, 'error', () => {});
  const both = async (sid = SID) => [
    await post({ sid, events: [report('closed')] }),
    await post({ sid, events: [{ kind: 'visit' }] })
  ];
  fail = true;
  assert.deepStrictEqual(await both(), [503, 204]);
  fail = false;
  limited = true;
  assert.deepStrictEqual(await both(), [503, 204]);
  limited = false;
  assert.deepStrictEqual(await both('no'), [503, 204]);
  assert.deepStrictEqual(inserts, []);
});

test('every other batch keeps its 204', async () => {
  assert.strictEqual(await post({ sid: SID, events: [{ kind: 'open', label: '148' }] }), 204);
  assert.strictEqual(stored().length, 1);
  for (const body of [undefined, {}, { sid: SID }, { sid: SID, events: 'x' }, { sid: SID, events: [null, 3, { kind: 'nope' }] }]) {
    assert.strictEqual(await post(body), 204);
  }
  assert.strictEqual(stored().length, 1);
});

// --- What an admin does with reports ---------------------------------------

const call = async (handler, req) => {
  const answer = { status: 200 };
  await handler(req, { status(code) { answer.status = code; return this; }, json(body) { answer.body = body; } });
  return answer;
};
const GROUP = { id: '148', reason: 'closed', upTo: 90 };
const DATES = { from: '2026-12-01', to: '2026-12-13' };

test('the public can never send a resolved report', async () => {
  assert.strictEqual(await post({ sid: SID, events: [{ kind: 'report_resolved', label: '148', ref: 'closed' }] }), 204);
  assert.deepStrictEqual(inserts, []);
});

test('resolving and undoing move one place and reason, up to the newest one shown', async () => {
  assert.deepStrictEqual(await call(resolveReports, { body: { ...GROUP, resolved: true } }), { status: 200, body: { changed: 2 } });
  await call(resolveReports, { body: { ...GROUP, resolved: false } });
  assert.deepStrictEqual(inserts.map((i) => i.params), [
    ['report_resolved', 'report', '148', 'closed', 90],
    ['report', 'report_resolved', '148', 'closed', 90]
  ]);
  for (const { sql } of inserts) assert.match(sql, /^UPDATE .* AND id <= \?$/);
});

test('removing takes only open reports, inside the dates shown', async () => {
  assert.strictEqual((await call(removeReports, { query: { ...GROUP, upTo: '90', ...DATES } })).status, 200);
  assert.deepStrictEqual(inserts[0].params, ['2026-12-01', '2026-12-13', '148', 'closed', 90]);
  assert.match(inserts[0].sql, /e\.kind = 'report' AND/);
});

test('anything short of a full group is refused before the database', async () => {
  const bad = [{ id: undefined }, { id: 'x' }, { reason: 'rude' }, { reason: undefined }, { upTo: undefined }, { upTo: '' }, { upTo: 0 }, { upTo: '9 OR 1=1' }, { upTo: 1.5 }];
  for (const b of bad) {
    assert.strictEqual((await call(resolveReports, { body: { ...GROUP, resolved: true, ...b } })).status, 400, JSON.stringify(b));
    assert.strictEqual((await call(removeReports, { query: { ...GROUP, ...DATES, ...b } })).status, 400, JSON.stringify(b));
  }
  assert.strictEqual((await call(resolveReports, { body: GROUP })).status, 400);
  assert.strictEqual((await call(resolveReports, {})).status, 400);
  for (const d of [{ from: undefined }, { to: 'soon' }]) assert.strictEqual((await call(removeReports, { query: { ...GROUP, ...DATES, ...d } })).status, 400);
  assert.deepStrictEqual(inserts, []);
});

test('a database that fails is a 500 in words', async (t) => {
  t.mock.method(console, 'error', () => {});
  fail = true;
  assert.deepStrictEqual(await call(resolveReports, { body: { ...GROUP, resolved: true } }), { status: 500, body: { error: 'Could not update the report.' } });
  assert.deepStrictEqual(await call(removeReports, { query: { ...GROUP, ...DATES } }), { status: 500, body: { error: 'Could not remove the report.' } });
});
