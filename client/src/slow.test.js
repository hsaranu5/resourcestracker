/**
 * A4d: a request that never answers. After 4 s the saved copy shows, after
 * 8 s with nothing to show the page says so, after 60 s it counts as failed,
 * and an answer never moves a list the visitor has started to use.
 */
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { ListNotice, loadSavedList, useServerList } from './serverList';
import fixture from './__fixtures__/resources.live.json';
import { showAll } from './testList';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));
jest.mock('./zipTable');

const SAVED_AT = '2026-12-14T14:00:00.000Z';
const NOW = new Date('2026-12-14T16:00:00.000Z');
const OLDER = fixture.slice(0, 200);     // the saved copy: 200 places
const event = (id, title) => ({
  id, title, organization: 'Test Org', category: 'food', description: '', status: 'scheduled',
  startsAt: '2026-12-14T20:00:00.000Z', endsAt: null, address: ''
});

let requests;   // every request made, in order: { url, resolve, reject, signal }
const pending = (kind) => requests.filter((r) => r.kind === kind);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  localStorage.clear();
  requests = [];
  axios.get.mockImplementation((url, options = {}) => new Promise((resolve, reject) => {
    const kind = /\/resources$/.test(url) ? 'resources' : /events/.test(url) ? 'events' : 'posts';
    requests.push({ kind, signal: options.signal, resolve: (data) => resolve({ data }), reject });
  }));
});
afterEach(() => { jest.useRealTimers(); });

const save = (key, items) => localStorage.setItem(`saved:${key}`, JSON.stringify({ savedAt: SAVED_AT, items }));
const wait = (ms) => act(async () => { jest.advanceTimersByTime(ms); await Promise.resolve(); await Promise.resolve(); });
const answer = (request, data) => act(async () => { request.resolve(data); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
const cards = (container) => showAll(container).querySelectorAll('.resource-item').length;
const notice = (container) => (container.querySelector('.list-notice') || { textContent: '' }).textContent;
// The places' own line lives in the count's slot (B3b), not in a notice above the list.
const line = (container) => (container.querySelector('.found-line') || { textContent: '' }).textContent;

describe('the places, with a saved copy', () => {
  test('its cards and "Still loading · saved" are on screen after 5 s, and "No resources match" never shows', async () => {
    save('resources', OLDER);
    const { container } = render(<App />);
    for (const ms of [0, 1000, 2900]) {
      await wait(ms);
      expect(container.textContent).not.toContain('No resources match');
      expect(cards(container)).toBe(0);
      expect(line(container)).toBe('');
    }
    await wait(1100);   // 5 s
    expect(cards(container)).toBe(200);
    expect(line(container)).toBe('Still loading · saved 2 hours ago Retry');
    expect(notice(container)).toBe('');
    expect(container.textContent).not.toContain('No resources match');
    // The copy on screen is not saved again.
    expect(loadSavedList('resources').savedAt).toBe(SAVED_AT);
    await wait(30000);
    expect(line(container)).toMatch(/^Still loading · saved 3 hours ago|^Still loading · saved 2 hours ago/);
    expect(loadSavedList('resources').savedAt).toBe(SAVED_AT);
  });

  test('an answer at 6 s with the page untouched replaces the saved list, the line goes, and savedAt moves', async () => {
    save('resources', OLDER);
    const { container } = render(<App />);
    await wait(6000);
    expect(cards(container)).toBe(200);
    await answer(pending('resources')[0], fixture);
    expect(cards(container)).toBe(267);
    expect(line(container)).toBe('');
    expect(loadSavedList('resources').savedAt).not.toBe(SAVED_AT);
    expect(loadSavedList('resources').items.length).toBe(267);
  });

  test('after a scroll nothing moves: the line becomes "Show the updated list", and a tap brings the new list', async () => {
    save('resources', OLDER);
    const { container } = render(<App />);
    await wait(6000);
    fireEvent.scroll(container.querySelector('.find-column') || document);
    const before = [...container.querySelectorAll('.resource-item h3')].map((h) => h.textContent);
    await answer(pending('resources')[0], fixture);
    expect([...container.querySelectorAll('.resource-item h3')].map((h) => h.textContent)).toEqual(before);
    expect(line(container)).toBe('Show the updated list');
    expect(notice(container)).toBe('');   // in the count's slot, not a new row above the list
    // The server has answered: the copy on the device is the new one already.
    expect(loadSavedList('resources').items.length).toBe(267);
    fireEvent.click(screen.getByRole('button', { name: 'Show the updated list' }));
    expect(cards(container)).toBe(267);
    expect(line(container)).toBe('');
  });

  test.each([['a tap', (c) => fireEvent.pointerDown(c.querySelector('.resource-item'))],
    ['a key', (c) => fireEvent.keyDown(c.querySelector('.search-input'), { key: 'f' })]])('%s counts as using the list too', async (name, touch) => {
    save('resources', OLDER);
    const { container } = render(<App />);
    await wait(6000);
    touch(container);
    await answer(pending('resources')[0], fixture);
    expect(cards(container)).toBe(200);
    expect(line(container)).toBe('Show the updated list');
  });

  test('an answer at 1 s never shows the line', async () => {
    save('resources', OLDER);
    const { container } = render(<App />);
    await wait(1000);
    await answer(pending('resources')[0], fixture);
    expect(cards(container)).toBe(267);
    for (const ms of [3500, 5000, 60000]) {
      await wait(ms);
      expect(line(container)).toBe('');
      expect(container.querySelector('.list-error')).toBeNull();
    }
  });

  test('after 61 s the request is dropped and the wording is "Offline · saved"', async () => {
    save('resources', OLDER);
    const { container } = render(<App />);
    await wait(61000);
    expect(line(container)).toBe('Offline · saved 2 hours ago Retry');
    expect(pending('resources')[0].signal.aborted).toBe(true);
    // A late answer to the dropped request changes nothing.
    await answer(pending('resources')[0], fixture);
    expect(cards(container)).toBe(200);
  });

  test('Retry drops the old request and sends a new one, whose answer is shown at once', async () => {
    save('resources', OLDER);
    const { container } = render(<App />);
    await wait(6000);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Retry' }));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await wait(0);
    expect(pending('resources').length).toBe(2);
    expect(pending('resources')[0].signal.aborted).toBe(true);
    await answer(pending('resources')[0], OLDER.slice(0, 5));   // the dropped one: ignored
    expect(cards(container)).toBe(200);
    await answer(pending('resources')[1], fixture);
    expect(cards(container)).toBe(267);
    expect(line(container)).toBe('');
  });

  test('a ZIP sent while the list hangs is applied from the saved copy', async () => {
    save('resources', fixture);
    const { container } = render(<App />);
    await wait(1000);
    fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
    fireEvent.change(container.querySelector('#zip-input'), { target: { value: '64127' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
    expect(container.querySelector('.location-bar').textContent).toContain('Checking 64127…');
    await wait(3500);
    expect(container.querySelector('.location-bar').textContent).toContain('Near 64127');
    expect(container.querySelector('.location-bar').textContent).not.toContain('Checking');
    expect(container.querySelector('.resource-item .distance').textContent).toMatch(/mi$/);
  });
});

describe('the places, with nothing saved', () => {
  test('"This is taking long." and Retry show after 8 s, and Retry sends a second request whose answer fills the list', async () => {
    const { container } = render(<App />);
    await wait(7900);
    expect(container.textContent).toContain('Loading places');
    expect(container.textContent).not.toContain('This is taking long.');
    await wait(1100);   // 9 s
    expect(container.textContent).toContain('Loading places');
    expect(notice(container)).toBe('This is taking long.Retry');
    expect(container.textContent).not.toContain('No resources match');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await wait(0);
    expect(pending('resources').length).toBe(2);
    await answer(pending('resources')[1], fixture);
    expect(cards(container)).toBe(267);
    expect(notice(container)).toBe('');
  });

  test('after 61 s it is A4\'s error, with Retry', async () => {
    const { container } = render(<App />);
    await wait(61000);
    expect(screen.getByText("Couldn't load the list of places.")).toBeInTheDocument();
    expect(within(container.querySelector('.list-error')).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(container.textContent).not.toContain('This is taking long.');
  });

  test('a waiting ZIP says it is taking long too, with Retry', async () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
    fireEvent.change(container.querySelector('#zip-input'), { target: { value: '64127' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
    await wait(9000);
    const bar = container.querySelector('.location-bar');
    expect(bar.textContent).toContain('Checking 64127… This is taking long.');
    fireEvent.click(within(bar).getByRole('button', { name: 'Retry' }));
    await wait(0);
    expect(pending('resources').length).toBe(2);
    await answer(pending('resources')[1], fixture);
    expect(container.querySelector('.location-bar').textContent).toContain('Near 64127');
  });
});

describe('events and posts', () => {
  const community = async (which) => {
    fireEvent.click(screen.getAllByRole('button', { name: 'Community' })[0]);
    if (which === 'posts') fireEvent.click(screen.getByRole('button', { name: 'Posts' }));
    await wait(0);
  };
  const loaded = async () => {
    const view = render(<App />);
    await wait(100);
    await answer(pending('resources')[0], fixture);
    return view.container;
  };

  test('with nothing saved, each shows "This is taking long." and Retry at 9 s', async () => {
    const container = await loaded();
    await community('events');
    await wait(9000);
    expect(container.querySelector('.events-wrap, .find-column').textContent).toContain('Loading events');
    expect(notice(container)).toBe('This is taking long.Retry');
    fireEvent.click(screen.getByRole('button', { name: 'Posts' }));
    await wait(9000);
    expect(container.querySelector('.posts-container').textContent).toContain('Loading posts');
    expect(container.querySelector('.posts-container .list-notice').textContent).toBe('This is taking long.Retry');
    expect(container.textContent).not.toContain('No posts yet');
  });

  test('with a saved copy, each shows it under "Still loading · saved" after 4 s', async () => {
    save('events', [event('e', 'Saved meal')]);
    save('posts', [{ id: 'p', title: 'Saved post', content: 'Text.', organization: 'Org', category: 'update', createdAt: SAVED_AT, expiresAt: null }]);
    const container = await loaded();
    await community('events');
    await wait(5000);
    expect(screen.getByText('Saved meal')).toBeInTheDocument();
    expect(container.querySelector('.events-wrap .list-notice').textContent).toBe('Still loading · saved 2 hours agoRetry');
    fireEvent.click(screen.getByRole('button', { name: 'Posts' }));
    await wait(5000);
    expect(screen.getByText('Saved post')).toBeInTheDocument();
    expect(container.querySelector('.posts-container .list-notice').textContent).toBe('Still loading · saved 2 hours agoRetry');
  });

  test('a list that comes back on screen shows its saved copy while the new request hangs', async () => {
    const container = await loaded();
    await community('events');
    await answer(pending('events')[0], { events: [event('e', 'Loaded meal')] });
    expect(screen.getByText('Loaded meal')).toBeInTheDocument();
    expect(notice(container)).toBe('');
    // Leaving and coming back asks again; this time nothing answers.
    fireEvent.click(screen.getByRole('button', { name: 'Posts' }));
    fireEvent.click(screen.getByRole('button', { name: 'Events' }));
    await wait(5000);
    expect(pending('events').length).toBe(2);
    expect(pending('events')[0].signal.aborted).toBe(false);   // it had answered
    expect(screen.getByText('Loaded meal')).toBeInTheDocument();
    expect(container.querySelector('.events-wrap .list-notice').textContent).toMatch(/^Still loading · saved/);
  });
});

describe('a quiet refresh that hangs', () => {
  const Rows = () => {
    const fetcher = React.useCallback((signal) => axios.get('/api/community/posts', { signal }).then((r) => r.data), []);
    const list = useServerList('posts', fetcher);
    return (
      <div>
        <ul>{(list.rows || []).map((row) => <li key={row}>{row}</li>)}</ul>
        <ListNotice list={list} />
        <button type="button" onClick={list.retry}>Refresh</button>
      </div>
    );
  };

  test('leaves the loaded rows where they are and adds only "Still loading · loaded"', async () => {
    save('posts', ['old one', 'old two', 'old three']);
    const { container } = render(<Rows />);
    await wait(100);
    await answer(pending('posts')[0], ['one', 'two']);
    expect(container.querySelectorAll('li').length).toBe(2);
    await wait(5 * 60000);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await wait(3900);
    expect(notice(container)).toBe('');
    await wait(200);
    expect(notice(container)).toBe('Still loading · loaded 5 min agoRetry');
    // Never the older, longer saved copy.
    expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['one', 'two']);
    await wait(60000);
    expect(notice(container)).toMatch(/^Couldn't refresh · loaded 6 min ago/);
    expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['one', 'two']);
  });

  test('a request still out when the list leaves the screen is dropped', async () => {
    const { unmount } = render(<Rows />);
    await wait(100);
    unmount();
    expect(pending('posts')[0].signal.aborted).toBe(true);
  });
});
