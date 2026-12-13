/**
 * C4c: the bar that stands in the bottom nav's place once the head has scrolled
 * away: when it shows, what it holds, where each button puts the focus and the
 * list. Its size and the cards above it are the browser checks'
 * (e2e/checks/c4c.py).
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { at } from './testClock';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));

const HEAD = 300;
let watchers;
const realRect = Element.prototype.getBoundingClientRect;

beforeEach(() => {
  window.history.replaceState(null, '');
  watchers = new Set();
  window.IntersectionObserver = class {
    constructor(tell) { this.tell = tell; }
    observe(el) { this.el = el; watchers.add(this); }
    disconnect() { watchers.delete(this); }
  };
  // The column stands at 100; its 300 px head moves up with the scroll.
  Element.prototype.getBoundingClientRect = function rect() {
    const top = this.classList.contains('find-head') ? 100 - this.parentElement.scrollTop : 100;
    return { top, bottom: top + HEAD, left: 0, right: 0, width: 0, height: HEAD };
  };
});
afterEach(() => {
  cleanup();
  jest.useRealTimers();
  Element.prototype.getBoundingClientRect = realRect;
  delete window.IntersectionObserver;
  delete window.matchMedia;
});

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
const settle = () => act(async () => { jest.advanceTimersByTime(100); await Promise.resolve(); });
const column = () => document.querySelector('.find-column');
const bar = () => document.querySelector('.list-bar');
const nav = () => document.querySelector('.bottom-nav');
const words = () => [...bar().querySelectorAll('button')].map((b) => b.textContent.trim());
const inBar = (name) => [...bar().querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(name));
const scrollTo = (top) => act(() => {
  column().scrollTop = top;
  fireEvent.scroll(column());
  watchers.forEach((w) => { if (w.el.classList.contains('find-head')) w.tell([]); });
});
const tab = (name) => [...nav().querySelectorAll('button')].find((b) => b.textContent === name);
const tick = (n) => { for (let i = 0; i < n; i += 1) fireEvent.click(document.querySelectorAll('.resource-item input[type=checkbox]')[i]); };

const start = async (narrow = true) => {
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches: narrow && !query.includes('reduced-motion'), media: query, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn()
  }));
  axios.get.mockImplementation((url) => Promise.resolve({ data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] } }));
  jest.useFakeTimers();
  jest.setSystemTime(at('Mon 10:00'));
  render(<App />);
  await flush();
};

test('the bar stands in for the nav only once the whole head is away, and holds "Take N" only with a tick', async () => {
  await start();
  expect(bar()).toBeNull();
  scrollTo(HEAD - 1);
  expect(bar()).toBeNull();
  scrollTo(HEAD);
  expect(words()).toEqual(['Search & filters', 'Map']);
  expect(nav().className).toContain('bottom-nav-away');
  tick(2);
  expect(words()).toEqual(['Search & filters', 'Map', 'Take 2']);
  expect(inBar('Take').getAttribute('aria-label')).toBe('Take 2 with me');
  scrollTo(0);
  expect(bar()).toBeNull();
  expect(nav().className).toBe('bottom-nav');
});

test('no bar on a wide screen, on Community, on the Map side, or in a browser that can\'t watch the head', async () => {
  await start(false);
  scrollTo(3000);
  expect(bar()).toBeNull();
  cleanup();
  jest.useRealTimers();
  await start();
  scrollTo(3000);
  // 769 to 900 px: the header's tabs, not the nav.
  const header = (name) => [...document.querySelectorAll('.header button')].find((b) => b.textContent === name);
  fireEvent.click(header('Community'));
  await flush();
  expect(bar()).toBeNull();
  fireEvent.click(header('Find'));
  expect(bar()).not.toBeNull();
  fireEvent.click(inBar('Map'));
  await screen.findByTestId('map');
  expect(bar()).toBeNull();
  cleanup();
  jest.useRealTimers();
  window.history.replaceState(null, '');
  delete window.IntersectionObserver;
  await start();
  scrollTo(3000);
  expect(bar()).toBeNull();
});

test('"Search & filters" goes to the top with the focus on the search row; Community and back finds the list where it was', async () => {
  await start();
  scrollTo(3000);
  fireEvent.click(inBar('Search'));
  expect(column().scrollTop).toBe(0);
  expect(bar()).toBeNull();
  expect(document.activeElement).toBe(document.querySelector('.search-row'));
  fireEvent.scroll(column());
  fireEvent.click(tab('Community'));
  await flush();
  fireEvent.click(tab('Find'));
  expect(column().scrollTop).toBe(3000);
  expect(bar()).not.toBeNull();
});

test('a filter, or scrolling the list again, forgets that place', async () => {
  await start();
  scrollTo(3000);
  fireEvent.click(inBar('Search'));
  fireEvent.click(screen.getByRole('button', { name: 'Food' }));
  fireEvent.click(tab('Community'));
  await flush();
  fireEvent.click(tab('Find'));
  expect(column().scrollTop).toBe(0);
  scrollTo(3000);
  fireEvent.click(inBar('Search'));
  scrollTo(40);
  fireEvent.click(tab('Community'));
  await flush();
  fireEvent.click(tab('Find'));
  expect(column().scrollTop).toBe(40);
});

test('"Map" opens the Map side with the focus on its half; List comes back to the same place with the bar', async () => {
  await start();
  scrollTo(3000);
  fireEvent.click(inBar('Map'));
  await screen.findByTestId('map');
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Map', exact: true }));
  column().scrollTop = 0;
  fireEvent.click(screen.getByRole('button', { name: 'List', exact: true }));
  await settle();
  expect(column().scrollTop).toBe(3000);
  expect(bar()).not.toBeNull();
});

test('closing the takeaway gives the focus back to the bar\'s button, or to the head\'s when there is no bar', async () => {
  await start();
  tick(1);
  scrollTo(3000);
  fireEvent.click(inBar('Take'));
  expect(document.querySelector('.takeaway')).not.toBeNull();
  // Printing hides the list: no browser's word about it counts meanwhile.
  expect([...watchers].some((w) => w.el.classList.contains('find-head'))).toBe(false);
  fireEvent.keyDown(document, { key: 'Escape' });
  await settle();
  expect(document.querySelector('.takeaway')).toBeNull();
  expect(document.activeElement).toBe(inBar('Take'));
  // Scrolled up from there, the focus goes on to the head's button.
  scrollTo(0);
  expect(document.activeElement).toBe(document.querySelector('.view-row .takeaway-button'));
  fireEvent.click(document.activeElement);
  fireEvent.keyDown(document, { key: 'Escape' });
  await settle();
  expect(document.activeElement).toBe(document.querySelector('.view-row .takeaway-button'));
});

test('the nav stays while a keyboard is in it, and gives way when the keyboard leaves', async () => {
  await start();
  const real = Element.prototype.querySelector;
  const spy = jest.spyOn(Element.prototype, 'querySelector').mockImplementation(function find(selector) {
    if (selector !== ':focus-visible') return real.call(this, selector);
    return this.contains(document.activeElement) && document.activeElement !== document.body ? document.activeElement : null;
  });
  act(() => tab('Find').focus());
  scrollTo(3000);
  expect(bar()).toBeNull();
  act(() => tab('Community').focus());
  await settle();
  expect(bar()).toBeNull();
  act(() => document.querySelector('.resource-item button').focus());
  await settle();
  expect(bar()).not.toBeNull();
  spy.mockRestore();
});
