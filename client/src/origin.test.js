/**
 * A3b: distances only from a real origin (the device or a ZIP), the walk only
 * from the device's own precise position, and a sheet that follows the list.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import fixture from './__fixtures__/resources.live.json';
import { map } from './testMocks';
import { showAll } from './testList';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));

const MILES = /\d+(\.\d+)?\s?mi\b|Less than 0\.1 mi/;
const OLATHE = { latitude: 38.8814, longitude: -94.8191 };   // C2's device location
const NEAR = 'First Christian Church of Olathe Food Pantry';  // 0.08 miles from it
const FAR = 'Redemption Church Food Pantry';                  // 1.23 miles from it

const anEvent = {
  id: 'e1', title: 'Mapped meal', organization: 'Test Org', category: 'food', description: '', status: 'scheduled',
  startsAt: new Date(Date.now() + 3600000).toISOString(), endsAt: null,
  latitude: 38.8820, longitude: -94.8191, address: '1 Main St', city: 'Olathe', state: 'KS'
};

let fix = null;
const realGeolocation = navigator.geolocation;
beforeEach(() => {
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? fixture : { events: [anEvent], posts: [] }
  }));
  fix = null;
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => { fix = (coords) => act(() => ok({ coords })); } }
  });
});
afterAll(() => {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: realGeolocation });
});

const start = async () => {
  const view = render(<App />);
  await screen.findByText('267 found');
  return view.container;
};
const cardOf = (container, name) =>
  [...showAll(container).querySelectorAll('.resource-item')].find((c) => c.querySelector('h3').textContent === name);
const openSheet = (container, name) => {
  fireEvent.click([...cardOf(container, name).querySelectorAll('button')].find((b) => b.textContent.includes('Details')));
  return container.querySelector('.sheet');
};
// Done goes back through history (D1a), so the sheet is gone a moment later.
const closeSheet = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  await waitFor(() => expect(document.querySelector('.sheet')).toBeNull());
};
const useZip = (container, zip) => {
  fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
  fireEvent.change(container.querySelector('#zip-input'), { target: { value: zip } });
  fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
};
const useDevice = (coords) => {
  fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
  fix(coords);
};
// Closest, where each address has its own pin and popup.
const expandMap = () => {
  fireEvent.click(screen.getByRole('button', { name: /Expand map/ }));
  act(() => map.closer());
};
const mapLinks = (node) => [...node.querySelectorAll('a[href*="google.com/maps"]')].map((a) => a.getAttribute('href'));
const events = async (container) => {
  fireEvent.click(screen.getAllByRole('button', { name: 'Community' })[0]);
  await screen.findByText('Mapped meal');
  return container.querySelector('.event-card');
};

const noMilesAnywhere = async (container) => {
  expect(openSheet(container, 'Swope Health').textContent).not.toMatch(MILES);
  await closeSheet();
  expandMap();
  const popups = [...container.querySelectorAll('.popup-body')];
  expect(popups.length).toBeGreaterThan(100);
  for (const p of popups) expect(p.textContent).not.toMatch(MILES);
  expect(container.querySelector('[data-testid="radius-circle"]')).toBeNull();
  expect(showAll(container).querySelector('.resource-list').textContent).not.toMatch(/\d mi\b/);
  const event = await events(container);
  expect(event.textContent).not.toMatch(MILES);
  expect(mapLinks(event)).toEqual(['https://www.google.com/maps/dir/?api=1&destination=38.882,-94.8191&travelmode=transit']);
};

test('on a cold load, before any answer, nothing shows miles and the map has no radius circle', async () => {
  await noMilesAnywhere(await start());
});

test('after Skip, the same', async () => {
  const container = await start();
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  await noMilesAnywhere(container);
});

test('after ZIP 64127, distances and the circle appear, and every Directions link is by bus', async () => {
  const container = await start();
  useZip(container, '64127');
  expect(openSheet(container, 'Swope Health').querySelector('.sheet-distance').textContent).toMatch(MILES);
  await closeSheet();
  expandMap();
  expect(container.querySelector('[data-testid="radius-circle"]')).not.toBeNull();
  expect(container.querySelector('.popup-distance').textContent).toMatch(MILES);
  const links = mapLinks(showAll(container));
  expect(links.length).toBeGreaterThan(50);
  // A ZIP is no place to walk from: the nearest card is 0.x miles off and still by bus.
  expect(container.querySelector('.resource-item .distance').textContent).toMatch(/^(< )?0\.\d mi$/);
  for (const href of links) expect(href).toContain('travelmode=transit');
  const event = await events(container);
  expect(event.querySelector('.distance').textContent).toMatch(MILES);
});

test('a sheet opened before the GPS fix follows the list once it arrives', async () => {
  const container = await start();
  fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
  const sheet = openSheet(container, 'Swope Health West');
  expect(sheet.textContent).not.toMatch(MILES);
  fix({ ...OLATHE, accuracy: 20 });
  const onSheet = container.querySelector('.sheet .sheet-distance').textContent;
  await closeSheet();
  fireEvent.change(screen.getByRole('combobox', { name: 'How far to look' }), { target: { value: '25' } });
  const onCard = cardOf(container, 'Swope Health West').querySelector('.distance').textContent;
  expect(onCard).toBe('18.2 mi');            // from Olathe; from downtown it would be 3.3
  expect(onSheet.trim()).toBe(`${onCard} away`);
});

test('from the device, a place under a mile gets the walk on its card, sheet and popup, a farther one the bus', async () => {
  const container = await start();
  useDevice({ ...OLATHE, accuracy: 20 });
  expandMap();
  const popupOf = (name) => [...container.querySelectorAll('.popup-body')].find((p) => p.querySelector('h3').textContent === name);
  for (const [name, mode] of [[NEAR, 'walking'], [FAR, 'transit']]) {
    const want = [expect.stringContaining(`travelmode=${mode}`)];
    expect([name, mapLinks(cardOf(container, name))]).toEqual([name, want]);
    expect(mapLinks(popupOf(name))).toEqual(want);
    expect(mapLinks(openSheet(container, name))).toEqual(want);
    await closeSheet();
  }
  const walking = mapLinks(container.querySelector('.resource-list')).filter((h) => h.includes('travelmode=walking'));
  expect(walking.length).toBe(4);            // the four places within a mile of that spot
  // The event is 0.04 miles away: the walk too.
  const event = await events(container);
  expect(mapLinks(event)).toEqual([expect.stringContaining('travelmode=walking')]);
});

test('a device position good only to 5,000 m sorts the list but offers no walk', async () => {
  const container = await start();
  useDevice({ ...OLATHE, accuracy: 5000 });
  expect(cardOf(container, NEAR).querySelector('.distance').textContent).toBe('< 0.1 mi');
  const links = mapLinks(showAll(container));
  expect(links.length).toBeGreaterThan(5);
  for (const href of links) expect(href).toContain('travelmode=transit');
  expect(mapLinks(openSheet(container, NEAR))).toEqual([expect.stringContaining('travelmode=transit')]);
  await closeSheet();
  const event = await events(container);
  expect(mapLinks(event)).toEqual([expect.stringContaining('travelmode=transit')]);
});

test('a position with no accuracy at all counts as rough', async () => {
  const container = await start();
  useDevice({ ...OLATHE });
  for (const href of mapLinks(showAll(container))) expect(href).toContain('travelmode=transit');
});

test('after Skip every link is by bus', async () => {
  const container = await start();
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
  const links = mapLinks(showAll(container));
  expect(links.length).toBeGreaterThan(200);
  for (const href of links) expect(href).toContain('travelmode=transit');
});
