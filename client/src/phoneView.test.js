/**
 * B3d: the List | Map switch on narrow screens. jsdom has no layout, so these
 * read what is drawn and what a tap sends: which half is chosen, what the
 * count says on each side, that the map is not mounted until Map is tapped,
 * and what the buttons of a computer's popup are. Widths, scrolling and tiles are the
 * browser checks' (e2e/checks/b3d.py).
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { PopupResource } from './components/MapView';
import { track } from './usage';
import { at } from './testClock';
import { learnServices } from './lib';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));

beforeAll(() => learnServices(fixture));

// ---------------------------------------------------------------- helpers

// The width the page is "at": the 900 px query matches or not.
const width = (narrow) => {
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches: narrow && !query.includes('reduced-motion'),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn()
  }));
};

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
const start = async (when = at('Mon 10:00')) => {
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] }
  }));
  jest.useFakeTimers();
  jest.setSystemTime(when);
  const view = render(<App />);
  await flush();
  return view.container;
};
// Leaving the Map side goes back through history (D1a), which jsdom does a
// moment later; with the clock faked that moment is moved by hand.
const settle = () => act(async () => { jest.advanceTimersByTime(100); await Promise.resolve(); });
const half = (name) => screen.getByRole('button', { name, exact: true });
const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();
const chip = (name) => screen.getByRole('button', { name: new RegExp(`^${name}$`) });

beforeEach(() => { track.mockClear(); });
afterEach(() => { cleanup(); jest.useRealTimers(); delete window.matchMedia; });

// ---------------------------------------------------------------- narrow

describe('on a narrow screen', () => {
  beforeEach(() => width(true));

  test('the minimap and Expand map are gone, and the view row stands in their place', async () => {
    const c = await start();
    expect(c.querySelector('.minimap')).toBeNull();
    expect(screen.queryByRole('button', { name: /Expand map/ })).toBeNull();
    const group = screen.getByRole('group', { name: 'View' });
    expect([...group.querySelectorAll('button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')]))
      .toEqual([['List', 'true'], ['Map', 'false']]);
    // The head's last row: the switch, the count, the takeaway button.
    expect(c.querySelector('.find-head').lastElementChild).toBe(c.querySelector('.view-row'));
    expect(text(c.querySelector('.found-count'))).toBe('267 found');
  });

  test('the map is not mounted on the list side', async () => {
    const c = await start();
    expect(screen.queryByTestId('map')).toBeNull();
    expect(c.querySelector('.phone-map')).toBeNull();
  });

  test('the takeaway button reads "Take list" (name "Take list with me"), "Take 2" with two ticked', async () => {
    const c = await start();
    const button = c.querySelector('.takeaway-button');
    expect(text(button)).toBe('Take list');
    expect(button.getAttribute('aria-label')).toBe('Take list with me');
    expect(button.querySelector('svg')).not.toBeNull();
    const boxes = c.querySelectorAll('.resource-item input[type="checkbox"]');
    fireEvent.click(boxes[0]);
    fireEvent.click(boxes[1]);
    expect(text(button)).toBe('Take 2');
    expect(button.getAttribute('aria-label')).toBe('Take 2 with me');
  });

  test('Map: records tab map_view, mounts the map with no popups, hides search, chips, location rows and the takeaway button', async () => {
    const c = await start();
    fireEvent.click(half('Map'));
    expect(track).toHaveBeenCalledWith('tab', { label: 'map_view' });
    // The map is its own file (B6): it is drawn when that arrives.
    expect(await screen.findByTestId('map')).toBeTruthy();
    // A pin's place shows in a card over the map instead (C4a).
    expect(screen.queryByTestId('popup')).toBeNull();
    expect(half('Map').getAttribute('aria-pressed')).toBe('true');
    expect(half('List').getAttribute('aria-pressed')).toBe('false');
    // Hidden, not removed: the list and the controls are still in the page.
    expect(c.querySelector('.find-controls').className).toContain('find-controls-away');
    expect(c.querySelector('.phone-list').hidden).toBe(true);
    expect(c.querySelector('.takeaway-button')).toBeNull();
    // 214 of the 267 have coordinates.
    expect(text(c.querySelector('.found-count'))).toBe('214 places');
    expect(text(c.querySelector('.map-gap'))).toBe("53 aren't on the map · See the list");
  });

  test('List brings the list back, with the same cards', async () => {
    const c = await start();
    const before = c.querySelectorAll('.resource-item').length;
    fireEvent.click(half('Map'));
    fireEvent.click(half('List'));
    await settle();
    expect(screen.queryByTestId('map')).toBeNull();
    expect(c.querySelector('.phone-list').hidden).toBe(false);
    expect(c.querySelector('.find-controls').className).not.toContain('find-controls-away');
    expect(c.querySelectorAll('.resource-item').length).toBe(before);
    expect(text(c.querySelector('.found-count'))).toBe('267 found');
  });

  test('with Food chosen the Map side names it, and with "Open now" it reads "N Food open now"', async () => {
    const c = await start();
    fireEvent.click(chip('Food'));
    fireEvent.click(half('Map'));
    expect(text(c.querySelector('.found-count'))).toMatch(/^\d+ Food$/);
    fireEvent.click(half('List'));
    await settle();
    fireEvent.click(screen.getByRole('button', { name: /Open now/ }));
    fireEvent.click(half('Map'));
    expect(text(c.querySelector('.found-count'))).toMatch(/^\d+ Food open now$/);
  });

  test('Crisis has no coordinates at all: "0 Crisis" and the one button, "22 aren\'t on the map · See the list"', async () => {
    const c = await start();
    fireEvent.click(chip('Crisis'));
    fireEvent.click(half('Map'));
    expect(text(c.querySelector('.found-count'))).toBe('0 Crisis');
    const gap = c.querySelector('.map-gap');
    expect(text(gap)).toBe("22 aren't on the map · See the list");
    expect(gap.className).toContain('map-gap-alone');
    fireEvent.click(gap);
    await settle();
    expect(c.querySelector('.phone-list').hidden).toBe(false);
    expect(c.querySelectorAll('.resource-item').length).toBe(22);
    // The button left with the tap; focus is on the half it opened.
    expect(document.activeElement).toBe(half('List'));
  });

  test('at Sun 22:00 with "Open now" the map draws what is open: 0 places, and the 17 open phone lines are the ones not on it', async () => {
    const c = await start(at('Sun 22:00'));
    fireEvent.click(screen.getByRole('button', { name: /Open now/ }));
    fireEvent.click(half('Map'));
    expect(text(c.querySelector('.found-count'))).toBe('0 places open now');
    expect(text(c.querySelector('.map-gap'))).toBe("17 aren't on the map · See the list");
  });

  test('with Shelter the drawn places and the others add up to the list', async () => {
    const c = await start();
    fireEvent.click(chip('Shelter'));
    const listed = Number(text(c.querySelector('.found-count')).split(' ')[0]);
    fireEvent.click(half('Map'));
    const drawn = Number(text(c.querySelector('.found-count')).split(' ')[0]);
    const others = Number(/^(\d+) /.exec(text(c.querySelector('.map-gap')))[1]);
    expect(drawn + others).toBe(listed);
  });

  test('a search that leaves only places with coordinates has no such button', async () => {
    const c = await start();
    const place = fixture.find((r) => r.latitude != null && r.name.length > 12);
    fireEvent.change(c.querySelector('.search-input'), { target: { value: place.name } });
    fireEvent.click(half('Map'));
    expect(c.querySelector('.map-gap')).toBeNull();
  });

  test('a map with nothing at all says so', async () => {
    const c = await start();
    fireEvent.change(c.querySelector('.search-input'), { target: { value: 'zzzzqqq' } });
    fireEvent.click(half('Map'));
    expect(text(c.querySelector('.map-gap'))).toBe('No places to show · See the list');
  });

  test('a tick made on the list is still there after the Map side', async () => {
    const c = await start();
    fireEvent.click(c.querySelectorAll('.resource-item input[type="checkbox"]')[0]);
    fireEvent.click(half('Map'));
    fireEvent.click(half('List'));
    await settle();
    expect(text(c.querySelector('.takeaway-button'))).toBe('Take 1');
  });

  test('Map pushes one entry that names only the layer; the browser\'s Back closes it, and a second Map tap is not stacked', async () => {
    window.history.replaceState(null, '');
    const c = await start();
    const push = jest.spyOn(window.history, 'pushState');
    fireEvent.click(half('Map'));
    expect(push).toHaveBeenCalledTimes(1);
    expect(window.history.state).toEqual({ sheet: 'map' });
    fireEvent.click(half('Map'));
    expect(push).toHaveBeenCalledTimes(1);
    push.mockRestore();
    act(() => { window.history.back(); });
    await settle();
    expect(screen.queryByTestId('map')).toBeNull();
    expect(c.querySelector('.phone-list').hidden).toBe(false);
    expect(half('List').getAttribute('aria-pressed')).toBe('true');
    expect(window.history.state).toBeNull();
  });

  test('tapping Community from the Map side closes the map through history first, then switches', async () => {
    window.history.replaceState(null, '');
    const c = await start();
    fireEvent.click(half('Map'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Community' })[0]);
    expect(c.querySelector('.segmented')).toBeNull();
    await settle();
    expect(c.querySelector('.segmented')).not.toBeNull();
    expect(window.history.state).toBeNull();
  });

  test('the width crossing the line shows the minimap again, and coming back to narrow starts on List', async () => {
    const listeners = [];
    const mq = {
      matches: true,
      media: '',
      addEventListener: (_, fn) => listeners.push(fn),
      removeEventListener: jest.fn()
    };
    window.matchMedia = jest.fn().mockReturnValue(mq);
    const c = await start();
    fireEvent.click(half('Map'));
    expect(await screen.findByTestId('map')).toBeTruthy();
    mq.matches = false;
    act(() => listeners.forEach((fn) => fn()));
    expect(c.querySelector('.minimap')).not.toBeNull();
    expect(screen.queryByRole('group', { name: 'View' })).toBeNull();
    await settle();
    mq.matches = true;
    act(() => listeners.forEach((fn) => fn()));
    expect(half('List').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByTestId('map')).toBeNull();
  });
});

// ---------------------------------------------------------------- wide

describe('on a wide screen', () => {
  beforeEach(() => width(false));

  test('the minimap, Expand map and the printer button stand as they were; there is no switch', async () => {
    const c = await start();
    expect(c.querySelector('.minimap')).not.toBeNull();
    expect(screen.getByRole('button', { name: /Expand map/ })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'View' })).toBeNull();
    expect(text(c.querySelector('.takeaway-button'))).toBe('Take a list with me');
    expect(text(c.querySelector('.found-count'))).toBe('267 found');
  });
});

// ---------------------------------------------------------------- the popup

describe('the popup', () => {
  const place = fixture.find((r) => r.latitude != null && r.phone && r.address && !/\band\b.*\bat\b/.test(r.hours || ''));

  test('has Call (with the phone), Directions and Details; Call sends call with its id and Details opens the sheet', () => {
    const onShowDetail = jest.fn();
    const { container } = render(<PopupResource resource={place} onShowDetail={onShowDetail} />);
    const names = [...container.querySelectorAll('.popup-action')].map((a) => text(a));
    expect(names).toEqual(['Call', 'Directions', 'Details']);
    const call = container.querySelector('.popup-call');
    expect(call.getAttribute('href')).toMatch(/^tel:/);
    fireEvent.click(call);
    expect(track).toHaveBeenCalledWith('call', { label: String(place.id) });
    fireEvent.click(container.querySelector('.popup-details'));
    // With the button, which gets the focus back (D2).
    expect(onShowDetail).toHaveBeenCalledWith(place, container.querySelector('.popup-details'));
  });

  test('a place with no number has no Call', () => {
    const { container } = render(<PopupResource resource={{ ...place, phone: '' }} onShowDetail={() => {}} />);
    expect([...container.querySelectorAll('.popup-action')].map((a) => text(a))).toEqual(['Directions', 'Details']);
  });
});
