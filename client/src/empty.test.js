/**
 * B3a: the count, the empty state, and Enter in the search box.
 * The rules (empty.js) are called directly over the frozen list of 267; the
 * page tests check the words on screen.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import EventsList from './components/EventsList';
import { loadZipTable } from './zipTable';
import kcZips from './components/admin/kcZips.json';
import { kc } from './testClock';
import { buildZipCentroids, haversineMiles, isFindable, CATEGORIES } from './lib';
import {
  RADII, within, outsideArea, widerOffer, leadFor, noneWithin, noMatchWithin, offerLabel, isPlace, OUTSIDE
} from './empty';
import { createSearch } from './search';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));
jest.mock('./zipTable');

const TOPEKA = { latitude: 39.05, longitude: -95.68 };
const ST_JOSEPH = { latitude: 39.77, longitude: -94.85 };
const centres = buildZipCentroids(fixture);

// The same reading App.js withDistance makes of each record from an origin.
const from = (origin) => fixture.map((r) => {
  const mapped = r.latitude != null && r.longitude != null;
  const centre = !mapped && isFindable(r) ? centres[(r.zip_code || '').trim().slice(0, 5)] : null;
  return {
    ...r,
    distanceMiles: mapped ? haversineMiles(origin.latitude, origin.longitude, r.latitude, r.longitude) : null,
    zipMiles: centre ? haversineMiles(origin.latitude, origin.longitude, centre.latitude, centre.longitude) : null
  };
});
const search = createSearch(fixture);
const rowsAt = (places, category, query) => (mi) =>
  search.run(query, within(places, { category, radius: mi, showDistance: true }));

describe('the rules', () => {
  test('there are 56 ZIPs with a centre and none of them is outside the area; Topeka and St. Joseph are', () => {
    expect(Object.keys(centres).length).toBe(56);
    for (const [zip, centre] of Object.entries(centres)) {
      expect([zip, outsideArea(from(centre))]).toEqual([zip, false]);
    }
    expect(outsideArea(from(TOPEKA))).toBe(true);
    expect(outsideArea(from(ST_JOSEPH))).toBe(true);
    expect(outsideArea(from({ latitude: 39.0997, longitude: -94.5786 }))).toBe(false);
    expect(outsideArea([])).toBe(false);
  });

  test('ZIP 66062, Shelter: nothing mapped within 10 mi, and 25 mi has 18', () => {
    const places = from(centres['66062']);
    const shelters = (mi) => within(places, { category: 'shelter', radius: mi, showDistance: true });
    expect(shelters(10).filter(isPlace)).toEqual([]);
    // The phone lines pass every radius: that is why the list is never empty.
    expect(shelters(10).length).toBe(7);
    expect(widerOffer(10, rowsAt(places, 'shelter', ''))).toEqual({ radius: 25, count: 18 });
    expect(offerLabel({ radius: 25, count: 18 })).toBe('Show 18 within 25 mi');
  });

  test('ZIP 64127, Shelter: a place within 10 mi, so no sentence and no offer', () => {
    const places = from(centres['64127']);
    const rows = within(places, { category: 'shelter', radius: 10, showDistance: true });
    expect(rows.some(isPlace)).toBe(true);
    expect(leadFor({
      showDistance: true, outside: false, category: 'shelter', radius: 10, query: '', rows, closest: false, offer: null
    })).toBeNull();
  });

  test('11 of the 56 ZIPs have no mapped shelter within 10 mi', () => {
    const without = Object.values(centres).filter((c) =>
      !within(from(c), { category: 'shelter', radius: 10, showDistance: true }).some((r) => r.distanceMiles != null));
    expect(without.length).toBe(11);
  });

  test('the offer is the smallest radius with a full match, counted over the places, never a closest match', () => {
    const places = from(centres['64127']);
    expect(widerOffer(1, rowsAt(places, 'all', 'conservancy'))).toEqual({ radius: 10, count: 1 });
    expect(widerOffer(1, rowsAt(places, 'all', 'fairmount'))).toEqual({ radius: 5, count: 1 });
    // Already at the widest, or beyond every match: no offer.
    expect(widerOffer(25, rowsAt(places, 'all', 'conservancy'))).toBeNull();
    expect(widerOffer(1, rowsAt(places, 'all', 'edgerton'))).toBeNull();
    // "tooth pain" is a closest match at every radius: a closest match is not an offer.
    expect(widerOffer(1, rowsAt(places, 'all', 'tooth pain'))).toBeNull();
  });

  test('closest matches with a full match farther out lead with the offer', () => {
    const places = from(centres['64127']);
    const query = 'family conservancy';
    const here = rowsAt(places, 'all', query)(1);
    expect(here.closest).toBe(true);
    const offer = widerOffer(1, rowsAt(places, 'all', query));
    expect(offer).toEqual({ radius: 10, count: 1 });
    expect(leadFor({
      showDistance: true, outside: false, category: 'all', radius: 1, query, rows: here.rows, closest: true, offer
    })).toEqual({ kind: 'offer', empty: false, offer });
  });

  test('what stands above the list in each state', () => {
    const base = { showDistance: true, outside: false, category: 'shelter', radius: 10, query: '', closest: false, offer: null };
    const phone = fixture.find((r) => r.type === 'shelter' && !isFindable(r));
    expect(leadFor({ ...base, rows: [] }))
      .toEqual({ kind: 'none', empty: true, sentence: 'No shelter listed within 10 mi.', offer: null });
    const offer = { radius: 25, count: 18 };
    expect(leadFor({ ...base, rows: [phone], offer }))
      .toEqual({ kind: 'none', empty: false, sentence: 'No shelter listed within 10 mi.', offer });
    expect(leadFor({ ...base, query: 'cot', rows: [] }).sentence).toBe('No shelter matches within 10 mi.');
    // Phone lines left and no wider radius with a place: nothing stands over
    // them. Every crisis line is one, so Crisis never starts with a sentence.
    expect(leadFor({ ...base, rows: [phone] })).toBeNull();
    const lines = fixture.filter((r) => r.type === 'crisis');
    expect(lines.some(isFindable)).toBe(false);
    expect(leadFor({ ...base, category: 'crisis', rows: lines })).toBeNull();
    expect(leadFor({ ...base, outside: true, rows: [phone] })).toEqual({ kind: 'outside', empty: false });
    expect(leadFor({ ...base, outside: true, rows: [] })).toEqual({ kind: 'outside', empty: true });
    // No origin: no radius to blame, and the list's own words when it is empty.
    expect(leadFor({ ...base, showDistance: false, rows: [] }).sentence).toBe('No resources match');
    expect(leadFor({ ...base, showDistance: false, rows: [phone] })).toBeNull();
    expect(OUTSIDE).toBe('That location is outside the Kansas City area.');
  });

  test('the sentence is written whole for every kind of place and radius', () => {
    expect(noneWithin('all', 10)).toBe('No place listed within 10 mi.');
    expect(noneWithin('shelter', 10)).toBe('No shelter listed within 10 mi.');
    expect(noneWithin('veterans', 1)).toBe('No place for veterans listed within 1 mi.');
    expect(noMatchWithin('food', 5)).toBe('No food place matches within 5 mi.');
    for (const c of CATEGORIES) {
      for (const mi of RADII) {
        expect(noneWithin(c.key, mi)).toMatch(new RegExp(`^No [a-z ]+ listed within ${mi} mi\\.$`));
        expect(noneWithin(c.key, mi)).not.toMatch(/undefined/);
      }
    }
  });
});

// ---------------------------------------------------------------- the page

let fix = null;
const realGeolocation = navigator.geolocation;
const realAgent = navigator.userAgent;
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';

const serve = (rows = fixture, events = []) => {
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? rows : { events, posts: [] }
  }));
};

beforeEach(() => {
  serve();
  loadZipTable.mockImplementation(() => Promise.resolve(kcZips));
  fix = null;
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => { fix = (coords) => act(() => ok({ coords })); } }
  });
});
afterEach(() => {
  jest.useRealTimers();
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: realAgent });
});
afterAll(() => {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: realGeolocation });
});

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
const start = async () => {
  const view = render(<App />);
  await screen.findByText('267 found');
  return view.container;
};
const type = (container, text) => fireEvent.change(container.querySelector('.search-input'), { target: { value: text } });
const chip = (name) => screen.getByRole('button', { name: new RegExp(name) });
const pill = (mi) => screen.getByRole('button', { name: `${mi} mi` });
const cards = (container) => [...container.querySelectorAll('.resource-item')];
const lead = (container) => container.querySelector('.list-lead');
const leadButtons = (container) => [...container.querySelectorAll('.list-lead button')].map((b) => b.textContent);
const countText = (container) => container.querySelector('.found-count').textContent;
const useZip = async (container, zip) => {
  fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
  fireEvent.change(container.querySelector('#zip-input'), { target: { value: zip } });
  fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
  await flush();
  expect(screen.getByText(`Distances from ${zip}`)).toBeInTheDocument();
};

describe('the count', () => {
  test('while the list loads there is no number, and the slot is still there; no "0 found" ever shows', async () => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    axios.get.mockImplementation((url) => (/\/resources$/.test(url)
      ? gate.then(() => ({ data: fixture }))
      : Promise.resolve({ data: { events: [], posts: [] } })));
    const { container } = render(<App />);
    expect(container.querySelector('.found-count')).not.toBeNull();
    expect(countText(container)).toBe('');
    expect(container.textContent).not.toContain('0 found');
    await act(async () => { release(); });
    expect(await screen.findByText('267 found')).toBeInTheDocument();
  });

  test('the status line is its own hidden element, empty until a second after the count last changed', async () => {
    jest.useFakeTimers();
    const view = render(<App />);
    await flush();
    const status = () => view.container.querySelector('.count-status');
    expect(status().getAttribute('role')).toBe('status');
    expect(status().classList.contains('visually-hidden')).toBe(true);
    expect(countText(view.container)).toBe('267 found');
    expect(status().textContent).toBe('');
    act(() => { jest.advanceTimersByTime(999); });
    expect(status().textContent).toBe('');
    act(() => { jest.advanceTimersByTime(2); });
    expect(status().textContent).toBe('267 found');
    // A chip: the new count is said within 1.5 s.
    fireEvent.click(chip('Food'));
    const food = countText(view.container);
    expect(food).not.toBe('267 found');
    expect(status().textContent).toBe('267 found');
    act(() => { jest.advanceTimersByTime(1500); });
    expect(status().textContent).toBe(food);
  });

  test('typing "shelter" at 100 ms a letter changes the status line once', async () => {
    jest.useFakeTimers();
    const view = render(<App />);
    await flush();
    act(() => { jest.advanceTimersByTime(1100); });
    const status = () => view.container.querySelector('.count-status').textContent;
    const said = [status()];
    const note = () => { if (status() !== said[said.length - 1]) said.push(status()); };
    let typed = '';
    for (const letter of 'shelter') {
      typed += letter;
      type(view.container, typed);
      act(() => { jest.advanceTimersByTime(100); });
      note();
    }
    act(() => { jest.advanceTimersByTime(1100); });
    note();
    expect(said.length).toBe(2);
    expect(said[0]).toBe('267 found');
    expect(said[1]).toBe(countText(view.container));
  });
});

describe('Enter in the search box', () => {
  test('on a phone it closes the keyboard: the box loses focus', async () => {
    Object.defineProperty(navigator, 'userAgent', { configurable: true, value: IPHONE });
    const container = await start();
    const input = container.querySelector('.search-input');
    input.focus();
    type(container, 'food');
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'a' });
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(document.activeElement).not.toBe(input);
  });

  test('on a computer it stays where it is', async () => {
    const container = await start();
    const input = container.querySelector('.search-input');
    input.focus();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(document.activeElement).toBe(input);
  });
});

describe('the empty state', () => {
  test('without an origin a search with no match says so, with Clear filters, and no radius to widen', async () => {
    const container = await start();
    type(container, 'zzzz');
    expect(lead(container).textContent).toContain('No resources match');
    expect(leadButtons(container)).toEqual(['Clear filters']);
    expect(lead(container).classList.contains('empty-state')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(container.querySelector('.search-input').value).toBe('');
    expect(countText(container)).toBe('267 found');
    expect(lead(container)).toBeNull();
  });

  test('Clear filters empties the search, sets the category to All and the radius to 10, and keeps the location', async () => {
    const container = await start();
    await useZip(container, '64127');
    const full = countText(container);
    fireEvent.click(chip('Food'));
    fireEvent.click(pill(5));
    type(container, 'edgerton');
    expect(cards(container).length).toBe(0);
    expect(lead(container).textContent).toContain('No food place matches within 5 mi.');
    expect(leadButtons(container)).toEqual(['Clear filters']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(container.querySelector('.search-input').value).toBe('');
    expect(chip('All').className).toContain('chip-active');
    expect(pill(10).className).toContain('radius-active');
    expect(countText(container)).toBe(full);
    expect(screen.getByText('Distances from 64127')).toBeInTheDocument();
    expect(lead(container)).toBeNull();
  });

  test('ZIP 64127, radius 1, a search that matches only farther away: the smallest radius with a match, and a tap shows it', async () => {
    const container = await start();
    await useZip(container, '64127');
    fireEvent.click(pill(1));
    type(container, 'conservancy');
    expect(cards(container).length).toBe(0);
    expect(lead(container).textContent).toContain('No place matches within 1 mi.');
    expect(leadButtons(container)).toEqual(['Show 1 within 10 mi', 'Clear filters']);
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 within 10 mi' }));
    expect(pill(10).className).toContain('radius-active');
    expect(cards(container).length).toBe(1);
    expect(container.querySelector('.resource-item h3').textContent).toMatch(/conservancy/i);
    expect(lead(container)).toBeNull();
  });

  test('with no match even at 25 mi only Clear filters shows', async () => {
    const container = await start();
    await useZip(container, '64127');
    fireEvent.click(pill(1));
    type(container, 'edgerton');
    expect(leadButtons(container)).toEqual(['Clear filters']);
  });

  test('closest matches: the offer comes first, then "Closest matches:", then their cards', async () => {
    const container = await start();
    await useZip(container, '64127');
    fireEvent.click(pill(1));
    type(container, 'family conservancy');
    const order = [...container.querySelectorAll('.list-lead, .search-notes, .resource-item')]
      .map((n) => (n.classList.contains('resource-item') ? 'card' : n.className.split(' ')[0]));
    expect(order[0]).toBe('list-lead');
    expect(order[1]).toBe('search-notes');
    expect(order.slice(2).every((x) => x === 'card')).toBe(true);
    expect(lead(container).textContent).toBe('Show 1 within 10 mi');
    expect(container.querySelector('.search-notes').textContent).toContain('Closest matches:');
    expect(lead(container).classList.contains('empty-state')).toBe(false);
  });

  test('ZIP 66062 and Shelter: the sentence and the button start the list, the phone lines follow, a tap shows the shelters', async () => {
    const container = await start();
    await useZip(container, '66062');
    fireEvent.click(chip('Shelter'));
    expect(lead(container).textContent).toContain('No shelter listed within 10 mi.');
    expect(leadButtons(container)).toEqual(['Show 18 within 25 mi', 'Clear filters']);
    const head = container.querySelector('.list-group-head');
    expect(head.textContent).toContain('Call or text');
    // The lead stands above the phone group in the page.
    expect(lead(container).compareDocumentPosition(head) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lead(container).classList.contains('empty-state')).toBe(false);
    expect(cards(container).length).toBe(7);
    fireEvent.click(screen.getByRole('button', { name: 'Show 18 within 25 mi' }));
    expect(lead(container)).toBeNull();
    expect(pill(25).className).toContain('radius-active');
    const placed = cards(container).filter((c) => !c.querySelector('.badge-phone'));
    expect(placed.length).toBe(18);
  });

  test('ZIP 64127 and Shelter show neither the sentence nor the button', async () => {
    const container = await start();
    await useZip(container, '64127');
    fireEvent.click(chip('Shelter'));
    expect(lead(container)).toBeNull();
    expect(container.textContent).not.toContain('listed within');
  });
});

describe('outside the area', () => {
  const inTopeka = async (container) => {
    fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    fix({ ...TOPEKA, accuracy: 20 });
    await flush();
    expect(screen.getByText('Distances from you')).toBeInTheDocument();
  };

  test('the list starts with the sentence and two buttons, with All and with Food, and the phone lines follow', async () => {
    const container = await start();
    await inTopeka(container);
    for (const category of [null, 'Food']) {
      if (category) fireEvent.click(chip(category));
      expect(lead(container).textContent).toContain('That location is outside the Kansas City area.');
      expect(leadButtons(container)).toEqual(['Show all places', 'Enter a ZIP']);
      expect(container.querySelector('.list-group-head').textContent).toContain('Call or text');
      expect(cards(container).every((c) => c.querySelector('.badge-phone'))).toBe(true);
    }
  });

  test('"Show all places" does what Skip does: the full list, no distances', async () => {
    const container = await start();
    await inTopeka(container);
    fireEvent.click(screen.getByRole('button', { name: 'Show all places' }));
    expect(lead(container)).toBeNull();
    expect(screen.getByText('No distances')).toBeInTheDocument();
    expect(countText(container)).toBe('267 found');
    expect(container.querySelector('.distance')).toBeNull();
  });

  test('"Enter a ZIP" puts the cursor in the ZIP field', async () => {
    const container = await start();
    await inTopeka(container);
    fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
    const input = container.querySelector('#zip-input');
    expect(input).not.toBeNull();
    expect(document.activeElement).toBe(input);
    expect(lead(container)).toBeNull();
  });

  test('a ZIP of the 56 never shows it', async () => {
    const container = await start();
    await useZip(container, '66062');
    expect(container.textContent).not.toContain('outside the Kansas City area');
  });
});

describe('Events chips', () => {
  const event = (id, category) => ({
    id, title: `Event ${id}`, organization: 'Test Org', category, status: 'scheduled', description: '',
    startsAt: kc('2026-12-14 10:00').toISOString(), endsAt: kc('2026-12-14 12:00').toISOString()
  });
  const open = async (events) => {
    jest.useFakeTimers();
    jest.setSystemTime(kc('2026-12-14 09:00'));
    axios.get.mockImplementation(() => Promise.resolve({ data: { events } }));
    const view = render(<EventsList />);
    await flush();
    return view.container;
  };

  test('with no events loaded the empty sentence shows and no chips', async () => {
    const container = await open([]);
    expect(screen.getByText('No upcoming events')).toBeInTheDocument();
    expect(container.querySelector('.chip-row')).toBeNull();
  });

  test('with one event the chips show, and stay under a category it is not in', async () => {
    const container = await open([event('a', 'food')]);
    expect(container.querySelector('.chip-row')).not.toBeNull();
    fireEvent.click(chip('Shelter'));
    expect(screen.getByText('No upcoming events')).toBeInTheDocument();
    expect(container.querySelector('.chip-row')).not.toBeNull();
  });

  test('with only an event that is over, there is nothing to filter and no chips', async () => {
    const container = await open([{ ...event('a', 'food'), startsAt: kc('2026-12-13 10:00').toISOString(), endsAt: kc('2026-12-13 12:00').toISOString() }]);
    expect(container.querySelector('.chip-row')).toBeNull();
  });
});
