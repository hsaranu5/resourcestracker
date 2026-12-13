/**
 * B3b: the offline line. It takes the count's place in its slot, says how old
 * the list is in the words it is written in, keeps those words true as time
 * passes, and the map says it needs a connection.
 */
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { listLine, useListLine } from './serverList';
import { relativeTime } from './lib';
import fixture from './__fixtures__/resources.live.json';
import { showAll } from './testList';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));
jest.mock('./zipTable');

const NOW = new Date('2026-12-14T16:00:00.000Z');
const HOUR = 3600000;
const MAP_LINE = 'Map needs a connection. The list still works.';

let resourceRequests;
let failing;

const setBrowser = (online) => {
  Object.defineProperty(window.navigator, 'onLine', { value: online, configurable: true });
  act(() => { window.dispatchEvent(new Event(online ? 'online' : 'offline')); });
};
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
const tick = (ms) => act(async () => { jest.advanceTimersByTime(ms); await Promise.resolve(); });
const slot = (container) => container.querySelector('.found-count');
const lineIn = (container) => (container.querySelector('.found-line') || { textContent: '' }).textContent;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  localStorage.clear();
  failing = false;
  resourceRequests = 0;
  axios.get.mockImplementation((url) => {
    if (/\/resources$/.test(url)) {
      resourceRequests += 1;
      return failing ? Promise.reject(new Error('Network Error')) : Promise.resolve({ data: fixture });
    }
    return Promise.resolve({ data: /events/.test(url) ? { events: [] } : { posts: [] } });
  });
});
afterEach(() => {
  setBrowser(true);
  jest.useRealTimers();
});

describe('the words', () => {
  const rows = [{ id: 1 }];
  const at = new Date(NOW.getTime() - 2 * HOUR).toISOString();
  const list = (more) => ({ rows, from: 'server', at, problem: null, loading: false, update: null, ...more });

  test('loaded this visit and offline: "Offline · list loaded 2 hours ago"', () => {
    expect(listLine(list(), true, NOW.getTime())).toBe('Offline · list loaded 2 hours ago');
  });

  test('from the saved copy and offline, or the request failed: "Offline · saved 2 hours ago"', () => {
    expect(listLine(list({ from: 'saved' }), true, NOW.getTime())).toBe('Offline · saved 2 hours ago');
    expect(listLine(list({ from: 'saved', problem: 'failed' }), false, NOW.getTime())).toBe('Offline · saved 2 hours ago');
    expect(listLine(list({ problem: 'failed' }), false, NOW.getTime())).toBe('Offline · list loaded 2 hours ago');
  });

  test('a slow request keeps A4d\'s words, and offline wins over slow', () => {
    expect(listLine(list({ from: 'saved', problem: 'slow' }), false, NOW.getTime())).toBe('Still loading · saved 2 hours ago');
    expect(listLine(list({ problem: 'slow' }), false, NOW.getTime())).toBe('Still loading · loaded 2 hours ago');
    expect(listLine(list({ problem: 'slow' }), true, NOW.getTime())).toBe('Offline · list loaded 2 hours ago');
  });

  test('no line when all is well, with nothing to show, or while an answer is held back', () => {
    expect(listLine(list(), false, NOW.getTime())).toBe('');
    expect(listLine(list({ rows: null }), true, NOW.getTime())).toBe('');
    expect(listLine(list({ update: true }), false, NOW.getTime())).toBe('');
  });

  test('relativeTime measures to the moment it is given', () => {
    expect(relativeTime(at, NOW.getTime())).toBe('2 hours ago');
    expect(relativeTime(at, NOW.getTime() + HOUR)).toBe('3 hours ago');
    expect(relativeTime(at)).toBe('2 hours ago');
  });
});

describe('Find, loaded and then offline', () => {
  test('the line takes the count\'s place with Retry, and the cards stay', async () => {
    const { container } = render(<App />);
    await settle();
    expect(slot(container).textContent).toBe('267 found');
    expect(lineIn(container)).toBe('');

    setBrowser(false);
    expect(lineIn(container)).toBe('Offline · list loaded just now Retry');
    expect(slot(container).getAttribute('role')).toBe('status');
    expect(within(slot(container)).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(slot(container).textContent).not.toContain('found');
    expect(showAll(container).querySelectorAll('.resource-item').length).toBe(267);
    // Nothing above the list: the line is in the slot.
    expect(container.querySelector('.list-notice')).toBeNull();
  });

  test('back online the count returns', async () => {
    const { container } = render(<App />);
    await settle();
    setBrowser(false);
    expect(lineIn(container)).not.toBe('');
    setBrowser(true);
    expect(lineIn(container)).toBe('');
    expect(slot(container).textContent).toBe('267 found');
  });

  test('an offline page left alone says 3 hours ago with no input, and re-renders only when its words change', async () => {
    let renders = 0;
    const loaded = { rows: [1], from: 'server', at: NOW.toISOString(), problem: null };
    const Probe = () => {
      renders += 1;
      const text = useListLine(loaded, true);
      return <p data-testid="probe">{text}</p>;
    };
    render(<Probe />);
    expect(screen.getByTestId('probe').textContent).toBe('Offline · list loaded just now');
    await tick(HOUR + 30 * 60000);
    expect(screen.getByTestId('probe').textContent).toBe('Offline · list loaded 2 hours ago');
    // "2 hours ago" holds from 90 to 149 minutes: 59 ticks that change nothing.
    const before = renders;
    await tick(50 * 60000);
    expect(screen.getByTestId('probe').textContent).toBe('Offline · list loaded 2 hours ago');
    expect(renders).toBe(before);
    await tick(10 * 60000);
    expect(screen.getByTestId('probe').textContent).toBe('Offline · list loaded 3 hours ago');
    expect(renders).toBe(before + 1);
  });

  test('in the App the same line moves on by itself', async () => {
    const { container } = render(<App />);
    await settle();
    setBrowser(false);
    expect(lineIn(container)).toBe('Offline · list loaded just now Retry');
    await tick(3 * HOUR);
    expect(lineIn(container)).toBe('Offline · list loaded 3 hours ago Retry');
  });

  test('Retry asks again; a failed answer keeps the line, and an answer brings the count back', async () => {
    const { container } = render(<App />);
    await settle();
    setBrowser(false);
    failing = true;
    const asked = resourceRequests;
    fireEvent.click(within(slot(container)).getByRole('button', { name: 'Retry' }));
    await settle();
    expect(resourceRequests).toBe(asked + 1);
    expect(lineIn(container)).toBe('Offline · list loaded just now Retry');

    setBrowser(true);
    failing = false;
    fireEvent.click(within(slot(container)).getByRole('button', { name: 'Retry' }));
    await settle();
    expect(resourceRequests).toBe(asked + 2);
    expect(lineIn(container)).toBe('');
    expect(slot(container).textContent).toBe('267 found');
  });
});

describe('Find, from the saved copy', () => {
  test('a failed load shows "Offline · saved" in the slot, whatever the browser says', async () => {
    localStorage.setItem('saved:resources', JSON.stringify({ savedAt: new Date(NOW.getTime() - 2 * HOUR).toISOString(), items: fixture }));
    failing = true;
    const { container } = render(<App />);
    await settle();
    expect(lineIn(container)).toBe('Offline · saved 2 hours ago Retry');
    expect(showAll(container).querySelectorAll('.resource-item').length).toBe(267);
    expect(container.textContent).not.toMatch(/within 15 mi/);
  });

  test('nothing saved and nothing loaded: the error block, not a line', async () => {
    failing = true;
    const { container } = render(<App />);
    await settle();
    expect(container.querySelector('.found-line')).toBeNull();
    expect(container.querySelector('.list-error')).not.toBeNull();
  });
});

describe('the map and Community', () => {
  test('offline the map has one line over it, in the small map and the expanded one; online it is gone', async () => {
    const { container } = render(<App />);
    await settle();
    expect(container.querySelector('.map-offline')).toBeNull();
    setBrowser(false);
    expect(container.querySelectorAll('.map-offline').length).toBe(1);
    expect(container.querySelector('.minimap .map-offline').textContent).toBe(MAP_LINE);
    fireEvent.click(screen.getByRole('button', { name: /Expand map/ }));
    expect(container.querySelectorAll('.map-offline').length).toBe(1);
    expect(container.querySelector('.map-container .map-offline').textContent).toBe(MAP_LINE);
    setBrowser(true);
    expect(container.querySelector('.map-offline')).toBeNull();
  });

  test('a failed load alone is not a reason to say the map needs a connection', async () => {
    localStorage.setItem('saved:resources', JSON.stringify({ savedAt: NOW.toISOString(), items: fixture }));
    failing = true;
    const { container } = render(<App />);
    await settle();
    expect(lineIn(container)).toMatch(/^Offline · saved/);
    expect(container.querySelector('.map-offline')).toBeNull();
  });

  test('Community, offline, shows the offline notice; online it is gone', async () => {
    const { container } = render(<App />);
    await settle();
    fireEvent.click(screen.getAllByRole('button', { name: 'Community' })[0]);
    await settle();
    expect(container.querySelector('.find-column > .list-notice')).toBeNull();
    setBrowser(false);
    const notice = container.querySelector('.find-column > .list-notice');
    expect(notice.textContent).toBe('Offline · events and posts may be out of date');
    expect(notice.getAttribute('role')).toBe('status');
    setBrowser(true);
    expect(container.querySelector('.find-column > .list-notice')).toBeNull();
  });
});
