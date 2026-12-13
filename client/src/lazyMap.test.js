/**
 * B6: the map is its own file. While it comes the box says so (words on a
 * phone, a status only a screen reader hears elsewhere); a file that can't be
 * fetched says so with Retry, and a Retry that fails while online says the
 * page is out of date; offline, the map's own line (B3b) is the one thing
 * said; a second visit to the Map side draws at once. That a phone never asks
 * for the file until Map is tapped, and that nothing moves when it lands, are
 * counted in a browser (e2e/checks/b6.py).
 *
 * The module remembers a map that has arrived, so these run in order: every
 * failure first, then the success.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { loadChunk } from './loadChunk';
import LazyMap from './components/LazyMap';

jest.mock('./loadChunk');
// Not read: LazyMap hands the file to loadChunk, which is mocked.
jest.mock('./components/MapView', () => ({ __esModule: true, default: () => null }));

const deferred = () => {
  let resolve; let reject;
  const promise = new Promise((ok, no) => { resolve = ok; reject = no; });
  return { promise, resolve, reject };
};
const failure = (stale) => Object.assign(new Error('A file the page needs could not be loaded.'), { stale });
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const goOffline = (offline) => {
  Object.defineProperty(window.navigator, 'onLine', { value: !offline, configurable: true });
  act(() => { window.dispatchEvent(new Event(offline ? 'offline' : 'online')); });
};

afterEach(() => { goOffline(false); });

test('"Loading map…" shows as words on a phone and only to a screen reader elsewhere; two maps share one request', async () => {
  const load = deferred();
  loadChunk.mockReset();
  loadChunk.mockImplementation(() => load.promise);
  const phone = render(<LazyMap words resources={[]} />);
  const status = screen.getByRole('status');
  expect(status.textContent).toBe('Loading map…');
  expect(status.className).toBe('map-holder-words');
  expect(phone.container.querySelector('.map-holder').getAttribute('aria-busy')).toBe('true');
  phone.unmount();

  const first = render(<LazyMap resources={[]} />);
  expect(screen.getByRole('status').className).toBe('visually-hidden');
  const second = render(<LazyMap resources={[]} />);
  expect(loadChunk).toHaveBeenCalledTimes(1);   // the phone's request, still on its way, is the one both wait for
  second.unmount();
  first.unmount();
  load.reject(failure(false));
  await settle();
});

test('no connection: "The map couldn\'t load. The list still works." with Retry', async () => {
  loadChunk.mockReset();
  loadChunk.mockImplementationOnce(() => Promise.reject(failure(false)));
  const { container } = render(<LazyMap words resources={[]} />);
  await settle();
  expect(screen.getByRole('status').textContent).toBe("The map couldn't load. The list still works.Retry");
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  expect(container.querySelector('.map-holder').getAttribute('aria-busy')).toBe('false');
  expect(screen.queryByText('Loading map…')).toBeNull();
});

test('a Retry asks again as a retry, and a Retry that fails while online says the page is out of date', async () => {
  loadChunk.mockReset();
  loadChunk.mockImplementationOnce(() => Promise.reject(failure(false)));
  loadChunk.mockImplementationOnce(() => Promise.reject(failure(true)));
  render(<LazyMap words resources={[]} />);
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await settle();
  expect(loadChunk).toHaveBeenCalledTimes(2);
  expect(loadChunk.mock.calls[1][1]).toEqual({ retry: true });
  expect(screen.getByRole('status').textContent).toBe('This page is out of date.Reload');
  expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
});

test('offline, none of its words show (the map\'s own line says it); back online the failure is said', async () => {
  loadChunk.mockReset();
  loadChunk.mockImplementationOnce(() => Promise.reject(failure(false)));
  render(<LazyMap words resources={[]} />);
  await settle();
  goOffline(true);
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  goOffline(false);
  expect(screen.getByRole('status').textContent).toBe("The map couldn't load. The list still works.Retry");
  // Offline and still waiting: no "Loading map…" either.
  const waiting = deferred();
  loadChunk.mockReset();
  loadChunk.mockImplementation(() => waiting.promise);
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(screen.getByRole('status').textContent).toBe('Loading map…');
  goOffline(true);
  expect(screen.queryByRole('status')).toBeNull();
  waiting.reject(failure(false));
  await settle();
});

test('Retry after a failure draws the map with the props it was given; a second visit draws at once with no request', async () => {
  const Drawn = ({ resources, theme }) => <p>map of {resources.length} in {theme}</p>;
  loadChunk.mockReset();
  loadChunk.mockImplementationOnce(() => Promise.reject(failure(false)));
  const first = render(<LazyMap words resources={[1, 2]} theme="dark" />);
  await settle();
  loadChunk.mockImplementationOnce(() => Promise.resolve({ default: Drawn }));
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await settle();
  expect(screen.getByText('map of 2 in dark')).toBeTruthy();
  expect(screen.queryByRole('status')).toBeNull();
  first.unmount();

  loadChunk.mockClear();
  render(<LazyMap words resources={[1]} theme="light" />);
  expect(screen.getByText('map of 1 in light')).toBeTruthy();
  expect(loadChunk).not.toHaveBeenCalled();
});
