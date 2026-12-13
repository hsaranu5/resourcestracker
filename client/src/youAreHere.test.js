/**
 * C2b: a dot where the visitor is, the phone's way back to it, and a map that
 * is drawn again only for what it shows. Where the dot stands on the screen,
 * and that a pin under it can still be tapped, are the browser's
 * (e2e/checks/c2b.py).
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { map } from './testMocks';
import fixture from './__fixtures__/resources.live.json';

// Counts the pins drawn; the libraries are stand-ins as elsewhere.
let mockPins = 0;
jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => {
  const real = require('./testMocks').reactLeaflet;
  return { ...real, Marker: (props) => { mockPins += 1; return real.Marker(props); } };
});
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));

const HERE = { latitude: 39.05, longitude: -94.6 };
let fix = null;
const realGeolocation = navigator.geolocation;

const width = (narrow) => {
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches: narrow && !query.includes('reduced-motion'), media: query, addEventListener: () => {}, removeEventListener: () => {}
  }));
};

beforeEach(() => {
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] }
  }));
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => { fix = (coords) => act(() => ok({ coords })); } }
  });
  map.rest(39.0997, -94.5786, 12);
});
afterEach(() => { jest.restoreAllMocks(); delete window.matchMedia; });
afterAll(() => {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: realGeolocation });
});

const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
const start = async () => {
  const view = render(<App />);
  await screen.findByText('267 found');
  return view.container;
};
const useZip = async (container, zip) => {
  press('Enter a ZIP');
  fireEvent.change(container.querySelector('#zip-input'), { target: { value: zip } });
  press('Use this ZIP');
  await waitFor(() => expect(container.querySelector('.location-bar-settled')).not.toBeNull());
};
const openMap = async () => { press('Map'); await screen.findByTestId('map'); };

test('a dot for a ZIP and for the device, none before an answer or after Skip', async () => {
  width(false);
  const container = await start();
  await screen.findByTestId('map');
  expect(screen.queryByTestId('origin-dot')).toBeNull();
  press(/^Skip/);
  expect(screen.queryByTestId('origin-dot')).toBeNull();
  press('Change');
  await useZip(container, '64127');
  expect(screen.getAllByTestId('origin-dot')).toHaveLength(1);
  // A computer has the dot and no button, wherever the map is.
  act(() => map.rest(40, -95, 12));
  expect(screen.queryByRole('button', { name: /^Back to (me|64127)/ })).toBeNull();
});

test('on a phone the way back shows once the dot is off the screen, and goes there at zoom 12', async () => {
  width(true);
  const container = await start();
  await useZip(container, '64127');
  await openMap();
  const moved = jest.spyOn(map, 'setView');
  const at = (await screen.findByTestId('map')).getAttribute('data-view').split(' ').slice(0, 2).map(Number);
  act(() => map.rest(at[0], at[1], 12));
  expect(screen.queryByRole('button', { name: 'Back to 64127' })).toBeNull();
  act(() => map.rest(at[0] + 1, at[1], 14));
  press('Back to 64127');
  expect(moved).toHaveBeenCalledWith(at, 12, {});
  expect(document.activeElement).toBe(screen.getByTestId('map'));
  act(() => map.rest(at[0], at[1], 12));
  expect(screen.queryByRole('button', { name: 'Back to 64127' })).toBeNull();
});

test('with the device it reads "Back to me", and with no location there is none', async () => {
  width(true);
  await start();
  await openMap();
  act(() => map.rest(41, -95, 12));
  expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull();
  press('List');
  await waitFor(() => expect(screen.queryByTestId('map')).toBeNull());
  press('Use my location');
  fix({ accuracy: 10, ...HERE });
  await openMap();
  act(() => map.rest(41, -95, 12));
  expect(screen.getByRole('button', { name: 'Back to me' })).toBeTruthy();
});

test('a tick draws no pin again', async () => {
  width(false);
  const container = await start();
  await screen.findByTestId('map');
  mockPins = 0;
  fireEvent.click(container.querySelector('.resource-item input[type="checkbox"]'));
  expect(mockPins).toBe(0);
});
