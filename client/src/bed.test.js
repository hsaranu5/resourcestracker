/**
 * B3h: one call for a bed. The rules (bed.js) are called directly; the page
 * tests read what is drawn and what a tap sends, because a right rule and a
 * row that never shows still leaves someone at a bed-less list of 13 calls.
 * Times are Kansas City's (testClock.js).
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { loadZipTable } from './zipTable';
import kcZips from './components/admin/kcZips.json';
import { track } from './usage';
import { at, kc } from './testClock';
import { learnServices } from './lib';
import { bedLinks } from './bed';
import fixture from './__fixtures__/resources.live.json';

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
const start = async (when, rows = fixture) => {
  serve(rows);
  jest.useFakeTimers();
  jest.setSystemTime(when);
  const view = render(<App />);
  await flush();
  return view.container;
};
const chip = (name) => screen.getByRole('button', { name: new RegExp(`^${name}$`) });
const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();
const without = (...ids) => fixture.filter((r) => !ids.includes(r.id));
const rowOf = (c) => c.querySelector('.bed-row');
// What stands in the column under the head, top to bottom.
const column = (c) => [...c.querySelector('.find-column').children].filter((el) => !el.classList.contains('find-head'));
const useZip = async (c, zip) => {
  fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
  fireEvent.change(c.querySelector('#zip-input'), { target: { value: zip } });
  fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
  await flush();
};

beforeEach(() => {
  serve();
  track.mockClear();
  loadZipTable.mockImplementation(() => Promise.resolve(kcZips));
});
afterEach(() => { cleanup(); jest.useRealTimers(); });

// ---------------------------------------------------------------- the rules

describe('the links', () => {
  test('on the live list: the hotline then 211, with the records\' own numbers, ids and words', () => {
    const links = bedLinks(fixture);
    expect(links.map((l) => [l.key, l.id, l.prefix, l.label, l.number, l.href])).toEqual([
      ['hotline', 60, 'For a bed: ', 'Homeless hotline', '(816) 474-4599', 'tel:8164744599'],
      ['any', 71, '', 'No answer? 24/7', '211', 'tel:211']
    ]);
  });

  test('without the hotline 211 stands alone, and it does not ask "No answer?"', () => {
    const links = bedLinks(without(60));
    expect(links.map((l) => [l.key, l.id, l.label, l.href])).toEqual([['any', 71, 'Any help · 24/7', 'tel:211']]);
  });

  test('without 211 the hotline stands alone', () => {
    const links = bedLinks(without(71));
    expect(links.map((l) => [l.key, l.id, l.label])).toEqual([['hotline', 60, 'Homeless hotline']]);
  });

  test('with neither, or no list, there are no links', () => {
    expect(bedLinks(without(60, 71))).toEqual([]);
    expect(bedLinks([])).toEqual([]);
    expect(bedLinks(null)).toEqual([]);
  });

  test('"24/7" is said only when the record says it', () => {
    const rows = fixture.map((r) => (r.id === 71 ? { ...r, hours: 'Call for hours' } : r));
    expect(bedLinks(rows)[1].label).toBe('No answer?');
    const other = fixture.map((r) => (r.id === 71 ? { ...r, hours: '24/7 hotline' } : r));
    expect(bedLinks(other)[1].label).toBe('No answer? 24/7');
  });

  test('a record whose number is gone gives no link', () => {
    const rows = fixture.map((r) => (r.id === 60 ? { ...r, phone: '' } : r));
    expect(bedLinks(rows).map((l) => l.id)).toEqual([71]);
  });
});

// ---------------------------------------------------------------- the page

describe('under the Shelter chip', () => {
  test('at Mon 10:00 and Sun 22:00 the first thing in the list is the row: two tel links, no night line', async () => {
    for (const when of [at('Mon 10:00'), at('Sun 22:00')]) {
      const c = await start(when);
      expect(rowOf(c)).toBeNull();
      fireEvent.click(chip('Shelter'));
      const row = rowOf(c);
      expect(row).not.toBeNull();
      expect(column(c)[0]).toBe(row);
      const links = [...row.querySelectorAll('a')];
      expect(links.map((a) => a.getAttribute('href'))).toEqual(['tel:8164744599', 'tel:211']);
      expect(links.map((a) => text(a))).toEqual(['For a bed: Homeless hotline (816) 474-4599', 'No answer? 24/7 211']);
      expect(c.querySelector('.night-line')).toBeNull();
      cleanup();
      sessionStorage.clear(); // the tab remembers the chip (D1b)
      jest.useRealTimers();
    }
  });

  test('with All, Food or Crisis chosen there is no row, and it leaves with the chip', async () => {
    const c = await start(at('Mon 10:00'));
    for (const name of ['Food', 'Crisis', 'All']) {
      fireEvent.click(chip(name));
      expect(rowOf(c)).toBeNull();
    }
    fireEvent.click(chip('Shelter'));
    expect(rowOf(c)).not.toBeNull();
    fireEvent.click(chip('Shelter'));
    expect(rowOf(c)).toBeNull();
  });

  test('a tap on each link sends call with the record\'s own id', async () => {
    const c = await start(at('Mon 10:00'));
    fireEvent.click(chip('Shelter'));
    const [hotline, any] = [...rowOf(c).querySelectorAll('a')];
    fireEvent.click(hotline);
    expect(track).toHaveBeenLastCalledWith('call', { label: '60' });
    fireEvent.click(any);
    expect(track).toHaveBeenLastCalledWith('call', { label: '71' });
  });

  test('the link is named by what it shows, "For a bed: " included, so voice control and a screen reader agree', async () => {
    const c = await start(at('Mon 10:00'));
    fireEvent.click(chip('Shelter'));
    expect(screen.getByRole('link', { name: 'For a bed: Homeless hotline (816) 474-4599' })).not.toBeNull();
    expect(screen.getByRole('link', { name: 'No answer? 24/7 211' })).not.toBeNull();
    expect(rowOf(c).getAttribute('role')).toBe('group');
  });

  test('with id 60 gone only the 211 link shows, with both gone there is no row', async () => {
    let c = await start(at('Mon 10:00'), without(60));
    fireEvent.click(chip('Shelter'));
    expect([...rowOf(c).querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['tel:211']);
    expect(text(rowOf(c))).toBe('Any help · 24/7 211');
    cleanup();
    jest.useRealTimers();
    c = await start(at('Mon 10:00'), without(60, 71));
    fireEvent.click(chip('Shelter'));
    expect(rowOf(c)).toBeNull();
  });

  test('ZIP 66062 at 10 mi: the row, then "No shelter listed within 10 mi." with its button, then the phone-only entries', async () => {
    const c = await start(at('Mon 10:00'));
    await useZip(c, '66062');
    fireEvent.click(chip('Shelter'));
    const [first, second] = column(c);
    expect(first).toBe(rowOf(c));
    expect(second.classList.contains('list-lead')).toBe(true);
    expect(text(second)).toContain('No shelter listed within 10 mi.');
    expect(text(second)).toContain('Show 18 within 25 mi');
    const rest = column(c).slice(2);
    expect(rest[rest.length - 1].classList.contains('resource-list')).toBe(true);
    const head = c.querySelector('.list-group-head');
    expect(head.textContent).toContain('Call or text');
    expect(second.compareDocumentPosition(head) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('Shelter with "Open now" at Sun 2027-01-10 22:00: the row, "Nothing listed as open right now.", then the call-first group', async () => {
    const c = await start(kc('2027-01-10 22:00'));
    fireEvent.click(chip('Shelter'));
    fireEvent.click(screen.getByRole('button', { name: 'Open now' }));
    expect(column(c)[0]).toBe(rowOf(c));
    const list = c.querySelector('.resource-list');
    const kids = [...list.children];
    expect(text(kids[0])).toBe('Nothing listed as open right now.');
    expect(text(kids[1])).toMatch(/^Check first: may be open, or by appointment \(\d+\)$/);
    expect(rowOf(c).compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('a list that is still loading has no row', async () => {
    axios.get.mockImplementation(() => new Promise(() => {}));
    jest.useFakeTimers();
    jest.setSystemTime(at('Mon 10:00'));
    const { container } = render(<App />);
    await flush();
    fireEvent.click(chip('Shelter'));
    expect(rowOf(container)).toBeNull();
  });
});
