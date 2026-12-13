/**
 * C5c: where the phone-only and the call-first groups stand. With more than 40
 * places they are two buttons after the 40th card; with fewer, open under it.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { groupCards, placedCards } from './testList';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));
jest.mock('./zipTable');

beforeEach(() => localStorage.clear());
afterEach(() => { jest.useRealTimers(); });

const MON_1000 = '2026-12-14T16:00:00.000Z';
const SUN_2200 = '2026-12-14T04:00:00.000Z';
const start = async (now = MON_1000, rows = fixture) => {
  axios.get.mockImplementation((url) => Promise.resolve({ data: /\/resources$/.test(url) ? rows : { events: [], posts: [] } }));
  jest.useFakeTimers();
  jest.setSystemTime(new Date(now));
  const { container } = render(<App />);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
  return container;
};
const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
const folds = (c) => [...c.querySelectorAll('.group-fold')];
const PHONE = /^Call or text — no walk-in location \((\d+)\)$/;
const CALL_FIRST = /^Check first: may be open, or by appointment \((\d+)\)$/;
// The list in one line per stretch: how many cards, then the headings and buttons.
const shape = (c) => {
  const out = [];
  for (const el of c.querySelector('.resource-list').children) {
    if (el.matches('.resource-item')) {
      if (typeof out[out.length - 1] === 'number') out[out.length - 1] += 1; else out.push(1);
    } else out.push(el.textContent);
  }
  return out;
};
const place = (id, hours = 'Mon-Fri 8am-5pm') => ({
  id, name: `Place ${id}`, organization: '', type: 'food', description: '', address: `${id} Main St`, city: 'Kansas City',
  state: 'MO', zip_code: '64106', latitude: 39.1, longitude: -94.57, phone: '(816) 555-0100', website: '',
  hours, services: 'Meals', eligibility: '', verified: 1
});
const line = (id) => ({ ...place(id, '24/7'), address: 'Phone only', latitude: null, longitude: null, zip_code: '' });
const many = (n, from = 1) => Array.from({ length: n }, (_, i) => place(from + i));

test('the phone-only heading is a button after the 40th card and stays there however far the list loads', async () => {
  const c = await start();
  expect(shape(c)).toEqual([40, 'Call or text — no walk-in location (48)', 'Show 40 more places']);
  press('Show 40 more places');
  press('Show 40 more places');
  expect(shape(c)).toEqual([40, 'Call or text — no walk-in location (48)', 'More places', 80, 'Show 40 more places']);
});

test('a press opens the group in place and another closes it; focus stays on the button', async () => {
  const c = await start();
  const [fold] = folds(c);
  expect(fold.getAttribute('aria-expanded')).toBe('false');
  fold.focus();
  fireEvent.click(fold);
  expect(fold.getAttribute('aria-expanded')).toBe('true');
  expect(fold.parentElement.nextElementSibling.id).toBe(fold.getAttribute('aria-controls'));
  expect(groupCards(c, PHONE)).toHaveLength(48);
  expect(placedCards(c)).toHaveLength(40);
  expect(document.activeElement).toBe(fold);
  fireEvent.click(fold);
  expect(groupCards(c, PHONE)).toHaveLength(0);
});

test('another question closes it, and so does coming back', async () => {
  const c = await start();
  fireEvent.click(folds(c)[0]);
  press('Food');
  press('All');
  expect(folds(c)[0].getAttribute('aria-expanded')).toBe('false');
});

test('with "Open now" the phone-only button and then the call-first one follow the 40th card, the closed button is last, and the count never moves', async () => {
  const c = await start();
  press('Open now');
  const [first, phone, later, more, closed, ...rest] = shape(c);
  expect(first).toBe(40);
  expect(phone).toMatch(PHONE);
  expect(later).toMatch(CALL_FIRST);
  expect(more).toMatch(/^Show \d+ more places?$/);
  expect(closed).toMatch(/^Show \d+ closed places?$/);
  expect(rest).toEqual([]);
  const count = c.querySelector('.found-count').textContent;
  for (const [i, pattern] of [PHONE, CALL_FIRST].entries()) {
    fireEvent.click(folds(c)[i]);
    expect(groupCards(c, pattern)).toHaveLength(Number(pattern.exec(folds(c)[i].textContent)[1]));
  }
  expect(c.querySelector('.found-count').textContent).toBe(count);
  expect(c.querySelector('.resource-list').lastElementChild.textContent).toBe(closed);
});

test('Crisis and a search by name show their lines with no button to press', async () => {
  const c = await start();
  press('Crisis');
  expect(folds(c)).toHaveLength(0);
  expect(groupCards(c, PHONE)).toHaveLength(22);
  press('All');
  fireEvent.change(c.querySelector('.search-input'), { target: { value: 'Hope House' } });
  expect(folds(c)).toHaveLength(0);
  expect([...c.querySelectorAll('.resource-item h3')].map((h) => h.textContent)).toContain('Hope House');
});

test('40 places: open; 41: folded', async () => {
  let c = await start(MON_1000, [...many(40), line(900)]);
  expect(shape(c)).toEqual([40, 'Call or text — no walk-in location (1)', 1]);
  document.body.innerHTML = '';
  c = await start(MON_1000, [...many(41), line(900)]);
  expect(shape(c)).toEqual([40, 'Call or text — no walk-in location (1)', 'Show 1 more place']);
  press('Show 1 more place');
  expect(shape(c)).toEqual([40, 'Call or text — no walk-in location (1)', 'More places', 1]);
});

test('with neither group there is no "More places" heading in the middle of the list', async () => {
  const c = await start(MON_1000, many(50));
  press('Show 10 more places');
  expect(shape(c)).toEqual([50]);
});

test('at night the cards the line opens leave the folded group: its number drops by as many', async () => {
  const c = await start(SUN_2200);
  expect(folds(c)[0].textContent).toBe('Call or text — no walk-in location (48)');
  fireEvent.click(c.querySelector('.night-line'));
  expect(folds(c)[0].textContent).toBe('Call or text — no walk-in location (29)');
  fireEvent.click(folds(c)[0]);
  const names = [...c.querySelectorAll('.resource-item h3')].map((h) => h.textContent);
  expect(new Set(names).size).toBe(names.length);
  expect(names).toHaveLength(40 + 19 + 29);
});
