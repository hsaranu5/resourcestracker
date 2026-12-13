/**
 * C4a: the card for a pin tapped on a phone's map: what it says, what its
 * buttons do and send, and where the focus goes. That the card and the pin are
 * clear of each other is the browser checks' (e2e/checks/c4a.py).
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import PinCard from './components/PinCard';
import { track } from './usage';
import { at } from './testClock';
import { map } from './testMocks';
import { addressesInHours, eligibilityNote, isUnconfirmed, learnServices } from './lib';
import everyPlace from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));

// Without the one across the street from 717 E 31st Street: its pin joins theirs
// at any zoom (pinGroups.test.js), and these tests want one address.
const fixture = everyPlace.filter((r) => r.address !== '712 E 31st Street');

beforeAll(() => learnServices(fixture));
beforeEach(() => {
  track.mockClear();
  window.history.replaceState(null, '');
  Element.prototype.scrollIntoView = jest.fn();
});
afterEach(() => { cleanup(); jest.useRealTimers(); delete window.matchMedia; delete Element.prototype.scrollIntoView; });

const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();
const actions = (c) => [...c.querySelectorAll('.pin-card-action')].map(text);
const mapped = fixture.filter((r) => r.latitude != null);
// A place whose pin is its own, so a tap means this one.
const alone = (r) => mapped.filter((o) => o.name === r.name).length === 1
  && mapped.filter((o) => Math.abs(o.latitude - r.latitude) < 0.001 && Math.abs(o.longitude - r.longitude) < 0.001).length === 1;
const plain = mapped.filter((r) => r.phone && r.address && !addressesInHours(r) && alone(r));

describe('the card', () => {
  const show = (resource, props = {}) => render(
    <PinCard resource={resource} escapes onClose={() => {}} onShowDetail={() => {}} onShowInList={() => {}} {...props} />
  );

  test('names the place in a focused heading, with Call, Directions, Details and Show in list', () => {
    const { container } = show(plain[0]);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: plain[0].name }));
    expect(screen.getByRole('region', { name: plain[0].name })).toBeTruthy();
    expect(actions(container)).toEqual(['Call', 'Directions', 'Details', 'Show in list']);
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });

  test('Call and Directions send their kind with the id; Details and Show in list hand over the place', () => {
    const onShowDetail = jest.fn();
    const onShowInList = jest.fn();
    show(plain[0], { onShowDetail, onShowInList });
    const label = String(plain[0].id);
    const call = screen.getByRole('link', { name: 'Call' });
    expect(call.getAttribute('href')).toMatch(/^tel:/);
    fireEvent.click(call);
    expect(track).toHaveBeenLastCalledWith('call', { label });
    fireEvent.click(screen.getByRole('link', { name: 'Directions' }));
    expect(track).toHaveBeenLastCalledWith('directions', { label });
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    // With the button, which gets the focus back (D2).
    expect(onShowDetail).toHaveBeenCalledWith(plain[0], screen.getByRole('button', { name: 'Details' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show in list' }));
    expect(onShowInList).toHaveBeenCalledWith(plain[0]);
    expect(track).toHaveBeenCalledTimes(2);
  });

  test('no number, no Call; two addresses in the hours send the visitor to the details, not to one of them', () => {
    const { container, unmount } = show({ ...plain[0], phone: '' });
    expect(actions(container)).toEqual(['Directions', 'Details', 'Show in list']);
    unmount();
    const two = fixture.find((r) => addressesInHours(r) && r.phone);
    const second = show(two).container;
    expect(actions(second)).toEqual(['Call', 'Two addresses: see details', 'Show in list']);
  });

  test('says who it is for, and "Call first" for a place nobody has confirmed', () => {
    const who = mapped.find((r) => eligibilityNote(r));
    const { container } = show(who);
    expect(text(container.querySelector('.eligibility-text'))).toBe(eligibilityNote(who));
    cleanup();
    const unsure = plain.find((r) => isUnconfirmed(r));
    expect(text(show(unsure).container.querySelector('.badge-row'))).toContain('Call first');
  });

  test('Escape closes it, but not while the details lie over it; a second place takes the focus', () => {
    const onClose = jest.fn();
    const props = { onClose, onShowDetail: () => {}, onShowInList: () => {} };
    const { rerender } = render(<PinCard resource={plain[0]} escapes={false} {...props} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    rerender(<PinCard resource={plain[1]} escapes {...props} />);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: plain[1].name }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('on a phone\'s map', () => {
  const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
  const settle = () => act(async () => { jest.advanceTimersByTime(100); await Promise.resolve(); });
  const half = (name) => screen.getByRole('button', { name, exact: true });
  const card = () => document.querySelector('.pin-card');
  const pin = (name) => screen.getAllByTestId('marker').find((m) => m.title === name);

  const start = async (when = at('Mon 10:00'), typed = '') => {
    window.matchMedia = jest.fn().mockImplementation((query) => ({
      matches: !query.includes('reduced-motion'), media: query, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn()
    }));
    axios.get.mockImplementation((url) => Promise.resolve({ data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] } }));
    jest.useFakeTimers();
    jest.setSystemTime(when);
    const { container } = render(<App />);
    await flush();
    if (typed) {
      fireEvent.change(container.querySelector('.search-input'), { target: { value: typed } });
      await settle();
    }
    fireEvent.click(half('Map'));
    await screen.findByTestId('map');
    act(() => map.closer());
    return container;
  };

  test('a pin tap shows its card and sends pin once; the gap button steps aside; nothing flies', async () => {
    const flyTo = jest.spyOn(map, 'flyTo');
    const panInside = jest.spyOn(map, 'panInside');
    const c = await start();
    expect(card()).toBeNull();
    expect(c.querySelector('.map-gap')).not.toBeNull();
    fireEvent.click(pin(plain[0].name));
    expect(text(card().querySelector('h2'))).toBe(plain[0].name);
    expect(c.querySelector('.map-gap')).toBeNull();
    expect(track.mock.calls.filter(([kind]) => kind === 'pin')).toEqual([['pin', { label: String(plain[0].id) }]]);
    expect(pin(plain[0].name).className).toContain('marker-picked');
    expect(panInside).toHaveBeenCalledWith([plain[0].latitude, plain[0].longitude], expect.anything());
    expect(flyTo).not.toHaveBeenCalled();
    // Another pin swaps the card.
    fireEvent.click(pin(plain[1].name));
    expect(document.querySelectorAll('.pin-card').length).toBe(1);
    expect(text(card().querySelector('h2'))).toBe(plain[1].name);
    expect(document.querySelectorAll('.marker-picked').length).toBe(1);
    flyTo.mockRestore();
    panInside.mockRestore();
  });

  test('the close button and Escape give the focus back to the pin; a tap on the empty map closes too; the map stays', async () => {
    const c = await start();
    const name = plain[0].name;
    const ways = [
      () => fireEvent.click(screen.getByRole('button', { name: 'Close' })),
      () => fireEvent.keyDown(document, { key: 'Escape' }),
      () => act(() => map.tap())
    ];
    for (const way of ways) {
      fireEvent.click(pin(name));
      expect(card()).not.toBeNull();
      way();
      // Closing goes back through history (D1c).
      await settle();
      expect(card()).toBeNull();
      expect(document.activeElement).toBe(pin(name));
      expect(screen.getByTestId('map')).toBeTruthy();
      expect(c.querySelector('.marker-picked')).toBeNull();
      expect(c.querySelector('.map-gap')).not.toBeNull();
    }
  });

  test('with "dentist" typed at Tue 13:00, The Beehive reads "Dental: opens Wed 11 am"', async () => {
    await start(at('Tue 13:00'), 'dentist');
    fireEvent.click(pin('The Beehive'));
    expect(text(card())).toContain('Dental: opens Wed 11 am');
  });

  const at717 = mapped.filter((r) => (r.address || '').startsWith('717 E 31st'));
  const rows = () => [...document.querySelectorAll('.pin-place')];
  const sent = (kind) => track.mock.calls.filter(([k]) => k === kind).map(([, { label }]) => label);
  const shared = () => screen.getAllByTestId('marker').find((m) => /places at 717 E 31st/.test(m.title));

  test('a pin for several lists each with its status and sends nothing; a row shows its card and sends its id', async () => {
    const c = await start();
    fireEvent.click(shared());
    const heading = screen.getByRole('heading', { name: `${at717.length} places at 717 E 31st Street` });
    expect(document.activeElement).toBe(heading);
    expect(rows().map((b) => text(b.querySelector('.pin-place-name'))).sort()).toEqual(at717.map((r) => r.name).sort());
    rows().forEach((b) => expect(text(b)).not.toBe(text(b.querySelector('.pin-place-name'))));
    expect(sent('pin').concat(sent('open'))).toEqual([]);
    expect(shared().className).toContain('marker-picked');
    expect(c.querySelector('.map-gap')).toBeNull();
    const second = at717.find((r) => r.name === text(rows()[1].querySelector('.pin-place-name')));
    fireEvent.click(rows()[1]);
    expect(rows()).toEqual([]);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: second.name }));
    expect(sent('pin')).toEqual([String(second.id)]);
    expect(sent('open')).toEqual([String(second.id)]);
    // The pin again lists them again.
    fireEvent.click(shared());
    expect(rows().length).toBe(at717.length);
    expect(document.querySelectorAll('.pin-card').length).toBe(1);
    expect(sent('pin').length).toBe(1);
  });

  test('the rows close as the card does, with the focus back on the pin; another pin swaps them for its card', async () => {
    const c = await start();
    const ways = [
      () => fireEvent.click(screen.getByRole('button', { name: 'Close' })),
      () => fireEvent.keyDown(document, { key: 'Escape' }),
      () => act(() => map.tap())
    ];
    for (const way of ways) {
      fireEvent.click(shared());
      expect(card()).not.toBeNull();
      way();
      // Closing goes back through history (D1c).
      await settle();
      expect(card()).toBeNull();
      expect(document.activeElement).toBe(shared());
      expect(c.querySelector('.map-gap')).not.toBeNull();
    }
    fireEvent.click(shared());
    fireEvent.click(pin(plain[0].name));
    expect(rows()).toEqual([]);
    expect(text(card().querySelector('h2'))).toBe(plain[0].name);
  });

  test('the rows do not outlast the map they were opened on', async () => {
    await start();
    fireEvent.click(shared());
    fireEvent.click(half('List'));
    await settle();
    fireEvent.click(half('Map'));
    await screen.findByTestId('map');
    expect(card()).toBeNull();
  });

  test('Show in list goes to the place\'s card, with the focus on its Details', async () => {
    const c = await start();
    const listed = [...c.querySelectorAll('.resource-item h3')].map(text);
    const place = plain.find((r) => listed.includes(r.name));
    fireEvent.click(pin(place.name));
    fireEvent.click(screen.getByRole('button', { name: 'Show in list' }));
    await settle();
    expect(screen.queryByTestId('map')).toBeNull();
    const at = document.activeElement.closest('.resource-item');
    expect(text(at.querySelector('h3'))).toBe(place.name);
    expect(text(document.activeElement)).toContain('Details');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
  });

  test('List finds the list as it was: nothing picked, nothing scrolled, and no card when the map is opened again', async () => {
    const c = await start();
    fireEvent.click(pin(plain[0].name));
    fireEvent.click(half('List'));
    await settle();
    expect(c.querySelector('.resource-item.selected')).toBeNull();
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    fireEvent.click(half('Map'));
    await screen.findByTestId('map');
    expect(card()).toBeNull();
  });

  // D1c: the card is a layer of its own. The real Back and Forward are the
  // browser checks' (e2e/checks/d1c.py).
  const layer = () => window.history.state && window.history.state.sheet;
  const goBack = async () => { act(() => window.history.back()); await settle(); };

  test('the card has one entry that names only the layer; other pins and rows add none; Back closes it, then the map', async () => {
    await start();
    expect(window.history.state).toEqual({ sheet: 'map' });
    const before = window.history.length;
    fireEvent.click(pin(plain[0].name));
    expect(window.history.state).toEqual({ sheet: 'card' });
    const n = window.history.length;
    expect(n).toBeGreaterThanOrEqual(before);
    fireEvent.click(pin(plain[1].name));
    fireEvent.click(shared());
    fireEvent.click(rows()[0]);
    expect(window.history.length).toBe(n);
    expect(window.history.state).toEqual({ sheet: 'card' });
    const name = text(card().querySelector('h2'));
    expect(name).toBeTruthy();
    await goBack();
    expect(card()).toBeNull();
    expect(screen.getByTestId('map')).toBeTruthy();
    expect(document.querySelector('.marker-picked')).toBeNull();
    expect(layer()).toBe('map');
    await goBack();
    expect(screen.queryByTestId('map')).toBeNull();
    expect(layer()).toBe(null);
  });

  test('Back from the details shows the card again, with its place', async () => {
    await start();
    fireEvent.click(pin(plain[0].name));
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(layer()).toBe('detail');
    await goBack();
    expect(document.querySelector('.sheet')).toBeNull();
    expect(text(card().querySelector('h2'))).toBe(plain[0].name);
    expect(layer()).toBe('card');
  });

  test('every way off the map with the card open leaves a plain entry', async () => {
    const c = await start();
    const listed = [...c.querySelectorAll('.resource-item h3')].map(text);
    const place = plain.find((r) => listed.includes(r.name));
    const ways = [
      () => fireEvent.click(screen.getByRole('button', { name: 'Show in list' })),
      () => fireEvent.click(half('List')),
      () => fireEvent.click(screen.getAllByRole('button', { name: 'Community' })[0])
    ];
    for (const way of ways) {
      if (!screen.queryByTestId('map')) {
        fireEvent.click(half('Map'));
        await screen.findByTestId('map');
        act(() => map.closer());
      }
      fireEvent.click(pin(place.name));
      expect(layer()).toBe('card');
      way();
      await settle();
      expect(screen.queryByTestId('map')).toBeNull();
      expect(layer()).toBe(null);
    }
  });

  test('a list that loses the place takes the card\'s entry with it', async () => {
    const c = await start();
    fireEvent.click(pin(plain[0].name));
    expect(layer()).toBe('card');
    // The map's side hides the search, not the field itself.
    fireEvent.change(c.querySelector('.search-input'), { target: { value: plain[1].name } });
    await settle();
    await settle();
    expect(card()).toBeNull();
    expect(screen.getByTestId('map')).toBeTruthy();
    expect(layer()).toBe('map');
  });
});
