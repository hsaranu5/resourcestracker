/**
 * E1: for a visitor who wants less motion, every move the page makes is there
 * at once. jsdom draws nothing, so these read what Leaflet and the list are
 * asked for; the real map is the browser checks' (e2e/checks/e1.py).
 */
import React from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { calm } from './motion';
import { map } from './testMocks';
import { learnServices } from './lib';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));

beforeAll(() => learnServices(fixture));
afterEach(() => { cleanup(); jest.restoreAllMocks(); delete window.matchMedia; delete Element.prototype.scrollIntoView; });

const asks = (words) => {
  window.matchMedia = (query) => ({
    matches: words.some((w) => query.includes(w)), media: query, addEventListener() {}, removeEventListener() {}
  });
};

test('calm() is the device\'s own setting, and false where it can\'t be asked', () => {
  expect(calm()).toBe(false);
  asks([]);
  expect(calm()).toBe(false);
  asks(['prefers-reduced-motion: reduce']);
  expect(calm()).toBe(true);
});

test.each([[true, 'auto'], [false, 'smooth']])('a pin tap on the minimap, less motion %s: the map pans and the card scrolls to match', async (less, behavior) => {
  asks(less ? ['prefers-reduced-motion'] : []);
  axios.get.mockImplementation((url) => Promise.resolve({ data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] } }));
  const scrolls = [];
  Element.prototype.scrollIntoView = function scrollIntoView(options) { scrolls.push(options.behavior); };
  const panTo = jest.spyOn(map, 'panTo');
  const { container } = render(<App />);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
  const names = [...container.querySelectorAll('.resource-item h3')].map((h) => h.textContent);
  const pin = [...container.querySelectorAll('[data-testid="marker"]')].find((m) => names.includes(m.title));
  fireEvent.click(pin);
  expect(panTo).toHaveBeenCalledTimes(1);
  expect(panTo.mock.calls[0][1].animate).toBe(less ? false : undefined);
  expect(pin.className || document.querySelector('.marker-picked').className).toContain('marker-picked');
  expect(scrolls).toEqual([behavior]);
});
