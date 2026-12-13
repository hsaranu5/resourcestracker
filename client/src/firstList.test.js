/**
 * B1f: the page asks for the list before the app's script has loaded
 * (index.html, `window.firstList`). The app's first load takes that answer;
 * Retry and everything later send their own request.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import fixture from './__fixtures__/resources.live.json';
import { showAll } from './testList';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));

const listRequests = () => axios.get.mock.calls.filter(([url]) => /\/resources$/.test(url)).length;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 5)); });

beforeEach(() => {
  localStorage.clear();
  axios.get.mockImplementation((url) => Promise.resolve({ data: /\/resources$/.test(url) ? fixture : {} }));
});
afterEach(() => {
  delete window.firstList;
  jest.restoreAllMocks();
});

test("the first load takes the page's own request and sends none", async () => {
  window.firstList = Promise.resolve(fixture);
  const { container } = render(<App />);
  await settle();
  expect(showAll(container).querySelectorAll('.resource-item').length).toBe(267);
  expect(listRequests()).toBe(0);
  // Used once: it is gone, so nothing later can be handed an old answer.
  expect(window.firstList).toBeNull();
});

test('without one (an old browser, a test, /admin) the app asks itself', async () => {
  const { container } = render(<App />);
  await settle();
  expect(showAll(container).querySelectorAll('.resource-item').length).toBe(267);
  expect(listRequests()).toBe(1);
});

test("when the page's request fails the app shows its own error, and Retry sends a new request that fills the list", async () => {
  const failed = Promise.reject(new Error('HTTP 500'));
  failed.catch(() => {});
  window.firstList = failed;
  const { container } = render(<App />);
  await settle();
  expect(screen.getByText("Couldn't load the list of places.")).toBeInTheDocument();
  expect(container.textContent).not.toContain('No resources match');
  expect(listRequests()).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await settle();
  expect(listRequests()).toBe(1);
  expect(showAll(container).querySelectorAll('.resource-item').length).toBe(267);
});
