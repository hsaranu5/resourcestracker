/**
 * A4: a load that fails says so, a saved copy says it is one, and a late GPS
 * fix never overrides a later answer.
 */
import React, { createRef } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import EventsList from './components/EventsList';
import CommunityPosts from './components/CommunityPosts';
import { loadSavedList, saveList } from './serverList';
import fixture from './__fixtures__/resources.live.json';
import { showAll } from './testList';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));

const soon = (hours) => new Date(Date.now() + hours * 3600000).toISOString();
const event = (id, title, more = {}) => ({
  id, title, organization: 'Test Org', category: 'food', description: '', status: 'scheduled',
  startsAt: soon(2), endsAt: null, address: '', ...more
});
const DOWNTOWN = event('d', 'Downtown meal', { latitude: 39.0997, longitude: -94.5786 });
const OLATHE = event('o', 'Olathe pantry', { latitude: 38.8814, longitude: -94.8191 });
const post = (id, title) => ({
  id, title, content: 'Text.', organization: 'Test Org', category: 'update', createdAt: soon(-1), expiresAt: null
});

const down = () => Promise.reject(new Error('Network Error'));
const answers = { resources: null, events: null, posts: null };
const serve = (next) => Object.assign(answers, next);

beforeEach(() => {
  localStorage.clear();
  serve({ resources: () => fixture, events: () => ({ events: [] }), posts: () => ({ posts: [] }) });
  axios.get.mockImplementation((url) => {
    const key = /\/resources$/.test(url) ? 'resources' : /events/.test(url) ? 'events' : 'posts';
    try {
      return Promise.resolve(answers[key]()).then((data) => ({ data }));
    } catch (e) {
      return Promise.reject(e);
    }
  });
});
afterEach(() => { jest.restoreAllMocks(); });

const fail = () => { throw new Error('Request failed with status code 500'); };
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const community = async (which) => {
  fireEvent.click(screen.getAllByRole('button', { name: 'Community' })[0]);
  if (which === 'posts') fireEvent.click(screen.getByRole('button', { name: 'Posts' }));
  await settle();
};

describe('a load that fails with nothing saved', () => {
  test('Find shows the error and Retry, never "No resources match", and Retry loads the list', async () => {
    serve({ resources: fail });
    const { container } = render(<App />);
    await settle();
    expect(screen.getByText("Couldn't load the list of places.")).toBeInTheDocument();
    expect(container.textContent).not.toContain('No resources match');
    serve({ resources: () => fixture });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('267 found')).toBeInTheDocument();
    expect(showAll(container).querySelectorAll('.resource-item').length).toBe(267);
    expect(container.querySelector('.list-error')).toBeNull();
  });

  test('while the list is on its way the page does not say "No resources match"', async () => {
    const { container } = render(<App />);
    expect(container.textContent).not.toContain('No resources match');
    expect(container.textContent).toContain('Loading places');
    await settle();
  });

  test('Events and Posts each show their error and Retry, never an empty-state sentence', async () => {
    serve({ events: fail, posts: fail });
    const { container } = render(<App />);
    await screen.findByText('267 found');
    await community('events');
    expect(screen.getByText("Couldn't load events.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(container.textContent).not.toContain('No upcoming events');
    fireEvent.click(screen.getByRole('button', { name: 'Posts' }));
    await settle();
    expect(screen.getByText("Couldn't load posts.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(container.textContent).not.toContain('No posts yet');
  });
});

describe('a saved copy says it is one', () => {
  test('Events and Posts that fall back to their saved copy show it under "Couldn\'t refresh · saved", with Retry', async () => {
    saveList('events', [DOWNTOWN]);
    saveList('posts', [post('1', 'Coat drive')]);
    serve({ events: fail, posts: fail });
    const { container } = render(<App />);
    await screen.findByText('267 found');
    await community('events');
    expect(screen.getByText('Downtown meal')).toBeInTheDocument();
    const notice = container.querySelector('.events-wrap .list-notice');
    expect(notice.textContent).toMatch(/^Couldn't refresh · saved just now/);
    expect(within(notice).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    // The places loaded fine: Find carries no notice.
    fireEvent.click(screen.getByRole('button', { name: 'Posts' }));
    await settle();
    expect(screen.getByText('Coat drive')).toBeInTheDocument();
    expect(container.querySelector('.posts-container .list-notice').textContent).toMatch(/^Couldn't refresh · saved/);
    // Retry, with the server back, takes the notice away.
    serve({ posts: () => ({ posts: [post('2', 'New post')] }) });
    fireEvent.click(within(container.querySelector('.posts-container')).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('New post')).toBeInTheDocument();
    expect(container.querySelector('.posts-container .list-notice')).toBeNull();
  });

  test('Find, from its saved copy, says "Offline · saved" with Retry, in the count\'s slot', async () => {
    saveList('resources', fixture);
    serve({ resources: fail });
    const { container } = render(<App />);
    expect(await screen.findByText('Offline · saved just now')).toBeInTheDocument();
    const slot = container.querySelector('.found-count');
    expect(slot.getAttribute('role')).toBe('status');
    expect(slot.textContent).toBe('Offline · saved just now Retry');
    expect(within(slot).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(showAll(container).querySelectorAll('.resource-item').length).toBe(267);
    expect(container.querySelector('.list-notice')).toBeNull();
    expect(container.textContent).not.toMatch(/within 15 mi/);
  });

  test('a saved event that has ended since is not shown', async () => {
    saveList('events', [DOWNTOWN, event('x', 'Ended meal', { startsAt: soon(-5), endsAt: soon(-3) })]);
    serve({ events: fail });
    render(<EventsList userLocation={{ latitude: 39.0997, longitude: -94.5786 }} />);
    await settle();
    expect(screen.getByText('Downtown meal')).toBeInTheDocument();
    expect(screen.queryByText('Ended meal')).toBeNull();
  });
});

describe('a refresh that fails leaves the rows the server gave', () => {
  const brokenStorage = () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
  };

  test.each([['with storage', false], ['when localStorage throws', true]])('two events, %s', async (name, broken) => {
    if (broken) brokenStorage();
    serve({ events: () => ({ events: [DOWNTOWN, OLATHE] }) });
    const ref = createRef();
    const { container } = render(<EventsList ref={ref} userLocation={{ latitude: 39.0997, longitude: -94.5786 }} />);
    await settle();
    expect(container.querySelector('.list-notice')).toBeNull();
    serve({ events: fail });
    await act(async () => { await ref.current.refresh(); });
    expect(screen.getByText('Downtown meal')).toBeInTheDocument();
    expect(screen.getByText('Olathe pantry')).toBeInTheDocument();
    expect(container.querySelector('.list-notice').textContent).toMatch(/^Couldn't refresh · loaded just now/);
    expect(within(container.querySelector('.list-notice')).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  test.each([['with storage', false], ['when localStorage throws', true]])('two posts, %s', async (name, broken) => {
    if (broken) brokenStorage();
    serve({ posts: () => ({ posts: [post('1', 'Coat drive'), post('2', 'Warming center open')] }) });
    const ref = createRef();
    const { container } = render(<CommunityPosts ref={ref} />);
    await settle();
    serve({ posts: fail });
    await act(async () => { await ref.current.refresh(); });
    expect(screen.getByText('Coat drive')).toBeInTheDocument();
    expect(screen.getByText('Warming center open')).toBeInTheDocument();
    expect(container.querySelector('.list-notice').textContent).toMatch(/^Couldn't refresh · loaded just now/);
  });

  test('a stale saved copy never replaces rows from the server', async () => {
    saveList('events', [event('old', 'Old saved event')]);
    serve({ events: () => ({ events: [DOWNTOWN] }) });
    const ref = createRef();
    render(<EventsList ref={ref} userLocation={{ latitude: 39.0997, longitude: -94.5786 }} />);
    await settle();
    // Another tab writes an older list into storage; the refresh then fails.
    localStorage.setItem('saved:events', JSON.stringify({ savedAt: soon(-48), items: [event('old', 'Old saved event')] }));
    serve({ events: fail });
    await act(async () => { await ref.current.refresh(); });
    expect(screen.getByText('Downtown meal')).toBeInTheDocument();
    expect(screen.queryByText('Old saved event')).toBeNull();
  });
});

describe('the saved copy is the whole list, and is written only when the server answers', () => {
  test('after a load from downtown, the saved events hold the Olathe one too', async () => {
    serve({ events: () => ({ events: [DOWNTOWN, OLATHE] }) });
    render(<EventsList userLocation={{ latitude: 39.0997, longitude: -94.5786 }} />);
    await settle();
    expect(loadSavedList('events').items.map((e) => e.title)).toEqual(['Downtown meal', 'Olathe pantry']);
  });

  const names = (container) => [...container.querySelectorAll('.resource-item h3')].map((h) => h.textContent);
  const zip66062at10 = async (container) => {
    fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
    fireEvent.change(container.querySelector('#zip-input'), { target: { value: '66062' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'How far to look' }), { target: { value: '10' } });
    return names(showAll(container));
  };

  test('one good load saves all 267 records; offline, ZIP 66062 at 10 miles lists the same places as online', async () => {
    const online = render(<App />);
    await screen.findByText('267 found');
    expect(loadSavedList('resources').items.length).toBe(267);
    const listedOnline = await zip66062at10(online.container);
    expect(listedOnline.length).toBeGreaterThan(30);
    online.unmount();
    sessionStorage.clear(); // as a new tab: this one remembers its ZIP (D1b)

    serve({ resources: fail });
    const offline = render(<App />);
    await screen.findByText('Offline · saved just now');
    expect(showAll(offline.container).querySelectorAll('.resource-item').length).toBe(267);
    expect(await zip66062at10(offline.container)).toEqual(listedOnline);
  });

  test('savedAt is the same after a load that fell back to the saved copy, and after the location changes', async () => {
    const then = '2026-12-10T15:00:00.000Z';
    localStorage.setItem('saved:resources', JSON.stringify({ savedAt: then, items: fixture }));
    serve({ resources: fail });
    const { container } = render(<App />);
    await screen.findByText(/^Offline · saved \d+ days? ago$/);
    expect(loadSavedList('resources').savedAt).toBe(then);
    fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
    fireEvent.change(container.querySelector('#zip-input'), { target: { value: '64127' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
    await settle();
    expect(screen.getByText('Near 64127')).toBeInTheDocument();
    expect(loadSavedList('resources').savedAt).toBe(then);
    expect(container.querySelector('.found-line').textContent).toMatch(/^Offline · saved \d+ days? ago Retry$/);
  });

  test('a copy saved by the old rule (15 miles around the last location) is never shown as the list', async () => {
    localStorage.setItem('offline:resources', JSON.stringify({ savedAt: soon(-1), items: fixture.slice(0, 20) }));
    serve({ resources: fail });
    const { container } = render(<App />);
    await settle();
    expect(screen.getByText("Couldn't load the list of places.")).toBeInTheDocument();
    expect(container.querySelectorAll('.resource-item').length).toBe(0);
  });
});

describe('a late GPS fix never overrides a later answer', () => {
  let fix = null;
  const realGeolocation = navigator.geolocation;
  beforeEach(() => {
    fix = null;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (ok) => { fix = () => act(() => ok({ coords: { latitude: 38.8814, longitude: -94.8191, accuracy: 20 } })); } }
    });
  });
  afterAll(() => {
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: realGeolocation });
  });

  test('start GPS, then Skip: the origin stays "skipped" after the fix arrives', async () => {
    const { container } = render(<App />);
    await screen.findByText('267 found');
    fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    fix();
    expect(container.querySelector('.location-bar-settled').textContent).toContain('No distances');
    expect(container.querySelector('.resource-item .distance')).toBeNull();
  });

  test('start GPS, then ZIP 64127: the origin stays the ZIP after the fix arrives', async () => {
    const { container } = render(<App />);
    await screen.findByText('267 found');
    fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
    fireEvent.change(container.querySelector('#zip-input'), { target: { value: '64127' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
    const first = container.querySelector('.resource-item h3').textContent;
    fix();
    expect(container.querySelector('.location-bar-settled').textContent).toContain('Near 64127');
    expect(container.querySelector('.resource-item h3').textContent).toBe(first);
  });

  test('a fix nobody has overridden still counts', async () => {
    const { container } = render(<App />);
    await screen.findByText('267 found');
    fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    fix();
    expect(container.querySelector('.location-bar-settled').textContent).toContain('Near you');
  });
});
