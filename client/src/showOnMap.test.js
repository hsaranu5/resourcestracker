/**
 * D3: on a phone a tap on a card opens the place, and its details have "Show on
 * map". jsdom has no layout, so these read what opens, what is sent and where
 * the map says it starts; that the pin is in sight, and the real Back button,
 * are the browser checks' (e2e/checks/d3.py).
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { track } from './usage';
import { at } from './testClock';
import { learnServices } from './lib';
import { showAll } from './testList';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));

beforeAll(() => learnServices(fixture));
beforeEach(() => {
  track.mockClear();
  window.history.replaceState(null, '');
  Element.prototype.scrollIntoView = jest.fn();
});
afterEach(() => { cleanup(); jest.useRealTimers(); delete window.matchMedia; delete Element.prototype.scrollIntoView; });

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
const settle = () => act(async () => { jest.advanceTimersByTime(100); await Promise.resolve(); });
const back = async () => { act(() => { window.history.back(); }); await settle(); };
const start = async (narrow = true, when = at('Mon 10:00')) => {
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches: narrow && !query.includes('reduced-motion'), media: query, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn()
  }));
  axios.get.mockImplementation((url) => Promise.resolve({ data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] } }));
  jest.useFakeTimers();
  jest.setSystemTime(when);
  const { container } = render(<App />);
  await flush();
  return container;
};
const cards = (c) => [...showAll(c).querySelectorAll('.resource-item')];
const placeOf = (card) => fixture.find((r) => String(r.id) === card.dataset.id);
const first = (c, like) => cards(c).find((card) => like(placeOf(card), card));
const sheet = () => document.querySelector('.sheet');
const pinCard = () => document.querySelector('.pin-card');
const sent = (kinds) => track.mock.calls.filter(([kind]) => kinds.includes(kind)).map(([kind, { label }]) => [kind, label]);
const mapped = (r) => r.latitude != null && r.longitude != null;
const showOnMap = () => screen.queryByRole('button', { name: 'Show on map' });

describe('a tap on a card', () => {
  test('opens the place on a phone, sends open and detail with its id, and the focus goes back to its Details button', async () => {
    const c = await start();
    const card = first(c, (r) => mapped(r) && r.hours);
    const label = card.dataset.id;
    fireEvent.click(card.querySelector('.hours'));
    expect(sheet().querySelector('h2').textContent).toBe(placeOf(card).name);
    expect(sent(['open', 'detail'])).toEqual([['open', label], ['detail', label]]);
    expect(c.querySelector('.resource-item.selected')).toBeNull();
    expect(window.history.state).toEqual({ sheet: 'detail' });
    await back();
    expect(sheet()).toBeNull();
    expect(document.activeElement).toBe([...card.querySelectorAll('.card-actions button')].pop());
  });

  test('Call, Directions and the tick keep their own action', async () => {
    const c = await start();
    const card = first(c, (r, el) => el.querySelector('a[href^="tel:"]') && el.querySelector('a[target="_blank"]'));
    card.querySelectorAll('a').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));
    fireEvent.click(card.querySelector('a[href^="tel:"]'));
    fireEvent.click(card.querySelector('a[target="_blank"]'));
    fireEvent.click(card.querySelector('.card-tick'));
    expect(card.querySelector('.print-check').checked).toBe(true);
    expect(sheet()).toBeNull();
    expect(sent(['open', 'detail', 'call', 'directions']).map(([kind]) => kind)).toEqual(['call', 'directions']);
  });

  test('picks the card on a wide screen and opens nothing', async () => {
    const c = await start(false);
    const card = first(c, (r) => mapped(r) && r.hours);
    fireEvent.click(card.querySelector('.hours'));
    expect(sheet()).toBeNull();
    expect(card.className).toContain('selected');
    expect(sent(['open', 'detail'])).toEqual([['open', card.dataset.id]]);
    fireEvent.click([...card.querySelectorAll('.card-actions button')].pop());
    expect(sheet()).not.toBeNull();
    expect(showOnMap()).toBeNull();
  });
});

describe('"Show on map"', () => {
  test('puts the map and the place\'s card where the details were, opened on the place; Back goes card, map, list', async () => {
    const c = await start();
    const card = first(c, (r) => mapped(r));
    const place = placeOf(card);
    fireEvent.click(card);
    const length = window.history.length;
    fireEvent.click(showOnMap());
    await flush();
    expect(sheet()).toBeNull();
    expect(pinCard().querySelector('h2').textContent).toBe(place.name);
    expect(document.activeElement).toBe(pinCard().querySelector('h2'));
    expect(screen.getByTestId('map').dataset.view).toBe(`${place.latitude} ${place.longitude} z14`);
    expect(document.querySelectorAll('.marker-picked').length).toBe(1);
    expect(sent(['tab'])).toEqual([['tab', 'map_view']]);
    // One more entry than the details had: the card's.
    expect(window.history.length).toBe(length + 1);
    expect(window.history.state).toEqual({ sheet: 'card' });
    await back();
    expect(pinCard()).toBeNull();
    expect(screen.queryByTestId('map')).not.toBeNull();
    expect(window.history.state).toEqual({ sheet: 'map' });
    await back();
    expect(screen.queryByTestId('map')).toBeNull();
    expect(c.querySelector('.phone-list').hidden).toBe(false);
    expect(window.history.state).toBeNull();
  });

  test('shown again after the map was left, it opens on the place again', async () => {
    const c = await start();
    const card = first(c, (r) => mapped(r));
    for (let n = 0; n < 2; n += 1) {
      fireEvent.click(card);
      fireEvent.click(showOnMap());
      await flush();
      const place = placeOf(card);
      expect(screen.getByTestId('map').dataset.view).toBe(`${place.latitude} ${place.longitude} z14`);
      require('./testMocks').map.rest(39.2, -94.3, 13);
      await back();
      await back();
    }
  });

  test('is not there for a phone-only place, nor in details opened from the map\'s card', async () => {
    const c = await start();
    fireEvent.click(first(c, (r) => !mapped(r)));
    expect(sheet()).not.toBeNull();
    expect(showOnMap()).toBeNull();
    await back();
    fireEvent.click(first(c, (r) => mapped(r)));
    fireEvent.click(showOnMap());
    await flush();
    fireEvent.click([...pinCard().querySelectorAll('button')].find((b) => /Details|see details/.test(b.textContent)));
    expect(sheet()).not.toBeNull();
    expect(showOnMap()).toBeNull();
  });

  test('with "Open now" on, a place to call first is drawn while its card is up, and the count stays', async () => {
    const c = await start();
    fireEvent.click(screen.getByRole('button', { name: /^Open now/ }));
    await settle();
    const all = cards(c);
    const heads = [...c.querySelectorAll('.list-group-head')];
    expect(heads.length).toBeGreaterThan(0);
    const unsure = all.find((card) => mapped(placeOf(card)) && /Check first|Call first|Hours not/.test(card.querySelector('.badge-row').textContent)
      && heads.some((h) => h.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING));
    const name = placeOf(unsure).name;
    fireEvent.click(unsure);
    fireEvent.click(showOnMap());
    await flush();
    expect(pinCard().querySelector('h2').textContent).toBe(name);
    expect(document.querySelectorAll('.marker-picked').length).toBe(1);
    const pins = () => screen.getAllByTestId('marker').length;
    const before = pins();
    const count = c.querySelector('.found-count').textContent;
    await back();
    expect(pinCard()).toBeNull();
    expect(pins()).toBeLessThanOrEqual(before);
    expect(c.querySelector('.found-count').textContent).toBe(count);
  });
});
