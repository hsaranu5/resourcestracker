/**
 * B3f: the list's order with no location, and the row that says the three
 * closest places are closed. The rules (order.js) are called directly; the
 * page tests read the rendered cards, because a right sort and a card in the
 * wrong place still sends someone to a closed door. Times are Kansas City's
 * (testClock.js): at('Mon 10:00') is 2026-12-14, at('Sun 22:00') is 2026-12-20.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { loadZipTable } from './zipTable';
import kcZips from './components/admin/kcZips.json';
import { track } from './usage';
import { at } from './testClock';
import { createSearch } from './search';
import { placeStatus } from './status';
import { learnServices } from './lib';
import { kcClock } from './hours';
import { orderByOpen, closestAreClosed } from './order';
import { openNowGroup } from './openNow';
import fixture from './__fixtures__/resources.live.json';
import { showAll } from './testList';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));
jest.mock('./zipTable');

beforeAll(() => learnServices(fixture));

// ---------------------------------------------------------------- helpers

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
const serve = (rows = fixture) => {
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? rows : { events: [], posts: [] }
  }));
};
const setNow = (date) => {
  jest.useFakeTimers();
  jest.setSystemTime(date);
};
const tickTo = (date) => {
  jest.setSystemTime(date);
  act(() => { jest.advanceTimersByTime(60000); });
};
const start = async (when, rows = fixture) => {
  serve(rows);
  setNow(when);
  const view = render(<App />);
  await flush();
  return view.container;
};
const cards = (c) => [...c.querySelectorAll('.resource-item')];
const nameOf = (card) => card.querySelector('h3').textContent;
const names = (c) => cards(c).map(nameOf);
// The first badge in the row is the status; the others are warnings.
const statusOf = (card) => card.querySelector('.badge-row .badge').textContent;
const unconfirmed = (card) => card.querySelector('.badge-warn') !== null;
const switchButton = () => screen.getByRole('button', { name: 'Open now' });
const enterZip = async (c, zip) => {
  fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
  fireEvent.change(c.querySelector('#zip-input'), { target: { value: zip } });
  fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
  await flush();
};
// The cards above the phone-only heading: the places you can go to.
const placedCards = (c) => {
  const out = [];
  for (const el of c.querySelector('.resource-list').children) {
    if (el.classList.contains('list-group-head')) break;
    if (el.classList.contains('resource-item')) out.push(el);
  }
  return out;
};
const closestRow = (c) => c.querySelector('.closest-closed');

const place = (id, name, hours, extra = {}) => ({
  id, name, organization: name, type: 'food', description: '', address: `${id} Main St`, city: 'Kansas City',
  state: 'MO', zip_code: '64128', latitude: 39.0891 + id * 0.002, longitude: -94.5384, phone: '(816) 555-0100',
  website: '', hours, services: 'Meals', eligibility: '', verified: 1, ...extra
});
const line = (id, name, hours, extra = {}) =>
  place(id, name, hours, { address: 'Phone only', latitude: null, longitude: null, zip_code: '', ...extra });

beforeEach(() => {
  serve();
  track.mockClear();
  loadZipTable.mockImplementation(() => Promise.resolve(kcZips));
});
afterEach(() => { jest.useRealTimers(); });

// ---------------------------------------------------------------- the rules

describe('orderByOpen on the live list', () => {
  const clockAt = (date) => kcClock(date);
  const ids = (rows) => rows.map((r) => r.id);
  const order = (when, rows = fixture) => orderByOpen(rows, clockAt(when), null);

  test('every place stays, once', () => {
    const out = order(at('Mon 10:00'));
    expect(out.length).toBe(267);
    expect(new Set(ids(out)).size).toBe(267);
  });

  test('at Mon 10:00 the groups run shown, call-first, closed', () => {
    const when = at('Mon 10:00');
    const clock = clockAt(when);
    const rank = (r) => ({ shown: 0, callFirst: 1, hidden: 2 }[openNowGroup(placeStatus(r, clock, null))]);
    const ranks = order(when).map(rank);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(new Set(ranks)).toEqual(new Set([0, 1, 2]));
  });

  test('inside the shown and call-first groups confirmed places come first, then by name', () => {
    const when = at('Mon 10:00');
    const clock = clockAt(when);
    const rows = order(when).filter((r) => openNowGroup(placeStatus(r, clock, null)) !== 'hidden');
    const flag = (r) => (r.verified === true || r.verified === 1 || r.verified === 'TRUE' ? 0 : 1);
    for (let i = 1; i < rows.length; i += 1) {
      const a = rows[i - 1];
      const b = rows[i];
      if (openNowGroup(placeStatus(a, clock, null)) !== openNowGroup(placeStatus(b, clock, null))) continue;
      expect([b.name, flag(a) <= flag(b)]).toEqual([b.name, true]);
      if (flag(a) === flag(b)) expect(a.name.localeCompare(b.name)).toBeLessThanOrEqual(0);
    }
  });

  test('at Sun 22:00 the closed ones go by when they open next, and the ones with no time go last', () => {
    const when = at('Sun 22:00');
    const clock = clockAt(when);
    const closed = order(when).filter((r) => openNowGroup(placeStatus(r, clock, null)) === 'hidden');
    expect(closed.length).toBeGreaterThan(50);
    // Minutes until the opening; Infinity when the badge promises none.
    const wait = (r) => {
      const { next } = placeStatus(r, clock, null);
      if (!next || typeof next.minutes !== 'number') return Infinity;
      const days = next.today ? 0 : (next.day - clock.day + 7) % 7 || 7;
      return days * 1440 + next.minutes - clock.minutes;
    };
    const waits = closed.map(wait);
    expect(waits.filter((w) => w !== Infinity).length).toBeGreaterThan(20);
    expect(waits).toEqual([...waits].sort((a, b) => a - b));
  });

  test('a closed place with no time to promise follows the ones that have one, whatever its name', () => {
    const rows = [
      place(1, 'Aardvark Pantry', 'Sat 9am-1pm'),
      place(2, 'Beta Office', 'By appointment only', { description: 'Open by appointment.' }),
      place(3, 'Zulu Kitchen', 'Mon 8am-5pm')
    ];
    // Sun 22:00: Zulu opens in 10 hours, Aardvark in 6 days; the appointment place promises nothing.
    const out = orderByOpen(rows, clockAt(at('Sun 22:00')), null).map((r) => r.name);
    expect(out.indexOf('Zulu Kitchen')).toBeLessThan(out.indexOf('Aardvark Pantry'));
  });

  test('the same weekday again is a week away, not now', () => {
    const rows = [
      place(1, 'Early Tuesday', 'Tue 7am-9am'),
      place(2, 'Monday Again', 'Mon 8am-9am')
    ];
    // Mon 10:00: Early Tuesday opens in 21 hours; Monday Again next Monday.
    const out = orderByOpen(rows, clockAt(at('Mon 10:00')), null).map((r) => r.name);
    expect(out).toEqual(['Early Tuesday', 'Monday Again']);
  });

  test('a search is read as the badge reads it: "dentist" on a Tuesday leaves The Beehive among the closed', () => {
    const search = createSearch(fixture);
    const asked = { search, text: 'dentist' };
    const rows = search.run('dentist', fixture).rows;
    const clock = clockAt(at('Tue 13:00'));
    const out = orderByOpen(rows, clock, asked);
    const beehive = out.findIndex((r) => r.id === 21);
    expect(beehive).toBeGreaterThan(-1);
    const group = (r) => openNowGroup(placeStatus(r, clock, asked));
    expect(group(out[beehive])).toBe('hidden');
    for (const r of out.slice(0, beehive)) expect(group(r)).not.toBe('hidden');
  });
});

describe('closestAreClosed', () => {
  const clock = () => kcClock(at('Mon 20:00'));
  const near = (id, hours, extra = {}) => place(id, `P${id}`, hours, { distanceMiles: id, ...extra });
  const SHUT = 'Mon-Fri 8am-5pm';

  test('three closed, then an open one: yes', () => {
    expect(closestAreClosed([near(1, SHUT), near(2, SHUT), near(3, SHUT), near(4, '24/7')], clock(), null)).toBe(true);
  });
  test('the second one open: no', () => {
    expect(closestAreClosed([near(1, SHUT), near(2, '24/7'), near(3, SHUT), near(4, SHUT)], clock(), null)).toBe(false);
  });
  test('three closed and nothing open after them: no', () => {
    expect(closestAreClosed([near(1, SHUT), near(2, SHUT), near(3, SHUT), near(4, SHUT)], clock(), null)).toBe(false);
  });
  test('fewer than three places: no', () => {
    expect(closestAreClosed([near(1, SHUT), near(2, '24/7')], clock(), null)).toBe(false);
  });
  test('an open phone line is not an open place, and a phone line is not one of the closest', () => {
    const rows = [line(9, 'Night Line', '24/7'), near(1, SHUT), near(2, SHUT), near(3, SHUT), near(4, SHUT)];
    expect(closestAreClosed(rows, clock(), null)).toBe(false);
    expect(closestAreClosed([line(9, 'Night Line', '24/7'), ...rows.slice(1, 4), near(5, '24/7')], clock(), null)).toBe(true);
  });
});

// ---------------------------------------------------------------- the page, no location

describe('no location: the cards in order', () => {
  test('at Mon 10:00 no closed card comes before an open one, confirmed come before unconfirmed inside the open and the call-first group', async () => {
    const c = showAll(await start(at('Mon 10:00')));
    const placed = placedCards(c);
    expect(placed.length).toBeGreaterThan(100);
    const OPEN = /^(Open|Closing soon|Hotline 24\/7)/;
    const groupOf = (card) => {
      const text = statusOf(card);
      if (OPEN.test(text)) return 0;
      // A closed place whose hotline answers waits with the call-first ones.
      if (/^Closed/.test(text) && !/Hotline 24\/7/.test(text)) return 2;
      return 1;
    };
    const groups = placed.map(groupOf);
    expect(groups).toEqual([...groups].sort((a, b) => a - b));
    expect(new Set(groups)).toEqual(new Set([0, 1, 2]));
    for (const group of [0, 1]) {
      const inGroup = placed.filter((card) => groupOf(card) === group);
      const flags = inGroup.map((card) => (unconfirmed(card) ? 1 : 0));
      expect(flags).toEqual([...flags].sort((a, b) => a - b));
      expect(flags).toContain(0);
      expect(flags).toContain(1);
    }
  });

  test('at Sun 22:00 no closed card with an opening time comes after one that opens later, or after one with none', async () => {
    const c = showAll(await start(at('Sun 22:00')));
    // Sunday is day 0: "opens 6 am" is today; "opens Mon 8 am" tomorrow.
    const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const waitOf = (text) => {
      const m = /opens (?:(Sun|Mon|Tue|Wed|Thu|Fri|Sat) )?(\d{1,2})(?::(\d\d))? (am|pm)/.exec(text);
      if (!m) return Infinity;
      const hour = (Number(m[2]) % 12) + (m[4] === 'pm' ? 12 : 0);
      const minutes = hour * 60 + Number(m[3] || 0);
      const days = m[1] ? (DAYS.indexOf(m[1]) || 7) : 0;
      return days * 1440 + minutes - 22 * 60;
    };
    const closed = placedCards(c).map(statusOf).filter((t) => /^Closed/.test(t) && !/Hotline 24\/7/.test(t));
    expect(closed.length).toBeGreaterThan(50);
    const waits = closed.map(waitOf);
    expect(waits.filter((w) => w !== Infinity).length).toBeGreaterThan(20);
    expect(waits).toEqual([...waits].sort((a, b) => a - b));
    // The first closed card is the one that opens first in the morning.
    expect(waits[0]).toBeLessThan(12 * 60);
  });

  test('a place closing at 12:00 keeps its position at 12:01', async () => {
    const rows = [
      place(1, 'A Noon Closer', 'Mon-Fri 8am-12pm'),
      place(2, 'M Steady', 'Mon-Fri 8am-5pm'),
      place(3, 'Z Shut', 'Sat 9am-1pm')
    ];
    const c = await start(at('Mon 11:59'), rows);
    expect(names(c)).toEqual(['A Noon Closer', 'M Steady', 'Z Shut']);
    tickTo(at('Mon 12:01'));
    expect(statusOf(cards(c)[0]).startsWith('Closed')).toBe(true);
    expect(names(c)).toEqual(['A Noon Closer', 'M Steady', 'Z Shut']);
  });

  test('a new filter works the order out again with the clock as it stands', async () => {
    const rows = [
      place(1, 'A Noon Closer', 'Mon-Fri 8am-12pm', { type: 'food' }),
      place(2, 'M Steady', 'Mon-Fri 8am-5pm', { type: 'food' }),
      place(3, 'Z Clinic', 'Mon-Fri 8am-5pm', { type: 'health' })
    ];
    const c = await start(at('Mon 11:59'), rows);
    tickTo(at('Mon 12:01'));
    expect(names(c)).toEqual(['A Noon Closer', 'M Steady', 'Z Clinic']);
    fireEvent.click(screen.getByRole('button', { name: /^All$/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Food$/ }));
    expect(names(c)).toEqual(['M Steady', 'A Noon Closer']);
  });

  test('phone-only lines keep their own block under the places, in the same order', async () => {
    const rows = [
      place(1, 'B Shut Place', 'Sat 9am-1pm'),
      place(2, 'C Open Place', 'Mon-Fri 8am-5pm'),
      line(3, 'A Closed Line', 'Sat 9am-1pm'),
      line(4, 'D Night Line', '24/7')
    ];
    const c = await start(at('Mon 10:00'), rows);
    const list = c.querySelector('.resource-list');
    const kinds = [...list.children].map((el) => (el.classList.contains('resource-item') ? nameOf(el) : `head:${el.textContent}`));
    expect(kinds).toEqual([
      'C Open Place', 'B Shut Place',
      'head:Call or text — no walk-in location (2)',
      'D Night Line', 'A Closed Line'
    ]);
  });

  test('with "Open now" on, the sort works inside the shown and call-first blocks', async () => {
    const rows = [
      place(1, 'D Open Unconfirmed', 'Mon-Fri 8am-5pm', { verified: 0 }),
      place(2, 'B Open', 'Mon-Fri 8am-5pm'),
      place(3, 'A Ask', 'By appointment'),
      place(4, 'C Open', 'Mon-Fri 8am-5pm')
    ];
    const c = await start(at('Mon 10:00'), rows);
    fireEvent.click(switchButton());
    expect(names(c)).toEqual(['B Open', 'C Open', 'D Open Unconfirmed', 'A Ask']);
  });

  test('no row says the closest are closed when there is no location', async () => {
    const rows = [
      place(1, 'P1', 'Sat 9am-1pm'), place(2, 'P2', 'Sat 9am-1pm'), place(3, 'P3', 'Sat 9am-1pm'),
      place(4, 'P4', '24/7')
    ];
    const c = await start(at('Mon 20:00'), rows);
    expect(closestRow(c)).toBeNull();
    expect(c.textContent).not.toContain('The 3 closest are closed.');
  });
});

// ---------------------------------------------------------------- the page, with a location

describe('with a location: distance order, and the row', () => {
  const SHUT = 'Mon-Fri 8am-5pm';
  // Five places in a row north of ZIP 64127's centre (in another ZIP, or they would make the centre); ids 1 to 3 are the closest.
  const four = (hours) => [
    place(1, 'Zeta Pantry', hours[0]),
    place(2, 'Yankee Pantry', hours[1]),
    place(3, 'X-ray Pantry', hours[2]),
    place(4, 'Alpha Pantry', hours[3]),
    place(5, 'Bravo Pantry', hours[3])
  ];

  test('after ZIP 64127 the cards are in distance order, closed ones before open ones if they are nearer', async () => {
    const c = await start(at('Mon 20:00'), four([SHUT, SHUT, SHUT, '24/7']));
    await enterZip(c, '64127');
    expect(names(c)).toEqual(['Zeta Pantry', 'Yankee Pantry', 'X-ray Pantry', 'Alpha Pantry', 'Bravo Pantry']);
    const miles = cards(c).map((card) => parseFloat(card.querySelector('.distance').textContent));
    expect(miles).toEqual([...miles].sort((a, b) => a - b));
  });

  test('on the live list, after ZIP 64127 the cards are in distance order', async () => {
    const c = await start(at('Sun 22:00'));
    await enterZip(c, '64127');
    const miles = placedCards(c)
      .map((card) => card.querySelector('.distance'))
      .filter((el) => el && !el.classList.contains('distance-unknown'))
      .map((el) => parseFloat(el.textContent.replace('< 0.1', '0')));
    expect(miles.length).toBeGreaterThan(20);
    expect(miles).toEqual([...miles].sort((a, b) => a - b));
  });

  test('three closed and a fourth open: the row shows, a tap turns the switch on, moves focus to it, removes the row and brings the open place to the top', async () => {
    const c = await start(at('Mon 20:00'), four([SHUT, SHUT, SHUT, '24/7']));
    expect(closestRow(c)).toBeNull();
    await enterZip(c, '64127');
    const row = closestRow(c);
    expect(row).not.toBeNull();
    const list = c.querySelector('.resource-list');
    // The row stands above the first card and says what it says.
    expect(list.firstElementChild).toBe(row);
    expect(row.textContent).toBe('The 3 closest are closed.Show open now');
    expect(switchButton().getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Show open now' }));
    expect(switchButton().getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(switchButton());
    expect(closestRow(c)).toBeNull();
    expect(names(c)[0]).toBe('Alpha Pantry');
    expect(names(c)).toEqual(['Alpha Pantry', 'Bravo Pantry']);
    expect(track).toHaveBeenCalledWith('category', { label: 'open_now' });
  });

  test('the row button is a plain button with the list button look (44 px tall in App.css)', async () => {
    const c = await start(at('Mon 20:00'), four([SHUT, SHUT, SHUT, '24/7']));
    await enterZip(c, '64127');
    const button = screen.getByRole('button', { name: 'Show open now' });
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    expect(button.classList.contains('list-lead-button')).toBe(true);
  });

  test('with the second place open there is no row', async () => {
    const c = await start(at('Mon 20:00'), four([SHUT, '24/7', SHUT, SHUT]));
    await enterZip(c, '64127');
    expect(closestRow(c)).toBeNull();
    expect(c.textContent).not.toContain('The 3 closest are closed.');
  });

  test('with no open place at all there is no row', async () => {
    const c = await start(at('Mon 20:00'), four([SHUT, SHUT, SHUT, SHUT]));
    await enterZip(c, '64127');
    expect(closestRow(c)).toBeNull();
  });

  test('under Shelter there is no row', async () => {
    const rows = four([SHUT, SHUT, SHUT, '24/7']).map((r) => ({ ...r, type: 'shelter' }));
    const c = await start(at('Mon 20:00'), rows);
    await enterZip(c, '64127');
    expect(closestRow(c)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Shelter$/ }));
    expect(closestRow(c)).toBeNull();
    expect(c.textContent).not.toContain('The 3 closest are closed.');
  });

  test('with the switch on there is no row, and turning it off brings it back', async () => {
    const c = await start(at('Mon 20:00'), four([SHUT, SHUT, SHUT, '24/7']));
    await enterZip(c, '64127');
    fireEvent.click(switchButton());
    expect(closestRow(c)).toBeNull();
    fireEvent.click(switchButton());
    expect(closestRow(c)).not.toBeNull();
  });

  test('the minute ticking neither brings the row nor takes it away', async () => {
    const rows = four(['Mon-Fri 8am-8:30pm', SHUT, SHUT, '24/7']);
    const c = await start(at('Mon 20:29'), rows);
    await enterZip(c, '64127');
    // At 20:29 the closest is still open: no row.
    expect(closestRow(c)).toBeNull();
    tickTo(at('Mon 20:31'));
    expect(closestRow(c)).toBeNull();
    expect(names(c)[0]).toBe('Zeta Pantry');
  });

  test('B3a\'s lines stand in the row\'s place: nothing within the radius shows no row', async () => {
    const rows = four([SHUT, SHUT, SHUT, '24/7']).map((r) => ({ ...r, latitude: 39.5 + r.id * 0.01 }));
    const c = await start(at('Mon 20:00'), rows);
    await enterZip(c, '64127');
    expect(c.querySelector('.list-lead')).not.toBeNull();
    expect(closestRow(c)).toBeNull();
  });

  test('a place that closes while the row shows leaves the row where it is', async () => {
    const rows = four([SHUT, SHUT, SHUT, 'Mon-Fri 8am-8:30pm']);
    const c = await start(at('Mon 20:29'), rows);
    await enterZip(c, '64127');
    expect(closestRow(c)).not.toBeNull();
    tickTo(at('Mon 20:31'));
    expect(closestRow(c)).not.toBeNull();
    expect(names(c)).toEqual(['Zeta Pantry', 'Yankee Pantry', 'X-ray Pantry', 'Alpha Pantry', 'Bravo Pantry']);
  });
});
