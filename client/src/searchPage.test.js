/**
 * A7 in the page: what the search says above its results, the price line on
 * a card, and what the usage record is told.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { track } from './usage';
import fixture from './__fixtures__/resources.live.json';
import { map } from './testMocks';
import { showAll } from './testList';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));

beforeEach(() => {
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] }
  }));
});
afterEach(() => { jest.useRealTimers(); });

const start = async () => {
  const view = render(<App />);
  await screen.findByText('267 found');
  return view.container;
};
const type = (container, text) => fireEvent.change(container.querySelector('.search-input'), { target: { value: text } });
const cards = (container) => [...showAll(container).querySelectorAll('.resource-item')];
const names = (container) => cards(container).map((card) => card.querySelector('h3').textContent);
const notes = (container) => [...container.querySelectorAll('.search-note')].map((note) => note.textContent);
const searches = () => track.mock.calls.filter(([kind]) => kind === 'search').map(([, detail]) => detail);

test('ordinary words find places, and the count follows', async () => {
  const container = await start();
  type(container, "women's shelter");
  expect(screen.getByText('11 found')).toBeInTheDocument();
  expect(cards(container).length).toBe(11);
  expect(notes(container)).toEqual([]);
  type(container, 'i need food');
  expect(screen.getByText('123 found')).toBeInTheDocument();
  type(container, '');
  expect(screen.getByText('267 found')).toBeInTheDocument();
});

test('"free clinic": the six that say they are free first, then twenty-six cards that read "Ask what it costs"', async () => {
  const view = render(<App />);
  await screen.findByText('267 found');
  const container = view.container;
  type(container, 'free clinic');
  const lines = cards(container).map((card) => Boolean(card.querySelector('.ask-cost')));
  expect(lines.length).toBe(32);
  expect(lines.slice(0, 6)).toEqual(Array(6).fill(false));
  expect(lines.slice(6)).toEqual(Array(26).fill(true));
  expect(cards(container)[6].querySelector('.ask-cost').textContent).toBe('Ask what it costs');
  expect(names(container)).not.toContain(fixture.find((r) => r.id === 30).name);
  type(container, 'clinic');
  expect(cards(container).length).toBe(33);
  expect(container.querySelector('.ask-cost')).toBeNull();
  // Without "free" the order is the page's own (B3f: open places first), as a
  // fresh page gives it for the same words, not the price-line order.
  const after = names(container);
  view.unmount();
  const fresh = await start();
  type(fresh, 'clinic');
  expect(after).toEqual(names(fresh));
});

test('another day or time: the places of "food" under one line', async () => {
  const container = await start();
  type(container, 'food on sunday');
  expect(cards(container).length).toBe(123);
  expect(notes(container)).toEqual(['Not filtered by day or time. Check the hours on each card.']);
  // B3c: these words turn "Open now" on, so the closed places wait behind a
  // button, and at any hour the cards and the button make all 123.
  type(container, 'food open now');
  const closed = container.querySelector('.show-closed');
  expect(cards(container).length + (closed ? Number(/\d+/.exec(closed.textContent)[0]) : 0)).toBe(123);
  expect(notes(container)).toEqual([]);
});

test('no place has every word: the closest ones under a sentence, and the usage record says 0 found', async () => {
  jest.useFakeTimers();
  const view = render(<App />);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  const { container } = view;
  expect(cards(container).length).toBe(267);
  type(container, 'tooth pain');
  expect(notes(container)).toEqual(['No place matches every word. Closest matches:']);
  expect(cards(container).length).toBe(11);
  act(() => { jest.advanceTimersByTime(1600); });
  expect(searches()).toEqual([{ label: 'tooth pain', n: 0 }]);

  type(container, 'food blorple');
  expect(notes(container)).toEqual(['No place matches every word. Closest matches:']);
  expect(cards(container).length).toBe(123);
  act(() => { jest.advanceTimersByTime(1600); });
  expect(searches()[1]).toEqual({ label: 'food blorple', n: 0 });

  type(container, 'food');
  expect(notes(container)).toEqual([]);
  act(() => { jest.advanceTimersByTime(1600); });
  expect(searches()[2]).toEqual({ label: 'food', n: 123 });

  type(container, 'zzzz');
  expect(notes(container)).toEqual([]);
  expect(container.querySelector('.empty-state').textContent).toContain('No resources match');
});

test('the closest matches are looked for inside the category in force', async () => {
  const container = await start();
  fireEvent.click([...container.querySelectorAll('.chip-row button')].find((b) => /Shelter/.test(b.textContent)));
  const shelters = names(container);
  type(container, 'shelter blorple');
  expect(notes(container)).toEqual(['No place matches every word. Closest matches:']);
  expect(cards(container).length).toBeGreaterThan(0);
  for (const name of names(container)) expect(shelters).toContain(name);
});

test('an overdose word puts 911 above the results as a phone link; "emergency room" has its own line', async () => {
  const container = await start();
  type(container, 'narcan');
  expect(notes(container)).toEqual(["If someone won't wake up, call 911 now."]);
  expect(container.querySelector('.search-note-911 a').getAttribute('href')).toBe('tel:911');
  expect(cards(container).length).toBeGreaterThan(0);
  type(container, 'emergency room');
  expect(notes(container)).toEqual(['In an emergency, call 911 now.']);
  expect(container.querySelector('.search-note-911 a').getAttribute('href')).toBe('tel:911');
  expect(cards(container).length).toBe(33);
});

test('the pins follow the search', async () => {
  const container = await start();
  const all = (await screen.findAllByTestId('marker')).length;
  type(container, 'dentist');
  expect(screen.getAllByTestId('marker').length).toBeLessThan(all);
  expect(screen.getAllByTestId('marker').length).toBeLessThanOrEqual(11);
});

// ---- A7b ------------------------------------------------------------------
describe('a searched service shows its own hours', () => {
  const { at } = require('./testClock');
  const badgeOf = (container, name) => cards(container).find((card) => card.querySelector('h3').textContent === name)
    .querySelector('.badge-row .badge').textContent;

  test('The Beehive on a Tuesday: open as a place, and its dentist opens on Wednesday; the sheet and the popup say the same', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(at('Tue 13:00'));
    const { container } = render(<App />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(badgeOf(container, 'The Beehive')).toBe('Open now');
    type(container, 'dentist');
    expect(badgeOf(container, 'The Beehive')).toBe('Dental: opens Wed 11 am');
    // "opens" can be hidden from the eye on the narrowest phones, as in A1f.
    const beehive = cards(container).find((card) => card.querySelector('h3').textContent === 'The Beehive');
    expect(beehive.querySelector('.badge-opens').textContent).toBe('opens ');

    fireEvent.click([...beehive.querySelectorAll('button')].find((b) => b.textContent.includes('Details')));
    expect(container.querySelector('.sheet .badge').textContent).toBe('Dental: opens Wed 11 am');
    // Done goes back through history (D1a): the page is usable a moment later.
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    act(() => { jest.advanceTimersByTime(100); });

    fireEvent.click(screen.getByRole('button', { name: /Expand map/ }));
    act(() => map.closer());
    const popup = [...container.querySelectorAll('.popup-body')].find((p) => p.querySelector('h3').textContent === 'The Beehive');
    expect(popup.querySelector('.popup-status').textContent).toBe('Dental: opens Wed 11 am');

    type(container, '');
    expect(badgeOf(container, 'The Beehive')).toBe('Open now');
  });

  test('the printout has no search, and keeps the place\'s own status', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(at('Tue 13:00'));
    const { container } = render(<App />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    type(container, 'dentist');
    fireEvent.click(container.querySelector('.takeaway-button'));
    const line = [...container.querySelectorAll('.takeaway-list li')]
      .find((node) => node.querySelector('h2').textContent === 'The Beehive');
    expect(line).toBeTruthy();
    expect(line.textContent).toContain('Open now');
    expect(container.querySelector('.takeaway').textContent).not.toContain('Dental:');
  });
});
