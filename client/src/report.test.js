/** "Something wrong here?" on a place's details (A8): the real usage.js, a stand-in fetch. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

const THANKS = 'Thanks. The team will see this.';
const FAILED = "That didn't go through. Please try again later.";
const REASONS = ['It was closed', 'The phone number is wrong', 'It moved or is gone'];

let view;
const before = process.env.REACT_APP_USAGE_DEV;
/** Each test is a fresh visit: usage.js keeps what was sent in the module. */
const open = () => {
  let Row;
  jest.isolateModules(() => { Row = require('./components/ReportRow').default; });
  view = { Row, times: 0, page: render(<Row id={148} />) };
};
/** The details closed and opened again, on this place or another. */
const again = (id) => {
  view.times += 1;
  view.page.rerender(<view.Row key={view.times} id={id} />);
};
const line = () => screen.queryByRole('button', { name: 'Something wrong here?' });
const status = () => screen.getByRole('status');
const buttons = () => screen.queryAllByRole('button').map((b) => b.textContent);
const tap = async (name) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
const bodies = () => global.fetch.mock.calls.map(([, o]) => JSON.parse(o.body));
const answer = (code) => { global.fetch = jest.fn(() => Promise.resolve({ status: code })); };
const online = (yes) => Object.defineProperty(window.navigator, 'onLine', { value: yes, configurable: true });

// isolateModules would give the row its own React beside the renderer's.
jest.mock('react', () => {
  global.sharedReact = global.sharedReact || jest.requireActual('react');
  return global.sharedReact;
});

beforeEach(() => {
  process.env.REACT_APP_USAGE_DEV = '1';
  window.sessionStorage.clear();
  online(true);
  answer(201);
});
afterEach(() => {
  process.env.REACT_APP_USAGE_DEV = before;
  jest.restoreAllMocks();
  jest.useRealTimers();
  delete global.fetch;
});

test('one tap sends the id and the reason, and the thanks wait for the server', async () => {
  let stored;
  global.fetch = jest.fn(() => new Promise((resolve) => { stored = () => resolve({ status: 201 }); }));
  open();
  expect(status()).toBeEmptyDOMElement();
  await tap('Something wrong here?');
  expect(line()).toBeNull();
  expect(buttons()).toEqual(REASONS);
  expect(screen.getByRole('button', { name: REASONS[0] })).toHaveFocus();
  await tap('It was closed');
  expect(status()).toHaveTextContent('Sending…');
  expect(status()).toHaveFocus();
  expect(buttons()).toEqual([]);
  await act(async () => { stored(); });
  expect(status()).toHaveTextContent(THANKS);
  expect(buttons()).toEqual([]);
  expect(bodies()).toEqual([{
    sid: window.sessionStorage.getItem('kc_sid'), events: [{ kind: 'report', label: '148', ref: 'closed' }]
  }]);
});

test('the same place and reason is sent once a visit, reloads included; another reason or place is sent', async () => {
  open();
  const say = async (reason) => { await tap('Something wrong here?'); await tap(reason); };
  await say('It was closed');
  again(148);
  await say('It was closed');
  expect(status()).toHaveTextContent(THANKS);
  expect(bodies()).toHaveLength(1);
  view.page.unmount();
  open();
  await say('It was closed');
  expect(status()).toHaveTextContent(THANKS);
  expect(bodies()).toHaveLength(1);
  again(148);
  await say('The phone number is wrong');
  again(149);
  await say('It was closed');
  expect(bodies().map((b) => `${b.events[0].label} ${b.events[0].ref}`)).toEqual(['148 closed', '148 phone', '149 closed']);
});

test.each([503, 204, 200, 500])('an answer of %i is not a thank you, and it can be tried again', async (code) => {
  answer(code);
  open();
  await tap('Something wrong here?');
  await tap('It was closed');
  expect(status()).toHaveTextContent(FAILED);
  expect(buttons()).toEqual(REASONS);
  answer(201);
  await tap('It was closed');
  expect(status()).toHaveTextContent(THANKS);
  expect(bodies()).toHaveLength(1);
});

test('a request that fails, and one that never answers, did not go through', async () => {
  global.fetch = jest.fn(() => Promise.reject(new TypeError('Failed to fetch')));
  open();
  await tap('Something wrong here?');
  await tap('It was closed');
  expect(status()).toHaveTextContent(FAILED);
  jest.useFakeTimers();
  global.fetch = jest.fn(() => new Promise(() => {}));
  await tap('It was closed');
  await act(async () => { jest.advanceTimersByTime(7900); });
  expect(status()).toHaveTextContent('Sending…');
  await act(async () => { jest.advanceTimersByTime(200); });
  expect(status()).toHaveTextContent(FAILED);
  expect(global.fetch.mock.calls[0][1].signal.aborted).toBe(true);
});

test('offline says so and sends nothing, then or later', async () => {
  online(false);
  open();
  await tap('Something wrong here?');
  await tap('It was closed');
  expect(status()).toHaveTextContent("You're offline. Please try again later.");
  expect(buttons()).toEqual(REASONS);
  online(true);
  await act(async () => { window.dispatchEvent(new Event('online')); });
  expect(global.fetch).not.toHaveBeenCalled();
});

test('with storage blocked a report is still sent, under one made-up id, and thanked', async () => {
  const blocked = () => { throw new Error('SecurityError'); };
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
  open();
  await tap('Something wrong here?');
  await tap('It was closed');
  expect(status()).toHaveTextContent(THANKS);
  again(148);
  await tap('Something wrong here?');
  await tap('It moved or is gone');
  again(148);
  await tap('Something wrong here?');
  await tap('It was closed');
  expect(status()).toHaveTextContent(THANKS);
  const sids = bodies().map((b) => b.sid);
  expect(sids).toHaveLength(2);
  expect(sids[0]).toMatch(/^[0-9a-f]{24}$/);
  expect(sids[1]).toBe(sids[0]);
});
