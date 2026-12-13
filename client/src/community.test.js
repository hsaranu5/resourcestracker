/**
 * A1k: events and posts follow the shared clock, with no input from the visitor.
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import axios from 'axios';
import EventsList from './components/EventsList';
import CommunityPosts from './components/CommunityPosts';
import { kc } from './testClock';

jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));

const MINUTE = 60000;

const event = (id, title, startsAt, endsAt = null) => ({
  id, title, organization: 'Test Org', category: 'food', startsAt, endsAt, status: 'scheduled', description: ''
});

const serve = ({ events = [], posts = [] }) => {
  axios.get.mockImplementation((url) => Promise.resolve({ data: /events/.test(url) ? { events } : { posts } }));
};

const loaded = async () => { await act(async () => { await Promise.resolve(); }); };
const advanceTo = (date) => act(() => {
  jest.setSystemTime(date);
  jest.advanceTimersByTime(MINUTE);
});

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('a post that expires at 12:00 is on screen at 11:59 and gone at 12:01', async () => {
  jest.setSystemTime(kc('2026-12-14 11:59'));
  serve({
    posts: [
      { id: '1', title: 'Closed until noon', content: 'Pipe burst.', organization: 'Test Org', category: 'closure',
        createdAt: kc('2026-12-14 08:00').toISOString(), expiresAt: kc('2026-12-14 12:00').toISOString() },
      { id: '2', title: 'Coat drive', content: 'All week.', organization: 'Test Org', category: 'update',
        createdAt: kc('2026-12-14 08:00').toISOString(), expiresAt: null }
    ]
  });
  render(<CommunityPosts />);
  await loaded();
  expect(screen.getByText('Closed until noon')).toBeInTheDocument();
  advanceTo(kc('2026-12-14 12:00'));
  expect(screen.queryByText('Closed until noon')).toBeNull();
  expect(screen.getByText('Coat drive')).toBeInTheDocument();
});

test('past midnight, yesterday\'s start-only event goes and "Tomorrow" becomes "Today"', async () => {
  jest.setSystemTime(kc('2026-12-14 23:59'));
  serve({
    events: [
      event('mon', 'Monday bus', kc('2026-12-14 20:00').toISOString()),
      event('tue', 'Tuesday pantry', kc('2026-12-15 10:00').toISOString())
    ]
  });
  const { container } = render(<EventsList />);
  await loaded();
  const days = () => [...container.querySelectorAll('.event-day')].map((d) =>
    `${d.querySelector('.event-day-label').textContent}: ${[...d.querySelectorAll('h3')].map((h) => h.textContent).join(', ')}`);
  expect(days()).toEqual(['Today: Monday bus', 'Tomorrow: Tuesday pantry']);
  advanceTo(kc('2026-12-15 00:00'));
  expect(days()).toEqual(['Today: Tuesday pantry']);
});

test('an event from 10:00 to 12:00 is on screen at 11:59 and gone at 12:01', async () => {
  jest.setSystemTime(kc('2026-12-14 11:59'));
  serve({ events: [event('fair', 'Resource fair', kc('2026-12-14 10:00').toISOString(), kc('2026-12-14 12:00').toISOString())] });
  render(<EventsList />);
  await loaded();
  expect(screen.getByText('Resource fair')).toBeInTheDocument();
  advanceTo(kc('2026-12-14 12:00'));
  expect(screen.queryByText('Resource fair')).toBeNull();
  expect(screen.getByText('No upcoming events')).toBeInTheDocument();
});
