/**
 * D1b: what the browser tab remembers over a reload, and what it must not.
 * A reload here is the app taken down and drawn again over the same
 * sessionStorage.
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { track } from './usage';
import { FIND_KEY, TICKS_KEY, keptFind, keptTicks } from './tabKeep';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));

const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
let rows;
beforeEach(() => {
  rows = fixture;
  track.mockClear();
  axios.get.mockImplementation((url) => Promise.resolve({ data: /\/resources$/.test(url) ? rows : { events: [], posts: [] } }));
});
afterEach(() => { jest.restoreAllMocks(); delete window.navigator.geolocation; });

const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const load = async () => { cleanup(); const { container } = render(<App />); await settle(); return container; };
const asPhone = () => jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(PHONE);
const button = (name) => screen.getByRole('button', { name });
const bar = (c) => c.querySelector('.location-bar').textContent;
const firstCard = (c) => [c.querySelector('.resource-item h3').textContent, c.querySelector('.resource-item .distance').textContent];
const zip = async (c, value) => {
  fireEvent.click(button('Enter a ZIP'));
  fireEvent.change(c.querySelector('#zip-input'), { target: { value } });
  fireEvent.click(button('Use this ZIP'));
  await settle();
};
const tick = (c, n) => [...c.querySelectorAll('.resource-item input[type="checkbox"]')].slice(0, n).forEach((b) => fireEvent.click(b));

test('a ZIP comes back with the same first card and distance, sends nothing, and takes no focus', async () => {
  let c = await load();
  await zip(c, '64127');
  const before = firstCard(c);
  track.mockClear();
  c = await load();
  expect(bar(c)).toContain('Near 64127');
  expect(firstCard(c)).toEqual(before);
  expect(track.mock.calls.filter(([kind]) => kind === 'location')).toEqual([]);
  expect(document.activeElement).toBe(document.body);
});

test('category, radius and the "Open now" switch come back; the search words do not', async () => {
  let c = await load();
  await zip(c, '64127');
  fireEvent.click(button('Food'));
  fireEvent.click(button('Open now'));
  fireEvent.change(c.querySelector('.radius-select'), { target: { value: '5' } });
  fireEvent.change(c.querySelector('.search-input'), { target: { value: 'shelter' } });
  await settle();
  expect(JSON.stringify({ ...sessionStorage })).not.toContain('shelter');
  c = await load();
  expect(button('Food').className).toContain('chip-active');
  expect(button('Open now').getAttribute('aria-pressed')).toBe('true');
  expect(c.querySelector('.radius-select').value).toBe('5');
  expect(c.querySelector('.search-input').value).toBe('');
});

test('"open now" that was typed, not tapped, is not remembered', async () => {
  let c = await load();
  fireEvent.change(c.querySelector('.search-input'), { target: { value: 'food open now' } });
  await settle();
  expect(button('Open now').getAttribute('aria-pressed')).toBe('true');
  expect(sessionStorage.getItem(FIND_KEY)).toBe(null);
  c = await load();
  expect(button('Open now').getAttribute('aria-pressed')).toBe('false');
});

test('"Change" forgets the ZIP; a device\'s position is never stored', async () => {
  let c = await load();
  await zip(c, '64127');
  fireEvent.click(button('Change'));
  expect(sessionStorage.getItem(FIND_KEY)).toBe(null);
  c = await load();
  await zip(c, '64127');
  fireEvent.click(button('Change'));
  window.navigator.geolocation = {
    getCurrentPosition: (ok) => ok({ coords: { latitude: 39.1234567, longitude: -94.5551234, accuracy: 10 } })
  };
  fireEvent.click(button('Back'));   // "Change" goes back to the form it was answered in
  fireEvent.click(button('Use my location'));
  await settle();
  expect(bar(c)).toContain('Near you');
  expect(JSON.stringify({ ...sessionStorage })).not.toMatch(/39\.12|94\.55|device/);
  await load();
  expect(button('Use my location')).toBeTruthy();
});

test('a phone keeps its ticks, less a place that has left the list', async () => {
  asPhone();
  const c = await load();
  tick(c, 2);
  expect(button(/Take 2/)).toBeTruthy();
  const ids = JSON.parse(sessionStorage.getItem(TICKS_KEY));
  expect(ids.length).toBe(2);
  await load();
  expect(button(/Take 2/)).toBeTruthy();
  rows = fixture.filter((r) => r.id !== ids[0]);
  await load();
  expect(button(/Take 1/)).toBeTruthy();
  expect(JSON.parse(sessionStorage.getItem(TICKS_KEY))).toEqual([ids[1]]);
});

test('a computer keeps no tick, and ignores any it finds', async () => {
  const c = await load();
  tick(c, 2);
  expect(sessionStorage.getItem(TICKS_KEY)).toBe(null);
  sessionStorage.setItem(TICKS_KEY, '[1,2]');
  expect(keptTicks()).toEqual([]);
});

test('anything this page did not write is dropped, field by field', () => {
  const start = { category: 'all', radius: 10, openNow: false, zip: null, at: null };
  ['', 'null', '[]', '7', '{oops', '{"category":"weapons","radius":7,"openNow":"yes","origin":{"kind":"device","lat":1,"lng":2}}',
    '{"origin":{"kind":"zip","zip":"6412","lat":39,"lng":-94}}', '{"origin":{"kind":"zip","zip":"64127","lat":null,"lng":-94}}'
  ].forEach((text) => { sessionStorage.setItem(FIND_KEY, text); expect(keptFind()).toEqual(start); });
  asPhone();
  sessionStorage.setItem(TICKS_KEY, '{"a":1}');
  expect(keptTicks()).toEqual([]);
});

test('both boxes ask the browser not to offer earlier entries', async () => {
  const c = await load();
  fireEvent.click(button('Enter a ZIP'));
  expect(c.querySelector('.search-input').getAttribute('autocomplete')).toBe('off');
  expect(c.querySelector('#zip-input').getAttribute('autocomplete')).toBe('off');
});
