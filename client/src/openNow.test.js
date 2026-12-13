/**
 * B3c: the "Open now" switch. The rules (openNow.js) are called directly; the
 * page tests read the rendered list, because a rule that is right and a card
 * in the wrong block still sends someone to a closed door. Times are Kansas
 * City's (testClock.js): at('Mon 10:00') is 2026-12-14, and the first
 * Saturday of December 2026 is the 5th.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { loadZipTable } from './zipTable';
import kcZips from './components/admin/kcZips.json';
import { track } from './usage';
import { at, kc } from './testClock';
import { createSearch } from './search';
import { placeStatus } from './status';
import { learnServices } from './lib';
import {
  SHOWN, CALL_FIRST, HIDDEN, openNowGroup, splitOpenNow, countsAt, withoutOpenNow, closedLabel
} from './openNow';
import { kcClock } from './hours';
import fixture from './__fixtures__/resources.live.json';
import { showAll } from './testList';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));
jest.mock('./zipTable');

const byId = (id) => fixture.find((r) => r.id === id);
const clockAt = (date) => kcClock(date);
beforeAll(() => learnServices(fixture));

// ---------------------------------------------------------------- the rules

describe('openNowGroup: one answer for each status A1b and A1c return', () => {
  test.each([
    ['always', { status: 'always' }, SHOWN],
    ['open', { status: 'open' }, SHOWN],
    ['open, with a hotline behind it', { status: 'open', hotline: true }, SHOWN],
    ['closing', { status: 'closing' }, SHOWN],
    ['hotline', { status: 'hotline' }, SHOWN],
    ['unknown', { status: 'unknown' }, CALL_FIRST],
    ['check', { status: 'check' }, CALL_FIRST],
    ['check, call about beds', { status: 'check', beds: true }, CALL_FIRST],
    ['check, call for hours', { status: 'check', askHours: true }, CALL_FIRST],
    ['phone', { status: 'phone' }, CALL_FIRST],
    ['appointment', { status: 'appointment' }, CALL_FIRST],
    ['appointment, sign up first', { status: 'appointment', signUp: true }, CALL_FIRST],
    ['holiday', { status: 'holiday' }, CALL_FIRST],
    ['holiday, no phone', { status: 'holiday', noPhone: true }, CALL_FIRST],
    ['closed with a hotline that answers', { status: 'closed', hotline: true }, CALL_FIRST],
    ['closed', { status: 'closed' }, HIDDEN],
    ['closed, opens later', { status: 'closed', next: { day: 1 } }, HIDDEN],
    ['closed for the season', { status: 'closed', season: true }, HIDDEN],
    ['a status nobody has written yet', { status: 'somethingNew' }, CALL_FIRST]
  ])('%s', (name, read, group) => {
    expect(openNowGroup(read)).toBe(group);
  });
});

describe('the live list', () => {
  const split = (when, asked = null) => splitOpenNow(fixture, clockAt(when), asked);
  const ids = (rows) => rows.map((r) => r.id);
  const withSearch = (text) => ({ search: createSearch(fixture), text });

  test('every place is in exactly one group', () => {
    const s = split(at('Mon 10:00'));
    expect(s.shown.length + s.callFirst.length + s.hidden.length).toBe(267);
  });

  test('at Mon 10:00 Relentless Pursuit is call-first, and every unknown and check record is too', () => {
    const when = at('Mon 10:00');
    const s = split(when);
    expect(ids(s.callFirst)).toContain(46);
    const clock = clockAt(when);
    const unclear = fixture.filter((r) => ['unknown', 'check'].includes(placeStatus(r, clock, null).status));
    expect(unclear.length).toBeGreaterThan(0);
    for (const r of unclear) expect([r.id, ids(s.callFirst).includes(r.id)]).toEqual([r.id, true]);
  });

  test('at Sun 03:00 the 24/7 places still show', () => {
    const s = split(at('Sun 03:00'));
    const always = fixture.filter((r) => r.hours === '24/7');
    expect(always.length).toBeGreaterThan(0);
    for (const r of always) expect(ids(s.shown)).toContain(r.id);
  });

  test('at Sun 22:00 Relentless Pursuit and Sheffield Place are call-first, and 17 phone lines are shown', () => {
    const s = split(at('Sun 22:00'));
    expect(ids(s.callFirst)).toContain(46);
    const sheffield = fixture.find((r) => /sheffield place/i.test(r.name));
    expect(ids(s.callFirst)).toContain(sheffield.id);
    expect(s.shown.length).toBe(17);
  });

  // A7b: a searched service is read from its own hours, as its badge reads it.
  test('"rent" at Mon 10:00 and "meal" at Mon 9:00 keep these out of the shown group', () => {
    const rent = split(at('Mon 10:00'), withSearch('rent'));
    const meal = split(at('Mon 9:00'), withSearch('meal'));
    const found = (text, s, ids_) => {
      const search = createSearch(fixture);
      const matching = search.run(text, fixture).rows.map((r) => r.id);
      for (const id of ids_) expect([text, id, matching.includes(id)]).toEqual([text, id, true]);
      return s;
    };
    found('rent', rent, [23, 86, 139]);
    for (const id of [23, 86, 139]) expect(ids(rent.shown)).not.toContain(id);
    found('meal', meal, [3, 47]);
    for (const id of [3, 47]) expect(ids(meal.shown)).not.toContain(id);
  });

  test('"food clothes" on the first Saturday at 10:00 keeps LifeConnection (131) out of the shown group', () => {
    const asked = withSearch('food clothes');
    const rows = asked.search.run('food clothes', fixture).rows;
    expect(ids(rows)).toContain(131);
    const s = splitOpenNow(rows, clockAt(kc('2026-12-05 10:00')), asked);
    expect(ids(s.shown)).not.toContain(131);
  });

  test('"dentist": The Beehive (21) is hidden on Tuesday at 13:00 and shown on Wednesday at 13:00', () => {
    const asked = withSearch('dentist');
    const rows = asked.search.run('dentist', fixture).rows;
    expect(ids(rows)).toContain(21);
    expect(ids(splitOpenNow(rows, clockAt(at('Tue 13:00')), asked).hidden)).toContain(21);
    expect(ids(splitOpenNow(rows, clockAt(at('Wed 13:00')), asked).shown)).toContain(21);
  });
});

describe('withoutOpenNow', () => {
  const search = createSearch(fixture);
  test.each([
    ['food open now', 'food'],
    ['food now', 'food'],
    ['open now food', 'food'],
    ['Food Open Now', 'Food'],
    ['food asap', 'food'],
    ['currently open food', 'food'],
    ['food open', 'food'],
    ['food open r', 'food'],
    ['open now', ''],
    ['now', ''],
    ['food', 'food']
  ])('%s -> %s', (typed, rest) => {
    const out = withoutOpenNow(typed, search);
    expect(out).toBe(rest);
    expect(search.openNow(out)).toBe(false);
  });
});

test('the closed button says how many, in the singular too', () => {
  expect(closedLabel(84)).toBe('Show 84 closed places');
  expect(closedLabel(1)).toBe('Show 1 closed place');
});

// ---------------------------------------------------------------- the page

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
// The clock moves on: the badges and the count follow it, the list does not.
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
const switchButton = () => screen.getByRole('button', { name: 'Open now' });
const cards = (c) => [...showAll(c).querySelectorAll('.resource-item')];
const nameOf = (card) => card.querySelector('h3').textContent;
const names = (c) => cards(c).map(nameOf);
const badgeOf = (card) => {
  const badge = card.querySelector('.badge-open, .badge-closing, .badge-closed, .badge-check');
  return badge ? badge.textContent : '';
};
const countText = (c) => c.querySelector('.found-count').textContent;
const type = (c, text) => fireEvent.change(c.querySelector('.search-input'), { target: { value: text } });
const heading = (c, pattern) =>
  [...c.querySelectorAll('.list-group-head')].find((h) => pattern.test(h.textContent));
const CALL_FIRST_HEAD = /^Check first/;
const PHONE_HEAD = /^Call or text/;
// The list's children in order: headings, cards, the sentence, the button.
const kinds = (c) => [...c.querySelector('.resource-list').children].map((el) => {
  if (el.classList.contains('resource-item')) return `card:${nameOf(el)}`;
  if (el.classList.contains('list-group-head')) return `head:${el.textContent}`;
  return `${el.tagName.toLowerCase()}:${el.textContent}`;
});
const aboveCallFirst = (c) => {
  const out = [];
  for (const el of showAll(c).querySelector('.resource-list').children) {
    if (el.classList.contains('list-group-head') && CALL_FIRST_HEAD.test(el.textContent)) break;
    if (el.classList.contains('resource-item')) out.push(el);
  }
  return out;
};
const lastButton = (c) => c.querySelector('.resource-list .show-closed');

const place = (id, name, hours, extra = {}) => ({
  id, name, organization: name, type: 'food', description: '', address: `${id} Main St`, city: 'Kansas City',
  state: 'MO', zip_code: '64106', latitude: 39.1, longitude: -94.57, phone: '(816) 555-0100', website: '',
  hours, services: 'Meals', eligibility: '', verified: 1, ...extra
});
const line = (id, name, hours) =>
  place(id, name, hours, { address: 'Phone only', latitude: null, longitude: null, zip_code: '' });

beforeEach(() => {
  serve();
  track.mockClear();
  loadZipTable.mockImplementation(() => Promise.resolve(kcZips));
});
afterEach(() => { jest.useRealTimers(); });

describe('the switch', () => {
  test('it is the first chip, before All, a button that says whether it is pressed', async () => {
    const c = await start(at('Mon 10:00'));
    const chips = [...c.querySelectorAll('.chip-row button')];
    expect(chips[0].textContent.trim()).toBe('Open now');
    expect(chips[1].textContent.trim()).toBe('All');
    expect(chips[0].getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(switchButton());
    expect(switchButton().getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(switchButton());
    expect(switchButton().getAttribute('aria-pressed')).toBe('false');
    expect(countText(c)).toBe('267 found');
  });

  test('at Mon 10:00 no card above the call-first heading reads closed, and the count is all of them', async () => {
    const c = await start(at('Mon 10:00'));
    fireEvent.click(switchButton());
    const above = aboveCallFirst(c);
    expect(above.length).toBeGreaterThan(0);
    for (const card of above) expect([nameOf(card), badgeOf(card).startsWith('Closed')]).toEqual([nameOf(card), false]);
    expect(countText(c)).toBe(`${above.length} open now`);

    // Relentless Pursuit stands under the call-first heading, still reading "Closed now · Hotline 24/7".
    const all = cards(c);
    const rp = all.find((card) => /Relentless Pursuit/.test(nameOf(card)));
    expect(badgeOf(rp)).toBe('Closed now · Hotline 24/7');
    expect(all.indexOf(rp)).toBeGreaterThanOrEqual(above.length);

    // The phone-only cards above the heading all answer now.
    const list = c.querySelector('.resource-list');
    const phoneHead = heading(c, PHONE_HEAD);
    const phoneCards = [];
    let on = false;
    for (const el of list.children) {
      if (el === phoneHead) on = true;
      else if (on && el.classList.contains('list-group-head')) break;
      else if (on) phoneCards.push(el);
    }
    expect(phoneCards.length).toBeGreaterThan(0);
    for (const card of phoneCards) {
      expect(['Open now', 'Closing soon', 'Open 24/7', 'Hotline 24/7']).toContain(badgeOf(card));
    }

    // Every unknown and check record is under the call-first heading.
    const clock = clockAt(at('Mon 10:00'));
    const unclear = fixture.filter((r) => ['unknown', 'check'].includes(placeStatus(r, clock, null).status));
    const aboveNames = new Set(above.map(nameOf));
    for (const r of unclear) expect(aboveNames.has(r.name)).toBe(false);
    for (const r of unclear) expect(names(c)).toContain(r.name);
    expect(heading(c, CALL_FIRST_HEAD).textContent).toMatch(/^Check first: may be open, or by appointment \(\d+\)$/);
    expect(lastButton(c).textContent).toMatch(/^Show \d+ closed places?$/);
  });

  test('at Sun 22:00 the list starts with the phone-only heading and its 17 cards, and no sentence', async () => {
    const c = await start(at('Sun 22:00'));
    fireEvent.click(switchButton());
    const list = c.querySelector('.resource-list');
    expect(list.firstElementChild.classList.contains('list-group-head')).toBe(true);
    expect(list.firstElementChild.textContent).toBe('Call or text — no walk-in location (17)');
    const above = aboveCallFirst(c);
    expect(above.length).toBe(17);
    expect(countText(c)).toBe('17 open now');
    expect(c.textContent).not.toContain('Nothing listed as open right now.');
    // Relentless Pursuit and Sheffield Place wait under the call-first heading, each with a Call button.
    for (const pattern of [/Relentless Pursuit/, /Sheffield Place/]) {
      const card = cards(c).find((el) => pattern.test(nameOf(el)));
      expect(above).not.toContain(card);
      expect(card.querySelector('a[href^="tel:"]')).not.toBeNull();
    }
  });

  test('the order is open place, phone-only heading, 24/7 line, call-first heading, appointment place, last line', async () => {
    const rows = [
      place(1, 'Open Door', 'Mon-Fri 8am-5pm'),
      place(2, 'By Appointment Place', 'By appointment'),
      line(3, 'Night Line', '24/7'),
      line(4, 'Ask Line', 'Call for hours'),
      place(5, 'Shut Door', 'Sat 9am-1pm')
    ];
    const c = await start(at('Mon 10:00'), rows);
    fireEvent.click(switchButton());
    expect(kinds(c)).toEqual([
      'card:Open Door',
      'head:Call or text — no walk-in location (1)',
      'card:Night Line',
      'head:Check first: may be open, or by appointment (2)',
      'card:By Appointment Place',
      'card:Ask Line',
      'button:Show 1 closed place'
    ]);
    expect(countText(c)).toBe('2 open now');
    // The takeaway's button counts every place on screen, the call-first ones too.
    expect(c.querySelector('.takeaway-button').textContent).toContain('Take these 4 with me');
  });

  test('a ticked place that the switch hides stays ticked', async () => {
    const rows = [place(1, 'Open Door', 'Mon-Fri 8am-5pm'), place(5, 'Shut Door', 'Sat 9am-1pm')];
    const c = await start(at('Mon 10:00'), rows);
    fireEvent.click(screen.getByLabelText('Add Shut Door to the printed list'));
    fireEvent.click(switchButton());
    expect(names(c)).toEqual(['Open Door']);
    expect(c.querySelector('.takeaway-button').textContent).toContain('Take 1 with me');
    fireEvent.click(lastButton(c));
    expect(screen.getByLabelText('Add Shut Door to the printed list').checked).toBe(true);
  });

  test('"Clear filters" turns the switch off', async () => {
    const c = await start(at('Mon 10:00'));
    fireEvent.click(switchButton());
    type(c, 'zzzz');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(switchButton().getAttribute('aria-pressed')).toBe('false');
    expect(countText(c)).toBe('267 found');
  });

  test('the tap counts as a category, and Food plus Open now shows only Food cards', async () => {
    const c = await start(at('Mon 10:00'));
    fireEvent.click(screen.getByRole('button', { name: /^Food$/ }));
    fireEvent.click(switchButton());
    expect(track).toHaveBeenCalledWith('category', { label: 'open_now' });
    const icons = cards(c).map((card) => card.querySelector('.resource-icon').getAttribute('style'));
    expect(new Set(icons).size).toBe(1);
    const food = fixture.filter((r) => r.type === 'food').map((r) => r.name);
    for (const name of names(c)) expect(food).toContain(name);
    // Turning it off is not counted again.
    track.mockClear();
    fireEvent.click(switchButton());
    expect(track).not.toHaveBeenCalledWith('category', { label: 'open_now' });
  });
});

describe('typing it', () => {
  test.each([['Sun 22:00'], ['Mon 10:00']])('at %s "food open now" and "food now" show what "food" shows with the switch on', async (when) => {
    const c = await start(at(when));
    type(c, 'food');
    fireEvent.click(switchButton());
    const reference = names(c);
    const referenceAbove = aboveCallFirst(c).length;
    expect(reference.length).toBeGreaterThan(0);
    fireEvent.click(switchButton());
    expect(cards(c).length).toBe(123);

    for (const typed of ['food open now', 'food now']) {
      type(c, typed);
      expect(switchButton().getAttribute('aria-pressed')).toBe('true');
      expect(names(c)).toEqual(reference);
      const above = aboveCallFirst(c);
      expect(above.length).toBe(referenceAbove);
      for (const card of above) expect(badgeOf(card).startsWith('Closed')).toBe(false);
      const closed = Number(/\d+/.exec(lastButton(c).textContent)[0]);
      expect(cards(c).length + closed).toBe(123);
      // The count of searches sent says how many matched before the switch.
      track.mockClear();
      act(() => { jest.advanceTimersByTime(1600); });
      expect(track).toHaveBeenCalledWith('search', { label: typed, n: 123 });
    }
  });

  test('a tap on the switch takes the words out and leaves "food" and all 123 places', async () => {
    const c = await start(at('Sun 22:00'));
    for (const typed of ['food open now', 'food now']) {
      type(c, typed);
      fireEvent.click(switchButton());
      expect(c.querySelector('.search-input').value).toBe('food');
      expect(switchButton().getAttribute('aria-pressed')).toBe('false');
      expect(cards(c).length).toBe(123);
    }
    // The last button does the same.
    type(c, 'food open now');
    fireEvent.click(lastButton(c));
    expect(c.querySelector('.search-input').value).toBe('food');
    expect(cards(c).length).toBe(123);
  });

  test('with "food" typed and the switch on, typing " open now" and deleting it leaves it on', async () => {
    const c = await start(at('Mon 10:00'));
    type(c, 'food');
    fireEvent.click(switchButton());
    type(c, 'food open now');
    expect(switchButton().getAttribute('aria-pressed')).toBe('true');
    type(c, 'food');
    expect(switchButton().getAttribute('aria-pressed')).toBe('true');
    expect(countText(c)).toMatch(/ open now$/);
    // Typed words do not record a category.
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('category', { label: 'open_now' });
  });

  test('deleting the words turns it off again when the chip never did', async () => {
    const c = await start(at('Mon 10:00'));
    type(c, 'food open now');
    expect(switchButton().getAttribute('aria-pressed')).toBe('true');
    type(c, 'food');
    expect(switchButton().getAttribute('aria-pressed')).toBe('false');
    expect(countText(c)).toBe('123 found');
  });

  test('"is hope faith open" at Sun 22:00 says nothing is open, offers the closed one, and a tap shows Hope Faith', async () => {
    const c = await start(at('Sun 22:00'));
    type(c, 'is hope faith open');
    expect(c.querySelector('.resource-list').firstElementChild.textContent).toBe('Nothing listed as open right now.');
    expect(lastButton(c).textContent).toBe('Show 1 closed place');
    expect(cards(c).length).toBe(0);
    fireEvent.click(lastButton(c));
    expect(names(c)).toEqual([byId(20).name]);
  });

  test('with "dentist" typed and the switch on, The Beehive is hidden on Tuesday at 13:00', async () => {
    const c = await start(at('Tue 13:00'));
    type(c, 'dentist');
    fireEvent.click(switchButton());
    expect(names(c)).not.toContain(byId(21).name);
    for (const card of cards(c)) expect([nameOf(card), badgeOf(card).startsWith('Closed')]).toEqual([nameOf(card), false]);
  });

  test('with "dentist" typed and the switch on, The Beehive is shown on Wednesday at 13:00', async () => {
    const c = await start(at('Wed 13:00'));
    type(c, 'dentist');
    fireEvent.click(switchButton());
    expect(names(c)).toContain(byId(21).name);
  });
});

describe('the clock moves, the list does not', () => {
  test('a shown place that closes at 12:00 is still there at 12:01 with a closed badge; the count is one less; a new category drops it', async () => {
    const rows = [
      place(1, 'Closes At Noon', 'Mon-Fri 8am-12pm'),
      place(2, 'Stays Open', 'Mon-Fri 8am-6pm'),
      place(3, 'Other Kind', 'Mon-Fri 8am-6pm', { type: 'health' })
    ];
    const c = await start(at('Mon 11:00'), rows);
    fireEvent.click(switchButton());
    // By name: the order the list had with no location.
    const order = ['Closes At Noon', 'Other Kind', 'Stays Open'];
    expect(names(c)).toEqual(order);
    expect(countText(c)).toBe('3 open now');
    tickTo(at('Mon 12:01'));
    expect(names(c)).toEqual(order);
    expect(badgeOf(cards(c)[0]).startsWith('Closed')).toBe(true);
    expect(countText(c)).toBe('2 open now');
    // The same minute, asked again: it is gone.
    fireEvent.click(screen.getByRole('button', { name: /^Health$/ }));
    expect(names(c)).toEqual(['Other Kind']);
    fireEvent.click(screen.getByRole('button', { name: /^Health$/ }));
    expect(names(c)).toEqual(['Other Kind', 'Stays Open']);
  });

  test('a place that opens waits behind "1 more" until it is asked for, and nothing else moves', async () => {
    const rows = [
      place(1, 'Early Bird', 'Mon-Fri 6am-6pm'),
      { ...byId(35) },
      place(3, 'Late Bird', 'Mon-Fri 6am-6pm'),
      place(4, 'Saturday Only', 'Sat 9am-1pm'),
      line(5, 'Night Line', '24/7')
    ];
    const c = await start(at('Mon 08:29'), rows);
    fireEvent.click(switchButton());
    const before = names(c);
    expect(before).not.toContain('Swope Health');
    expect(countText(c)).toBe('3 open now');
    expect(c.querySelector('.found-count button')).toBeNull();

    tickTo(at('Mon 08:31'));
    expect(names(c)).toEqual(before);
    const more = c.querySelector('.found-count button');
    expect(more.textContent).toBe('1 more');
    expect(more.getAttribute('aria-label')).toBe('1 more open');
    expect(c.querySelector('.count-status').textContent).toBeDefined();

    fireEvent.click(more);
    expect(names(c)).toContain('Swope Health');
    expect(c.querySelector('.found-count button')).toBeNull();
    expect(countText(c)).toBe('4 open now');
    expect(document.activeElement).toBe(c.querySelector('.found-count'));
  });

  test('the page hidden and shown again ten minutes later leaves the same cards in the same order', async () => {
    const c = await start(at('Mon 10:00'));
    fireEvent.click(switchButton());
    const before = names(c);
    const list = c.querySelector('.resource-list');
    list.scrollTop = 120;
    jest.setSystemTime(at('Mon 10:10'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(names(c)).toEqual(before);
    expect(c.querySelector('.resource-list').scrollTop).toBe(120);
  });
});

describe('where B3a\'s lines and this one meet', () => {
  test('with a ZIP, the wider radius that is offered counts what the switch shows there', async () => {
    // In the evening none of the 18 shelters within 25 mi is known to be open,
    // and 5 are known to be closed.
    const c = await start(at('Mon 20:00'));
    fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
    fireEvent.change(c.querySelector('#zip-input'), { target: { value: '66062' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: /^Shelter$/ }));
    const plain = [...c.querySelectorAll('.list-lead-button')].map((b) => b.textContent);
    expect(plain).toContain('Show 18 within 25 mi');
    fireEvent.click(switchButton());
    const labels = [...c.querySelectorAll('.list-lead-button')].map((b) => b.textContent);
    const offer = labels.find((t) => /^Show \d+ within 25 mi$/.test(t));
    expect(offer).toBe('Show 13 within 25 mi');
    // B3a's line stands above B3c's sentence: two never show together.
    expect(c.textContent).not.toContain('Nothing listed as open right now.');
    const shownThere = 13;
    fireEvent.click(screen.getByRole('button', { name: offer }));
    // The cards that stand on the walk-in side are what the button said.
    const walkIn = cards(c).filter((card) => !card.querySelector('.badge-phone'));
    expect(walkIn.length).toBe(shownThere);
    expect(c.querySelector('.list-lead')).toBeNull();
    // With B3a's line gone and nothing shown, B3c's sentence starts the list, then the call-first group.
    expect(kinds(c).slice(0, 2)).toEqual([
      'p:Nothing listed as open right now.',
      expect.stringMatching(/^head:Check first: may be open, or by appointment \(\d+\)$/)
    ]);
  });

  test('with no origin and nothing matching at all, the empty state stands and no sentence about the clock', async () => {
    const c = await start(at('Mon 10:00'));
    fireEvent.click(switchButton());
    type(c, 'zzzz');
    expect(c.textContent).toContain('No resources match');
    expect(c.textContent).not.toContain('Nothing listed as open right now.');
    expect(c.querySelector('.show-closed')).toBeNull();
  });
});
