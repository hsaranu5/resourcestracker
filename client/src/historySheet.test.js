/**
 * D1a: the rules for Back and sheets, against jsdom's own window.history
 * (whose back() and forward() are asynchronous and fire popstate, as in a
 * browser). The browser check, e2e/checks/d1a.py, does the same with the real
 * Back button and the screens.
 */
import { createSheetHistory, LAYERS } from './historySheet';

const popped = () => new Promise((resolve) => {
  window.addEventListener('popstate', () => resolve(), { once: true });
});
const back = () => { const p = popped(); window.history.back(); return p; };
const forward = () => { const p = popped(); window.history.forward(); return p; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let sheets;
let closed;
const make = () => {
  closed = [];
  sheets = createSheetHistory({ closeLayer: (l) => closed.push(l) });
  sheets.start();
};

// Every test starts on a plain entry; what a test pushes cuts off the entries
// an earlier one left above.
beforeEach(() => { window.history.replaceState(null, ''); });
afterEach(() => { if (sheets) sheets.stop(); sheets = null; });

const lengthNow = () => window.history.length;

describe('opening', () => {
  test('pushes one entry that names only the layer, and the URL does not change', () => {
    make();
    const url = window.location.href;
    const before = lengthNow();
    expect(sheets.open('detail')).toBe(true);
    expect(lengthNow()).toBe(before + 1);
    expect(window.history.state).toEqual({ sheet: 'detail' });
    expect(window.location.href).toBe(url);
    expect(sheets.isOpen('detail')).toBe(true);
  });

  test('opening one that is already open adds nothing', () => {
    make();
    sheets.open('map');
    const n = lengthNow();
    expect(sheets.open('map')).toBe(true);
    expect(lengthNow()).toBe(n);
  });

  test('a layer opened over another pushes above it', () => {
    make();
    sheets.open('map');
    sheets.open('detail');
    expect(window.history.state).toEqual({ sheet: 'detail' });
    expect(sheets.isOpen('map') && sheets.isOpen('detail')).toBe(true);
  });

  test('the layer order is map, card, then detail or takeaway', () => {
    expect(LAYERS.map).toBeLessThan(LAYERS.card);
    expect(LAYERS.card).toBeLessThan(LAYERS.detail);
    expect(LAYERS.detail).toBe(LAYERS.takeaway);
  });

  test('a browser with no pushState behaves as before, without entries', () => {
    const fake = { state: null };
    const win = { history: fake, addEventListener() {}, removeEventListener() {} };
    const log = [];
    const s = createSheetHistory({ win, closeLayer: (l) => log.push(l) });
    s.start();
    expect(s.open('detail')).toBe(true);
    expect(s.close(['detail'])).toBe(true);
    expect(log).toEqual(['detail']);
    expect(s.isOpen('detail')).toBe(false);
  });
});

describe('closing', () => {
  test('goes back once, closes on popstate, and a second close in flight is ignored', async () => {
    make();
    sheets.open('detail');
    const spy = jest.spyOn(window.history, 'back');
    const done = popped();
    expect(sheets.close(['detail'])).toBe(true);
    expect(sheets.close(['detail'])).toBe(false);
    expect(sheets.busy()).toBe(true);
    expect(closed).toEqual([]);
    await done;
    expect(spy).toHaveBeenCalledTimes(1);
    expect(closed).toEqual(['detail']);
    expect(sheets.busy()).toBe(false);
    expect(window.history.state).toBe(null);
    spy.mockRestore();
  });

  test('nothing opens while a close is in flight', async () => {
    make();
    sheets.open('detail');
    const done = popped();
    sheets.close(['detail']);
    expect(sheets.open('takeaway')).toBe(false);
    await done;
    expect(sheets.isOpen('takeaway')).toBe(false);
  });

  test('runs what comes after once history has settled', async () => {
    make();
    sheets.open('map');
    const order = [];
    sheets.close(['map'], () => order.push('then'));
    expect(order).toEqual([]);
    await wait(50);
    expect(closed).toEqual(['map']);
    expect(order).toEqual(['then']);
  });

  test('closing two layers goes back until history is plain', async () => {
    make();
    sheets.open('map');
    sheets.open('card');
    const start = lengthNow();
    sheets.close(['card', 'map']);
    await wait(80);
    expect(closed.sort()).toEqual(['card', 'map']);
    expect(window.history.state).toBe(null);
    expect(lengthNow()).toBe(start);
  });

  test('details over the map close together with it in one routine (a tablet turned wide)', async () => {
    make();
    sheets.open('map');
    sheets.open('detail');
    const then = jest.fn();
    sheets.close(['detail', 'card', 'map'], then);
    await wait(80);
    expect(closed.sort()).toEqual(['detail', 'map']);
    expect(window.history.state).toBe(null);
    expect(then).toHaveBeenCalledTimes(1);
  });

  test('closing the top layer stops on the entry of the one beneath', async () => {
    make();
    sheets.open('map');
    sheets.open('detail');
    sheets.close(['detail']);
    await wait(50);
    expect(closed).toEqual(['detail']);
    expect(sheets.isOpen('map')).toBe(true);
    expect(window.history.state).toEqual({ sheet: 'map' });
  });

  test('a layer that closes with nothing open does nothing but run what follows', () => {
    make();
    const order = [];
    expect(sheets.close(['detail'], () => order.push('then'))).toBe(true);
    expect(order).toEqual(['then']);
  });

  test('a close with stale entries above keeps going back (no dead Back press)', async () => {
    make();
    sheets.open('detail');
    await back();                    // Back closes it (rule 8)
    expect(closed).toEqual(['detail']);
    await forward();                 // Forward opens nothing (rule 7)
    expect(sheets.isOpen('detail')).toBe(false);
    expect(window.history.state).toEqual({ sheet: 'detail' });
    // Opening again replaces the dead entry (rule 9) ...
    const n = lengthNow();
    sheets.open('detail');
    expect(lengthNow()).toBe(n);
    // ... so one Done leaves a plain entry and one more Back would leave.
    sheets.close(['detail']);
    await wait(50);
    expect(window.history.state).toBe(null);
  });

  test('after two Forwards, a close pops each stale entry in turn', async () => {
    make();
    sheets.open('map');
    sheets.open('detail');
    await back();                    // detail closes, lands on map's entry
    await back();                    // map closes, lands on the plain entry
    expect(closed).toEqual(['detail', 'map']);
    await forward();                 // stale map entry
    await forward();                 // stale detail entry
    sheets.open('takeaway');         // replaces the top stale entry only
    expect(window.history.state).toEqual({ sheet: 'takeaway' });
    sheets.close(['takeaway']);
    await wait(100);
    // The close ended on the first entry that is plain, popping the stale map entry too.
    expect(window.history.state).toBe(null);
  });

  test('a card opened on a stale card entry, over the open map, takes that entry over', async () => {
    make();
    sheets.open('map');
    sheets.open('card');
    await back();                    // the card closes, the map stays
    await forward();                 // the card's stale entry
    expect(closed).toEqual(['card']);
    const n = lengthNow();
    sheets.open('card');
    expect(lengthNow()).toBe(n);
    expect(window.history.state).toEqual({ sheet: 'card' });
    await back();
    expect(closed).toEqual(['card', 'card']);
    expect(window.history.state).toEqual({ sheet: 'map' });
    await back();
    expect(window.history.state).toBe(null);
  });

  test('details opened again on their own stale entry, over the card, do not stack', async () => {
    make();
    sheets.open('map');
    sheets.open('card');
    sheets.open('detail');
    await back();
    await forward();
    const n = lengthNow();
    sheets.open('detail');
    expect(lengthNow()).toBe(n);
    sheets.close(['detail']);
    await wait(50);
    expect(window.history.state).toEqual({ sheet: 'card' });
    expect(sheets.isOpen('card') && sheets.isOpen('map')).toBe(true);
  });

  test('a card closed from a stale details entry steps back to the map, no further', async () => {
    make();
    sheets.open('map');
    sheets.open('card');
    sheets.open('detail');
    await back();
    await forward();
    sheets.close(['card']);
    await wait(80);
    expect(closed).toEqual(['detail', 'card']);
    expect(window.history.state).toEqual({ sheet: 'map' });
    expect(sheets.isOpen('map')).toBe(true);
  });
});

describe('one layer handing its entry to another (D3)', () => {
  test('details become the map on the same entry; the card goes above it, and Back goes card, map, page', async () => {
    make();
    sheets.open('detail');
    const n = lengthNow();
    expect(sheets.swap('detail', 'map')).toBe(true);
    expect(closed).toEqual(['detail']);
    expect(lengthNow()).toBe(n);
    expect(window.history.state).toEqual({ sheet: 'map' });
    expect(sheets.isOpen('map')).toBe(true);
    expect(sheets.isOpen('detail')).toBe(false);
    expect(sheets.open('card')).toBe(true);
    await back();
    expect(closed).toEqual(['detail', 'card']);
    expect(window.history.state).toEqual({ sheet: 'map' });
    await back();
    expect(closed).toEqual(['detail', 'card', 'map']);
    expect(window.history.state).toBeNull();
  });

  test('changes nothing when the first is not open, the second already is, or a close is in flight', async () => {
    make();
    expect(sheets.swap('detail', 'map')).toBe(false);
    sheets.open('map');
    sheets.open('detail');
    expect(sheets.swap('detail', 'map')).toBe(false);
    expect(closed).toEqual([]);
    const p = popped();
    sheets.close('detail');
    expect(sheets.swap('detail', 'takeaway')).toBe(false);
    await p;
    expect(closed).toEqual(['detail']);
    expect(window.history.state).toEqual({ sheet: 'map' });
  });

  test('without entries it only swaps the layers', () => {
    closed = [];
    sheets = createSheetHistory({ closeLayer: (l) => closed.push(l) });   // not started
    const n = lengthNow();
    sheets.open('detail');
    expect(sheets.swap('detail', 'map')).toBe(true);
    expect(closed).toEqual(['detail']);
    expect(lengthNow()).toBe(n);
    expect(window.history.state).toBeNull();
  });
});

describe('popstate', () => {
  test('lands on a plain entry: every open layer closes', async () => {
    make();
    sheets.open('map');
    sheets.open('detail');
    await back();
    await back();
    expect(closed).toEqual(['detail', 'map']);
  });

  test('a Forward onto a sheet entry that is not open opens nothing', async () => {
    make();
    sheets.open('takeaway');
    await back();
    closed.length = 0;
    await forward();
    expect(closed).toEqual([]);
    expect(sheets.isOpen('takeaway')).toBe(false);
  });

  test('after a reload left a stale map entry beneath, one Back closes a detail opened from the list', async () => {
    window.history.replaceState({ sheet: 'map' }, '');
    window.history.pushState(null, '');   // the reload's plain entry
    make();
    sheets.open('detail');
    await back();
    expect(closed).toEqual(['detail']);
    expect(sheets.isOpen('detail')).toBe(false);
  });
});

describe('start', () => {
  test('a sheet entry found on load is made plain and opens nothing', () => {
    window.history.replaceState({ sheet: 'detail' }, '');
    const n = lengthNow();
    make();
    expect(window.history.state).toBe(null);
    expect(lengthNow()).toBe(n);
    expect(closed).toEqual([]);
  });

  test('a plain entry is left alone', () => {
    window.history.replaceState({ other: 1 }, '');
    make();
    expect(window.history.state).toEqual({ other: 1 });
  });
});

describe('no place in history', () => {
  test('every state it writes holds only the layer name', async () => {
    make();
    const seen = [];
    const keep = () => seen.push(JSON.stringify(window.history.state));
    sheets.open('map'); keep();
    sheets.open('detail'); keep();
    sheets.close(['detail']);
    await wait(50); keep();
    sheets.close(['map']);
    await wait(50); keep();
    seen.forEach((s) => expect(s === 'null' || /^\{"sheet":"(map|detail)"\}$/.test(s)).toBe(true));
  });
});
