/**
 * C2: the map keeps its view. Here the library is a stand-in, so these hold
 * when the page asks the map to move, what view each new map opens on, and
 * that a pan draws nothing again. That the same point is then on screen, and
 * that the list keeps its place, are the browser's (e2e/checks/c2.py).
 */
import React, { Profiler } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { map } from './testMocks';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));

const DOWNTOWN = '39.0997 -94.5786 z12';
const OLATHE = { latitude: 38.8814, longitude: -94.8191 };

const width = (narrow) => {
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches: narrow && !query.includes('reduced-motion'), media: query, addEventListener: () => {}, removeEventListener: () => {}
  }));
};

let fix = null;
let moves = [];
window.HTMLElement.prototype.scrollIntoView = () => {};   // jsdom has none
const realGeolocation = navigator.geolocation;
beforeEach(() => {
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] }
  }));
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => { fix = (coords) => act(() => ok({ coords })); } }
  });
  map.rest(39.0997, -94.5786, 12);
  moves = [];
  ['setView', 'panTo', 'flyTo'].forEach((way) => {
    jest.spyOn(map, way).mockImplementation((target) => { moves.push([way, ...target]); return map; });
  });
});
afterEach(() => { jest.restoreAllMocks(); delete window.matchMedia; });
afterAll(() => {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: realGeolocation });
});

const start = async (wrap = (app) => app) => {
  const view = render(wrap(<App />));
  await screen.findByText('267 found');
  return view.container;
};
const view = async () => (await screen.findByTestId('map')).getAttribute('data-view');
const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
const chip = (name) => press(new RegExp(`^${name}$`));
const useZip = async (container, zip) => {
  press('Enter a ZIP');
  fireEvent.change(container.querySelector('#zip-input'), { target: { value: zip } });
  press('Use this ZIP');
  await waitFor(() => expect(container.querySelector('.location-bar-settled')).not.toBeNull());
};
const useDevice = (coords) => { press('Use my location'); fix({ accuracy: 10, ...coords }); };
// A listed Food place that stands on the map.
const pickFood = (container) => {
  chip('Food');
  const spots = new Map(fixture.map((r) => [r.name, r]));
  const card = [...container.querySelectorAll('.resource-item')]
    .find((c) => spots.get(c.querySelector('h3').textContent).latitude != null);
  fireEvent.click(card);
  const { latitude, longitude, name } = spots.get(card.querySelector('h3').textContent);
  return { latitude, longitude, name };
};

describe('on a computer', () => {
  beforeEach(() => width(false));

  test('a pan renders nothing again', async () => {
    let commits = 0;
    await start((app) => <Profiler id="page" onRender={() => { commits += 1; }}>{app}</Profiler>);
    await view();
    commits = 0;
    act(() => { for (let n = 0; n < 20; n += 1) map.rest(39.1 + n / 1000, -94.5, 12); });
    expect(commits).toBe(0);
  });

  test('the expanded map and the small one open where the last one stood, and neither is moved as it is built', async () => {
    await start();
    expect(await view()).toBe(DOWNTOWN);
    act(() => map.rest(39.05, -94.6, 13));
    press(/Expand map/);
    expect(await view()).toBe('39.05 -94.6 z13');
    act(() => map.rest(39.01, -94.7, 11));
    press(/Back to list/);
    expect(await view()).toBe('39.01 -94.7 z11');
    expect(moves).toEqual([]);
  });

  test('a picked card moves the map once: not again for the map built next', async () => {
    const container = await start();
    const picked = pickFood(container);
    expect(moves).toEqual([['panTo', picked.latitude, picked.longitude]]);
    press(/Expand map/);
    await view();
    expect(moves).toHaveLength(1);
    expect(container.querySelector('.resource-item.selected h3').textContent).toBe(picked.name);
  });

  test('with a ZIP set and a card picked, All and a wider radius move nothing', async () => {
    const container = await start();
    await useZip(container, '64127');
    moves = [];
    const picked = pickFood(container);
    expect(moves).toEqual([['panTo', picked.latitude, picked.longitude]]);
    act(() => map.rest(39.2, -94.4, 12));
    chip('All');
    fireEvent.change(container.querySelector('.radius-select'), { target: { value: '25' } });
    expect(container.querySelector('.resource-item.selected')).not.toBeNull();
    expect(moves).toHaveLength(1);
  });

  test('a location that arrives with a card picked is the last word', async () => {
    const container = await start();
    pickFood(container);
    useDevice(OLATHE);
    const late = screen.queryByRole('button', { name: 'Show nearest first' });
    if (late) fireEvent.click(late);
    expect(moves[moves.length - 1]).toEqual(['setView', OLATHE.latitude, OLATHE.longitude]);
    expect(moves.filter(([way]) => way !== 'setView')).toHaveLength(1);
  });

  test('a picked card that leaves the list is not picked when the list comes back', async () => {
    const container = await start();
    const { name } = pickFood(container);
    expect(container.querySelector('.resource-item.selected h3').textContent).toBe(name);
    chip('Shelter');
    chip('Food');
    expect(container.querySelector('.resource-item.selected')).toBeNull();
    expect([...container.querySelectorAll('.resource-item h3')].map((h) => h.textContent)).toContain(name);
  });
});

describe('on a phone', () => {
  beforeEach(() => width(true));
  const list = async () => {
    press('List');
    await waitFor(() => expect(screen.queryByTestId('map')).toBeNull());
  };

  test('Map opens where it was left, and on the new ZIP once the location has changed', async () => {
    const container = await start();
    press('Map');
    expect(await view()).toBe(DOWNTOWN);
    act(() => map.rest(39.05, -94.6, 14));
    await list();
    press('Map');
    expect(await view()).toBe('39.05 -94.6 z14');
    await list();
    await useZip(container, '64127');
    press('Map');
    const at = (await view()).match(/^(\S+) (\S+) z12$/);
    expect(at).not.toBeNull();
    expect(Math.abs(at[1] - 39.09)).toBeLessThan(0.05);
    expect(`${at[1]} ${at[2]}`).not.toBe('39.05 -94.6');
    expect(moves).toEqual([]);
  });
});
