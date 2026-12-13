const test = require('node:test');
const assert = require('node:assert');
const { KINDS, FUNNEL_KINDS, pinFunnel } = require('./usageFunnel');

const session = (device, ...events) => ({
  device,
  events: events.map(([kind, label]) => ({ kind, label }))
});

test('pin, copy, carry and report are kinds the log accepts, beside the fourteen it had', () => {
  assert.ok(KINDS.has('pin'));
  assert.ok(KINDS.has('copy'));
  assert.ok(KINDS.has('carry'));
  assert.ok(KINDS.has('report'));
  assert.ok(KINDS.has('open'));
  assert.strictEqual(KINDS.size, 18);
  assert.deepStrictEqual([...FUNNEL_KINDS].sort(), ['call', 'detail', 'directions', 'open', 'pin']);
});

test('pinFunnel: the study\'s fixture gives N = 8 and M = 4', () => {
  const rows = [
    session('mobile', ['open', '12']),                         // A: open only
    session('mobile', ['detail', '12']),                       // B: list Details, which records no open
    session('mobile', ['open', '12'], ['pin', '12'], ['detail', '12']),      // C
    session('mobile', ['open', '30'], ['pin', '30']),          // D: an accidental pin tap
    session('mobile', ['pin', '7'], ['call', '7']),            // F
    session('mobile', ['pin', '7'], ['directions', '7']),      // G
    session('mobile', ['detail', '9'], ['pin', '9']),          // H: stored out of order
    session('mobile', ['pin', '9'], ['detail', '10']),         // I: two different places
    session('desktop', ['pin', '12'], ['detail', '12']),       // E
    session('tablet', ['pin', '12'], ['detail', '12'])         // T
  ];
  assert.deepStrictEqual(pinFunnel(rows), { n: 8, m: 4 });
});

test('pinFunnel: sessions that opened nothing, or have no device, are not counted', () => {
  const rows = [
    session('mobile'),
    { device: 'mobile', events: null },
    session('mobile', ['call', '3']),            // a call with no place opened in the log
    session(null, ['pin', '3'], ['detail', '3']),
    session('mobile', ['pin', 3], ['detail', '3'])  // ids compare as text
  ];
  assert.deepStrictEqual(pinFunnel(rows), { n: 1, m: 1 });
  assert.deepStrictEqual(pinFunnel([]), { n: 0, m: 0 });
  assert.deepStrictEqual(pinFunnel(undefined), { n: 0, m: 0 });
});
