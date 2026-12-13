/**
 * The QR follow-up: the list goes from a shared computer to the visitor's own
 * phone. The code drawn here is read back with a decoder that shares nothing
 * with the library that drew it.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import jsQR from 'jsqr';
import App from './App';
import TakeawayView from './components/TakeawayView';
import { CARRY_MAX, carriedIds, carryLink, dropCarried } from './carry';
import { learnServices } from './lib';
import { track } from './usage';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));

const realAgent = navigator.userAgent;
const agent = (value) => Object.defineProperty(window.navigator, 'userAgent', { value, configurable: true });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';

beforeAll(() => learnServices(fixture));
beforeEach(() => {
  track.mockClear();
  axios.get.mockImplementation((url) => Promise.resolve({ data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] } }));
});
afterEach(() => { agent(realAgent); window.sessionStorage.clear(); window.history.replaceState(null, '', '/'); });

const takeaway = (resources) => render(
  <TakeawayView resources={resources} crisisLines={[]} origin={{ kind: 'skipped' }} onBack={() => {}} ticked />
);
// The drawn squares as a photo: 4 px each, black on white.
const readBack = (svg) => {
  const size = Number(svg.getAttribute('viewBox').split(' ')[2]);
  const px = 4;
  const side = size * px;
  const image = new Uint8ClampedArray(side * side * 4).fill(255);
  for (const [, x, y] of svg.querySelector('path').getAttribute('d').matchAll(/M(\d+) (\d+)h/g)) {
    for (let dy = 0; dy < px; dy += 1) for (let dx = 0; dx < px; dx += 1) image.fill(0, ((y * px + dy) * side + x * px + dx) * 4, ((y * px + dy) * side + x * px + dx) * 4 + 3);
  }
  return jsQR(image, side, side)?.data;
};

test('only an exact list link is read, each id once and no more than the most', () => {
  expect(carriedIds(new URL(carryLink([12, 45], 'https://checkpointkc.com')).hash)).toEqual([12, 45]);
  expect(carriedIds('#list=7,7,8')).toEqual([7, 8]);
  for (const bad of ['', undefined, '#', '#list=', '#list=1,', '#list=1;2', '#list=1,<b>', '#other=1', '#list=-1']) expect(carriedIds(bad)).toEqual([]);
  expect(carriedIds(`#list=${Array.from({ length: 99 }, (_, i) => i + 1).join(',')}`)).toHaveLength(CARRY_MAX);
});

test('the link leaves the address bar, and another address is left alone', () => {
  window.history.replaceState({ a: 1 }, '', '/?src=flyer#list=1,2');
  dropCarried();
  expect(window.location.href).toBe('http://localhost/?src=flyer');
  expect(window.history.state).toEqual({ a: 1 });
  window.history.replaceState(null, '', '/#else');
  dropCarried();
  expect(window.location.hash).toBe('#else');
});

test.each([1, 12, CARRY_MAX])('the code for %i places reads back as exactly their link; a second press puts it away', async (n) => {
  const places = fixture.slice(-n);
  takeaway(places);
  fireEvent.click(screen.getByRole('button', { name: 'Put it on my phone' }));
  const code = await screen.findByRole('img', { name: /^QR code/ });
  expect(readBack(code)).toBe(`http://localhost/#list=${places.map((r) => r.id).join(',')}`);
  expect(window.location.hash).toBe('');
  fireEvent.click(screen.getByRole('button', { name: 'Hide the code' }));
  expect(screen.queryByRole('img', { name: /^QR code/ })).toBeNull();
});

test('no button on a phone, for an empty list, or for more places than a code holds well', () => {
  const button = () => screen.queryByRole('button', { name: 'Put it on my phone' });
  for (const places of [[], fixture.slice(0, CARRY_MAX + 1)]) {
    const { unmount } = takeaway(places);
    expect(button()).toBeNull();
    unmount();
  }
  agent(IPHONE);
  takeaway(fixture.slice(0, 2));
  expect(button()).toBeNull();
});

test('a phone that opens the link shows those places, ticked, and its address no longer says which', async () => {
  agent(IPHONE);
  const places = [fixture[3], fixture[200]];
  window.history.replaceState(null, '', `/#list=${places.map((r) => r.id).join(',')},999999`);
  const { container } = render(<App />);
  await waitFor(() => expect(container.querySelectorAll('.takeaway-list li')).toHaveLength(2));
  expect([...container.querySelectorAll('.takeaway-list h2')].map((h) => h.textContent).sort()).toEqual(places.map((r) => r.name).sort());
  expect(window.location.href).toBe('http://localhost/');
  expect(track.mock.calls.filter(([kind]) => kind === 'carry')).toEqual([['carry', { n: 2 }]]);
  expect(screen.getByText(/stays while this tab is open/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Back to the list/ }));
  await waitFor(() => expect(container.querySelector('.takeaway')).toBeNull());
  expect(container.querySelector('.takeaway-button').textContent).toMatch(/Take 2/);
});

test('a link whose places are all gone opens the page as usual', async () => {
  window.history.replaceState(null, '', '/#list=999998,999999');
  const { container } = render(<App />);
  await screen.findByText('267 found');
  expect(container.querySelector('.takeaway')).toBeNull();
  expect(track.mock.calls.filter(([kind]) => kind === 'carry')).toEqual([]);
});
