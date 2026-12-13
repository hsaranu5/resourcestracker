/**
 * B3g: the line at night. The rules (night.js) are called directly; the page
 * tests read what is drawn, because a right rule and a line that never shows
 * still leaves someone at night with a list of shut doors. Times are Kansas
 * City's (testClock.js): at('Sun 22:00') is 2026-12-20, kc('2027-01-10 22:00')
 * a Sunday in id 234's season, kc('2027-07-11 22:00') one out of it.
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { loadZipTable } from './zipTable';
import kcZips from './components/admin/kcZips.json';
import { track } from './usage';
import { at, kc } from './testClock';
import { learnServices, CATEGORIES } from './lib';
import { kcClock } from './hours';
import { RADII } from './empty';
import { nightLine, nightSentence, whoToCall } from './night';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));
jest.mock('./zipTable');

beforeAll(() => learnServices(fixture));

// ---------------------------------------------------------------- helpers

const byId = (id) => fixture.find((r) => r.id === id);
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
const statusOf = (card) => card.querySelector('.badge-row .badge').textContent;
const chip = (name) => screen.getByRole('button', { name: new RegExp(`^${name}$`) });
const enterZip = async (c, zip) => {
  fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
  fireEvent.change(c.querySelector('#zip-input'), { target: { value: zip } });
  fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
  await flush();
};
const radiusPill = (c, mi) => [...c.querySelectorAll('.radius-pill')].find((b) => b.textContent === `${mi} mi`);
const nightEl = (c) => c.querySelector('.night-line');
const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();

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

describe('the four sentences', () => {
  test('unfiltered, with a category, with a radius, with both', () => {
    expect(nightSentence({ category: 'all', radius: 10, showDistance: false })).toBe('No walk-in place is listed as open now.');
    expect(nightSentence({ category: 'veterans', radius: 10, showDistance: false })).toBe('No Veterans place is listed as open now.');
    expect(nightSentence({ category: 'all', radius: 5, showDistance: true })).toBe('No walk-in place listed open within 5 mi.');
    expect(nightSentence({ category: 'veterans', radius: 5, showDistance: true })).toBe('No Veterans place listed open within 5 mi.');
  });

  test('a radius sentence is at most 43 characters for every category and radius, so it stays on one line', () => {
    for (const category of ['all', ...CATEGORIES.map((c) => c.key)]) {
      for (const radius of RADII) {
        const sentence = nightSentence({ category, radius, showDistance: true });
        expect(sentence.length).toBeLessThanOrEqual(43);
      }
    }
  });
});

describe('who to call now, on the live list', () => {
  const clockAt = (date) => kcClock(date);
  const who = (when, rows = fixture) => whoToCall(rows, clockAt(when), null);
  const ids = (rows) => rows.map((r) => r.id);

  test('Sun 22:00: the hotline and Project 10/20 for a bed, then 17 lines, 988 and 211 first', () => {
    const { bed, answering } = who(at('Sun 22:00'));
    expect(ids(bed)).toEqual([60, 234]);
    expect(answering.length).toBe(17);
    expect(ids(answering).slice(0, 2)).toEqual([59, 71]);
    expect(ids(answering)).toContain(55);
    expect(new Set([...ids(bed), ...ids(answering)]).size).toBe(19);
  });

  test('Sun 03:00 holds the same 19', () => {
    const { bed, answering } = who(at('Sun 03:00'));
    expect(bed.length + answering.length).toBe(19);
  });

  test('out of id 234\'s season (Sun 2027-07-11) the line counts 18 and the shelter is not in it', () => {
    const { bed, answering } = who(kc('2027-07-11 22:00'));
    expect(ids(bed)).toEqual([60]);
    expect(bed.length + answering.length).toBe(18);
    expect(ids(who(kc('2027-01-10 22:00')).bed)).toEqual([60, 234]);
  });

  test('Willa Gill Center (id 237) has an address, so it is never one of the cards', () => {
    const { bed, answering } = who(at('Sun 22:00'));
    expect(ids([...bed, ...answering])).not.toContain(237);
  });

  test('a phone-only place that reads open now answers, a closed one and a call-first one do not', () => {
    const rows = [
      line(1, 'Open Line', 'Mon-Fri 8am-5pm'),
      line(2, 'Shut Line', 'Sat 9am-1pm'),
      line(3, 'Ask Line', 'By appointment')
    ];
    expect(ids(who(at('Mon 10:00'), rows).answering)).toEqual([1]);
  });
});

describe('when the line shows', () => {
  const clock = (when) => kcClock(when);
  const all = { category: 'all', radius: 10, showDistance: false, query: '' };

  test('Sun 22:00 with the whole list: yes, with 19 cards', () => {
    const night = nightLine({ ...all, rows: fixture }, clock(at('Sun 22:00')), null);
    expect(night.count).toBe(19);
    expect(night.sentence).toBe('No walk-in place is listed as open now.');
  });

  test('Mon 10:00 with no filter: no', () => {
    expect(nightLine({ ...all, rows: fixture }, clock(at('Mon 10:00')), null)).toBeNull();
  });

  test('under Crisis and under Shelter: no, at any hour', () => {
    for (const category of ['crisis', 'shelter']) {
      const rows = fixture.filter((r) => r.type === category);
      expect(nightLine({ ...all, category, rows }, clock(at('Sun 22:00')), null)).toBeNull();
    }
  });

  test('typed words: no, the sentence has none for them', () => {
    expect(nightLine({ ...all, query: 'dental', rows: fixture }, clock(at('Sun 22:00')), null)).toBeNull();
  });

  test('a list of phone lines alone: no', () => {
    const rows = [line(1, 'Night Line', '24/7')];
    expect(nightLine({ ...all, rows }, clock(at('Sun 22:00')), null)).toBeNull();
  });

  test('with Food chosen at Sun 22:00 it shows with nobody to call', () => {
    const rows = fixture.filter((r) => r.type === 'food');
    const night = nightLine({ ...all, category: 'food', rows }, clock(at('Sun 22:00')), null);
    expect(night.sentence).toBe('No Food place is listed as open now.');
    expect(night.count).toBe(0);
  });
});

// ---------------------------------------------------------------- the page

describe('the line on the page', () => {
  test('Sun 22:00 and Sun 03:00: the list\'s first element is the line, closed, with (19)', async () => {
    for (const when of [at('Sun 22:00'), at('Sun 03:00')]) {
      const c = await start(when);
      const first = c.querySelector('.resource-list').firstElementChild;
      expect(first).toBe(nightEl(c));
      expect(first.tagName).toBe('BUTTON');
      expect(text(first)).toBe('No walk-in place is listed as open now. See who to call now (19)');
      expect(first.getAttribute('aria-expanded')).toBe('false');
      expect(c.querySelector('#night-cards')).toBeNull();
      // Nothing opens by itself.
      expect(c.textContent).not.toContain('For a bed tonight');
      cleanup();
    }
  });

  test('out of season the line reads (18), and Project 10/20 is neither in what it opens nor above an open card', async () => {
    const c = await start(kc('2027-07-11 22:00'));
    expect(text(nightEl(c))).toContain('See who to call now (18)');
    fireEvent.click(nightEl(c));
    const opened = [...c.querySelectorAll('#night-cards .resource-item')].map(nameOf);
    expect(opened).toContain(byId(60).name);
    expect(opened).not.toContain(byId(234).name);
    // No place is open, so no open card exists above it; it stands in the
    // phone-only block, below every place you can walk into.
    const all = names(c);
    const phoneHead = [...c.querySelectorAll('.list-group-head')].find((h) => /^Call or text/.test(h.textContent));
    expect(phoneHead).toBeTruthy();
    expect(all.indexOf(byId(234).name)).toBeGreaterThan(all.indexOf(byId(237).name));
  });

  test('a tap shows ids 60 and 234 under "For a bed tonight, call first", then 17 cards starting 988 and 211, each once', async () => {
    const c = await start(at('Sun 22:00'));
    const phoneHeadBefore = [...c.querySelectorAll('.list-group-head')].find((h) => /^Call or text/.test(h.textContent));
    const phoneBefore = phoneHeadBefore.textContent;
    const phoneCountBefore = Number(/\((\d+)\)/.exec(phoneBefore)[1]);
    const before = names(c).length;
    fireEvent.click(nightEl(c));
    expect(nightEl(c).getAttribute('aria-expanded')).toBe('true');
    const region = c.querySelector('#night-cards');
    // The cards open right under the line.
    expect(nightEl(c).nextElementSibling).toBe(region);
    expect(nightEl(c).getAttribute('aria-controls')).toBe('night-cards');
    const heads = [...region.querySelectorAll('.list-group-head')].map((h) => h.textContent);
    expect(heads).toEqual(['For a bed tonight, call first', 'Answering now']);
    const kids = [...region.children].map((el) => (el.classList.contains('resource-item') ? nameOf(el) : `head:${el.textContent}`));
    expect(kids.slice(0, 3)).toEqual(['head:For a bed tonight, call first', byId(60).name, byId(234).name]);
    expect(kids[3]).toBe('head:Answering now');
    const answering = kids.slice(4);
    expect(answering.length).toBe(17);
    expect(answering.slice(0, 2)).toEqual([byId(59).name, byId(71).name]);
    expect(answering).toContain(byId(55).name);
    // Each of the 17 reads Open 24/7 or Hotline 24/7.
    for (const card of [...region.querySelectorAll('.resource-item')].slice(2)) {
      expect(statusOf(card)).toMatch(/^(Open 24\/7|Hotline 24\/7)$/);
    }
    // They moved: no card twice, and the phone-only block says 19 fewer.
    const every = names(c);
    expect(every.length).toBe(before);
    expect(new Set(every).size).toBe(every.length);
    const phoneHead = [...c.querySelectorAll('.list-group-head')].find((h) => /^Call or text/.test(h.textContent));
    expect(Number(/\((\d+)\)/.exec(phoneHead.textContent)[1])).toBe(phoneCountBefore - 19);

    // A second tap closes it and the cards go back where they were.
    fireEvent.click(nightEl(c));
    expect(nightEl(c).getAttribute('aria-expanded')).toBe('false');
    expect(c.querySelector('#night-cards')).toBeNull();
    const phoneHeadAfter = [...c.querySelectorAll('.list-group-head')].find((h) => /^Call or text/.test(h.textContent));
    expect(phoneHeadAfter.textContent).toBe(phoneBefore);
  });

  test('the cards it opens are cards: the call link works from there and is counted like any card\'s', async () => {
    const c = await start(at('Sun 22:00'));
    fireEvent.click(nightEl(c));
    const link = c.querySelector('#night-cards .resource-item a[href^="tel:"]');
    expect(link).not.toBeNull();
    fireEvent.click(link);
    expect(track).toHaveBeenCalledWith('call', { label: expect.any(String) });
  });

  test('under Crisis and under Shelter at Sun 22:00 there is no line', async () => {
    const c = await start(at('Sun 22:00'));
    expect(nightEl(c)).not.toBeNull();
    fireEvent.click(chip('Crisis'));
    expect(nightEl(c)).toBeNull();
    fireEvent.click(chip('Shelter'));
    expect(nightEl(c)).toBeNull();
    fireEvent.click(chip('All'));
    expect(nightEl(c)).not.toBeNull();
  });

  test('at Mon 10:00 with no filter there is no line', async () => {
    const c = await start(at('Mon 10:00'));
    expect(nightEl(c)).toBeNull();
  });

  test('at Sun 22:00 with Food chosen the line has no button', async () => {
    const c = await start(at('Sun 22:00'));
    fireEvent.click(chip('Food'));
    const el = nightEl(c);
    expect(el).not.toBeNull();
    expect(el.tagName).toBe('P');
    expect(el.textContent).toBe('No Food place is listed as open now.');
    expect(c.querySelector('.night-line button')).toBeNull();
    expect(c.querySelector('.resource-list').firstElementChild).toBe(el);
  });

  test('at Sun 22:00 after ZIP 64127 the line still comes first, now naming the radius, still with (19)', async () => {
    const c = await start(at('Sun 22:00'));
    await enterZip(c, '64127');
    const first = c.querySelector('.resource-list').firstElementChild;
    expect(first).toBe(nightEl(c));
    expect(text(first)).toBe('No walk-in place listed open within 10 mi. See who to call now (19)');
  });

  test('at Mon 10:00 with ZIP 64127 and Veterans, 5 mi shows its line, and 10 mi removes it', async () => {
    const c = await start(at('Mon 10:00'));
    await enterZip(c, '64127');
    expect(nightEl(c)).toBeNull();
    fireEvent.click(chip('Veterans'));
    fireEvent.click(radiusPill(c, 5));
    expect(nightEl(c)).not.toBeNull();
    expect(text(nightEl(c))).toBe('No Veterans place listed open within 5 mi.');
    fireEvent.click(radiusPill(c, 10));
    expect(nightEl(c)).toBeNull();
  });

  test('at Sun 22:00 with ZIP 64127, Veterans and 25 mi the line is one sentence, with no button', async () => {
    const c = await start(at('Sun 22:00'));
    await enterZip(c, '64127');
    fireEvent.click(chip('Veterans'));
    fireEvent.click(radiusPill(c, 25));
    expect(text(nightEl(c))).toBe('No Veterans place listed open within 25 mi.');
  });

  test('with "Open now" on the line stands aside for B3c\'s sentence, and B3f\'s row never meets it', async () => {
    const c = await start(at('Sun 22:00'));
    expect(c.textContent).not.toContain('The 3 closest are closed.');
    fireEvent.click(screen.getByRole('button', { name: 'Open now' }));
    expect(nightEl(c)).toBeNull();
    expect(c.querySelector('.open-none')).toBeNull();
    // Nothing open and nobody call-first would say it; the live list has call-first places.
    expect(c.textContent).not.toContain('See who to call now');
    fireEvent.click(screen.getByRole('button', { name: 'Open now' }));
    expect(nightEl(c)).not.toBeNull();
  });

  test('with words typed there is no line', async () => {
    const c = await start(at('Sun 22:00'));
    fireEvent.change(c.querySelector('.search-input'), { target: { value: 'food' } });
    expect(nightEl(c)).toBeNull();
  });

  test('B3a\'s sentence stands above it: with no walk-in place left in the radius there is no line', async () => {
    const c = await start(at('Sun 22:00'));
    await enterZip(c, '66062');
    fireEvent.click(chip('Veterans'));
    fireEvent.click(radiusPill(c, 1));
    expect(c.querySelector('.list-lead')).not.toBeNull();
    expect(nightEl(c)).toBeNull();
  });
});

describe('a place opens while the line shows', () => {
  const rows = () => [
    place(1, 'Early Bird', 'Mon-Fri 8:30am-6pm'),
    place(2, 'Late Bird', 'Mon-Fri 8:30am-6pm'),
    line(3, 'Night Line', '24/7')
  ];

  test('at 08:29 the line shows; at 08:31 it reads "Places have opened. Update the list" with every card where it was; a tap works it out again', async () => {
    const c = await start(at('Mon 08:29'), rows());
    expect(text(nightEl(c))).toBe('No walk-in place is listed as open now. See who to call now (1)');
    const before = names(c);
    tickTo(at('Mon 08:31'));
    expect(nightEl(c)).not.toBeNull();
    expect(text(nightEl(c))).toBe('Places have opened. Update the list');
    expect(names(c)).toEqual(before);
    expect(statusOf(cards(c)[0]).startsWith('Open')).toBe(true);

    fireEvent.click(nightEl(c));
    expect(nightEl(c)).toBeNull();
    expect(names(c).slice(0, 2)).toEqual(['Early Bird', 'Late Bird']);
    expect(document.activeElement).toBe(c.querySelector('.resource-list'));
  });

  test('a minute that opens nothing leaves the line as it was', async () => {
    const c = await start(at('Mon 08:25'), rows());
    tickTo(at('Mon 08:26'));
    expect(text(nightEl(c))).toBe('No walk-in place is listed as open now. See who to call now (1)');
  });

  test('the cards it opened stay while it says so', async () => {
    const c = await start(at('Mon 08:29'), rows());
    fireEvent.click(nightEl(c));
    const before = names(c);
    tickTo(at('Mon 08:31'));
    expect(text(nightEl(c))).toBe('Places have opened. Update the list');
    expect(names(c)).toEqual(before);
  });
});
