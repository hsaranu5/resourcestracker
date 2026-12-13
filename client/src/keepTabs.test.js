/**
 * C1: both tabs stay mounted. Community is built, and asks, only once opened;
 * after that each visit shows what was loaded and asks again quietly, once, for
 * the half that is on screen. Scroll, map and layout: e2e/checks/c1.py.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { kc } from './testClock';

jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));
jest.mock('./components/MapView', () => () => null);

const fixture = require('./__fixtures__/resources.live.json');

const event = (over = {}) => ({
  id: 'e1', title: 'Downtown meal', organization: 'Test Org', category: 'food', description: '',
  startsAt: kc('2026-12-15 10:00').toISOString(), endsAt: null, status: 'scheduled', ...over
});
const post = {
  id: 'p1', title: 'Closed until noon', content: 'Pipe burst.', organization: 'Test Org', category: 'closure',
  createdAt: kc('2026-12-14 08:00').toISOString(), expiresAt: kc('2026-12-14 12:00').toISOString()
};

let answers;
const asked = (what) => axios.get.mock.calls.filter(([url]) => url.endsWith(what)).length;
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const tap = async (name) => { fireEvent.click(screen.getAllByRole('button', { name })[0]); await settle(); };

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(kc('2026-12-14 11:59'));
  localStorage.clear();
  axios.get.mockReset();
  answers = { events: () => [event()], posts: () => [post] };
  axios.get.mockImplementation(async (url) => {
    if (url.endsWith('/resources')) return { data: fixture };
    const key = url.endsWith('/events') ? 'events' : 'posts';
    return { data: { [key]: await answers[key]() } };
  });
});
afterEach(() => { jest.useRealTimers(); });

const open = async () => { const view = render(<App />); await settle(); return view.container; };

test('a visitor who stays on Find asks for no community list, and each visit asks once for the half on screen', async () => {
  const container = await open();
  expect([asked('/events'), asked('/posts')]).toEqual([0, 0]);
  await tap('Community');
  expect([asked('/events'), asked('/posts')]).toEqual([1, 0]);
  const card = container.querySelector('.resource-item');
  await tap('Find');
  expect(container.querySelector('.resource-item')).toBe(card);   // the same card, not a new one
  expect([asked('/events'), asked('/posts')]).toEqual([1, 0]);
  await tap('Community');
  expect([asked('/events'), asked('/posts')]).toEqual([2, 0]);
  await tap('Posts');
  expect([asked('/events'), asked('/posts')]).toEqual([2, 1]);
});

test('an event cancelled between two visits says so after the second, and nothing says "Loading" meanwhile', async () => {
  const container = await open();
  await tap('Community');
  await tap('Find');
  let answer;
  answers.events = () => new Promise((resolve) => { answer = resolve; });
  await tap('Community');
  expect(screen.getByText('Downtown meal')).toBeVisible();
  expect(container.querySelector('.events-wrap').textContent).not.toContain('Loading');
  expect(container.querySelector('.cancel-banner')).toBeNull();
  await act(async () => { answer([event({ status: 'cancelled' })]); });
  expect(container.querySelector('.cancel-banner').textContent).toContain('Cancelled');
});

test('Events keeps its category while Posts is on screen', async () => {
  const container = await open();
  const chip = (name) => [...container.querySelectorAll('.events-wrap .chip')].find((b) => b.textContent.trim() === name);
  await tap('Community');
  fireEvent.click(chip('Health'));
  expect(screen.queryByText('Downtown meal')).toBeNull();
  await tap('Posts');
  await tap('Events');
  expect(chip('Health').className).toContain('chip-active');
  expect(container.querySelector('.events-wrap').textContent).not.toContain('Loading');
});

test.each([['answers', () => [post]], ['fails', () => { throw new Error('500'); }]])(
  'a post that expired while Events was on screen is gone when Posts is shown again, and the refetch %s',
  async (how, reply) => {
    await open();
    await tap('Community');
    await tap('Posts');
    expect(screen.getByText('Closed until noon')).toBeVisible();
    await tap('Events');
    answers.posts = reply;
    // The time moves and the shared clock has not ticked: a device that slept.
    jest.setSystemTime(kc('2026-12-14 12:01'));
    await tap('Posts');
    expect(screen.queryByText('Closed until noon')).toBeNull();
    expect(asked('/posts')).toBe(2);
  }
);

test('a visit whose refetch fails keeps the rows, under "Couldn\'t refresh · loaded"', async () => {
  const container = await open();
  await tap('Community');
  await tap('Find');
  answers.events = () => { throw new Error('500'); };
  await tap('Community');
  expect(screen.getByText('Downtown meal')).toBeVisible();
  expect(container.querySelector('.events-wrap .list-notice').textContent).toMatch(/^Couldn't refresh · loaded/);
});

test('"Still loading" goes with the visit that hung; the next one starts clean', async () => {
  const container = await open();
  await tap('Community');
  await tap('Find');
  answers.events = () => new Promise(() => {});
  await tap('Community');
  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(container.querySelector('.events-wrap .list-notice').textContent).toMatch(/^Still loading · loaded/);
  await tap('Find');
  await tap('Community');
  expect(container.querySelector('.events-wrap .list-notice')).toBeNull();
  expect(screen.getByText('Downtown meal')).toBeVisible();
});
