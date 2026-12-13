/**
 * B5: the admin console is its own file. On /admin the page shows a plain
 * loading line, then the console; a file that can't be fetched says so with
 * Retry, and a Retry that fails while online says the page is out of date.
 * That the public page never asks for it is counted in a browser, with the
 * real requests (e2e/checks/b5.py).
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { loadChunk } from './loadChunk';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));
jest.mock('./loadChunk');
jest.mock('./components/AdminApp', () => ({ __esModule: true, default: () => <p>The console</p> }));

// IS_ADMIN is read once, when App.js is first loaded, so the path is set first.
window.history.pushState(null, '', '/admin/import');
const App = require('./App').default;

const deferred = () => {
  let resolve; let reject;
  const promise = new Promise((ok, no) => { resolve = ok; reject = no; });
  return { promise, resolve, reject };
};
const failure = (stale) => Object.assign(new Error('A file the page needs could not be loaded.'), { stale });
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

test('a plain loading line, then the console', async () => {
  const load = deferred();
  loadChunk.mockImplementation(() => load.promise);
  render(<App />);
  expect(screen.getByRole('status').textContent).toBe('Loading the admin page…');
  expect(screen.queryByText('The console')).toBeNull();
  load.resolve({ default: () => <p>The console</p> });
  await settle();
  expect(screen.getByText('The console')).toBeTruthy();
  expect(screen.queryByText('Loading the admin page…')).toBeNull();
  expect(loadChunk).toHaveBeenCalledTimes(1);
  expect(loadChunk.mock.calls[0][1]).toEqual({ retry: false });
});

test('no connection: "Couldn\'t load" with Retry, and Retry asks again as a retry', async () => {
  loadChunk.mockReset();
  loadChunk.mockImplementationOnce(() => Promise.reject(failure(false)));
  render(<App />);
  await settle();
  expect(screen.getByRole('alert').textContent).toBe("Couldn't load the admin page. Retry");
  loadChunk.mockImplementationOnce(() => Promise.resolve({ default: () => <p>The console</p> }));
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await settle();
  expect(screen.getByText('The console')).toBeTruthy();
  expect(loadChunk).toHaveBeenCalledTimes(2);
  expect(loadChunk.mock.calls[1][1]).toEqual({ retry: true });
});

test('a Retry that fails while online: "This page is out of date." with Reload', async () => {
  loadChunk.mockReset();
  loadChunk.mockImplementationOnce(() => Promise.reject(failure(false)));
  loadChunk.mockImplementationOnce(() => Promise.reject(failure(true)));
  render(<App />);
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await settle();
  expect(screen.getByRole('alert').textContent).toBe('This page is out of date. Reload');
  expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
});
