/**
 * C5a: the list draws 40 cards at a time. The button, the observer that
 * presses it, where the count starts again, a pin past the drawn cards, and a
 * location that comes after the visitor has started to read.
 */
import React, { useRef } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { STEP, moreLabel, useListWindow } from './listWindow';
import { isPhoneOnly } from './components/ResourceList';
import { placedCards as placed, showAll } from './testList';
import fixture from './__fixtures__/resources.live.json';

// The real pins' click handlers, so a test can tap one.
jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => {
  const mocks = require('./testMocks').reactLeaflet;
  const { createElement } = require('react');
  return {
    ...mocks,
    Marker: ({ title, eventHandlers }) => createElement('button', { 'data-testid': 'marker', title, onClick: eventHandlers?.click })
  };
});
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));
jest.mock('./zipTable');

const OLATHE = { latitude: 38.8814, longitude: -94.8191, accuracy: 20 };
const PLACED = fixture.filter((r) => !isPhoneOnly(r)).length;

let answer = null;
const realGeolocation = navigator.geolocation;
beforeEach(() => {
  localStorage.clear();
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] }
  }));
  answer = null;
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok) => { answer = ok; } }
  });
});
afterEach(() => {
  delete window.IntersectionObserver;
  jest.useRealTimers();
});
afterAll(() => {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: realGeolocation });
});

// Mon 10:00 in Kansas City: the order and "Open now" depend on the hour.
const start = async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-14T16:00:00.000Z'));
  const view = render(<App />);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
  expect(screen.getByText('267 found')).toBeInTheDocument();
  return view.container;
};
const cards = (c) => [...c.querySelectorAll('.resource-item')];
const nameOf = (card) => card.querySelector('h3').textContent;
const names = (c) => cards(c).map(nameOf);
const more = (c) => c.querySelector('.show-more');
const chip = (name) => fireEvent.click(screen.getByRole('button', { name }));

test('the label counts what the next press draws', () => {
  expect(moreLabel(227)).toBe('Show 40 more places');
  expect(moreLabel(40)).toBe('Show 40 more places');
  expect(moreLabel(7)).toBe('Show 7 more places');
  expect(moreLabel(1)).toBe('Show 1 more place');
});

describe('the button', () => {
  test('40 placed cards, then 80, 120 … until every one is drawn and the button is gone; the count never changes', async () => {
    const c = await start();
    let drawn = STEP;
    while (more(c)) {
      expect(placed(c).length).toBe(drawn);
      expect(more(c).textContent).toBe(moreLabel(PLACED - drawn));
      expect(c.querySelector('.found-count').textContent).toBe('267 found');
      fireEvent.click(more(c));
      drawn = Math.min(PLACED, drawn + STEP);
    }
    expect(drawn).toBe(PLACED);
    expect(placed(c).length).toBe(PLACED);
    showAll(c);
    expect(cards(c).length).toBe(267);
    expect(new Set(cards(c)).size).toBe(267);
  });

  test('a press keeps the drawn cards and puts focus on the first new one', async () => {
    const c = await start();
    const before = placed(c);
    more(c).focus();
    fireEvent.click(more(c));
    expect(placed(c).slice(0, STEP)).toEqual(before);
    expect(placed(c)[STEP].contains(document.activeElement)).toBe(true);
  });

  test('a category with 40 places or fewer has no button', async () => {
    const c = await start();
    chip('Veterans');
    expect(cards(c).length).toBeLessThanOrEqual(STEP);
    expect(more(c)).toBeNull();
  });
});

describe('the observer', () => {
  let made;
  beforeEach(() => {
    made = [];
    window.IntersectionObserver = class {
      constructor(cb, options) { Object.assign(this, { cb, options, live: true }); made.push(this); }
      observe(el) { this.el = el; }
      disconnect() { this.live = false; }
    };
  });
  const last = () => made[made.length - 1];
  const reach = () => act(() => last().cb([{ isIntersecting: true }]));

  const Probe = ({ total, resetKey }) => {
    const box = useRef(null);
    const { count, left, buttonRef } = useListWindow({ total, resetKey, scrollerRef: box });
    return (
      <div ref={box} data-testid="box">
        <output>{Math.min(count, total)}</output>
        {left > 0 && <button ref={buttonRef}>more</button>}
      </div>
    );
  };
  const shown = () => Number(document.querySelector('output').textContent);

  test('it watches the button inside the scroller, 600 px ahead, and is made again after each step', () => {
    render(<Probe total={100} resetKey="a" />);
    expect(last().options).toEqual({ root: screen.getByTestId('box'), rootMargin: '0px 0px 600px 0px' });
    expect(last().el).toBe(screen.getByText('more'));
    act(() => last().cb([{ isIntersecting: false }]));
    expect(shown()).toBe(40);
    const first = last();
    reach();
    expect(shown()).toBe(80);
    expect(first.live).toBe(false);
    expect(last()).not.toBe(first);
    reach();
    expect(shown()).toBe(100);
    expect(made.filter((o) => o.live).length).toBe(0);
  });

  test('another question is drawn from 40 in its first render, never with the old count', () => {
    const { rerender } = render(<Probe total={300} resetKey="a" />);
    reach(); reach(); reach();
    expect(shown()).toBe(160);
    rerender(<Probe total={250} resetKey="b" />);
    expect(shown()).toBe(40);
    reach();
    expect(shown()).toBe(80);
  });

  test('the list\'s own box is the root in the split layout', async () => {
    const c = await start();
    fireEvent.click(screen.getByRole('button', { name: /Expand map/ }));
    expect(last().options.root).toBe(c.querySelector('.resource-list'));
    fireEvent.click(screen.getByRole('button', { name: /Back to list/ }));
    expect(last().options.root).toBe(c.querySelector('.find-column'));
  });
});

describe('another question starts at the top, 40 cards long', () => {
  test.each([
    ['a category', () => chip('Food')],
    ['a search', (c) => fireEvent.change(c.querySelector('.search-input'), { target: { value: 'food' } })],
    ['Open now', () => chip('Open now')],
    ['a location', () => { chip('Use my location'); act(() => answer({ coords: OLATHE })); }]
  ])('%s', async (what, ask) => {
    const c = await start();
    fireEvent.click(more(c));
    fireEvent.click(more(c));
    expect(placed(c).length).toBe(120);
    const column = c.querySelector('.find-column');
    column.scrollTop = 5000;
    ask(c);
    expect(placed(c).length).toBeLessThanOrEqual(STEP);
    expect(placed(c).length).toBeGreaterThan(0);
    expect(column.scrollTop).toBe(0);
  });

  test('back to a question asked before: 40 again, not its old long window', async () => {
    const c = await start();
    await showAll(c);
    expect(placed(c)).toHaveLength(PLACED);
    chip('Food');
    chip('All');
    expect(placed(c)).toHaveLength(STEP);
  });

  test('a tick or an opened card changes neither', async () => {
    const c = await start();
    fireEvent.click(more(c));
    const column = c.querySelector('.find-column');
    column.scrollTop = 700;
    fireEvent.click(cards(c)[3].querySelector('input[type="checkbox"]'));
    expect(placed(c).length).toBe(80);
    expect(column.scrollTop).toBe(700);
  });
});

test('the box shows each letter at once', async () => {
  const c = await start();
  const box = c.querySelector('.search-input');
  fireEvent.change(box, { target: { value: 'shelter' } });
  expect(box.value).toBe('shelter');
  expect(c.querySelector('.found-count').textContent).not.toBe('267 found');
});

test('a tap on the pin of a call-first place opens its folded group and brings the card into view', async () => {
  const c = await start();
  chip('Open now');
  const fold = [...c.querySelectorAll('.group-fold')].find((b) => /^Check first/.test(b.textContent));
  fireEvent.click(fold);
  const later = new Set([...c.querySelectorAll('#group-later .resource-item h3')].map((h) => h.textContent));
  fireEvent.click(fold);
  const pin = screen.getAllByTestId('marker').find((p) => later.has(p.title));
  expect(pin).toBeTruthy();
  const seen = [];
  const real = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function scrollIntoView() { seen.push(nameOf(this)); };
  try {
    fireEvent.click(pin);
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(seen).toEqual([pin.title]);
    // Closing it again is the visitor's: nothing opens it or scrolls back.
    fireEvent.click(fold);
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(seen).toHaveLength(1);
  } finally {
    Element.prototype.scrollIntoView = real;
  }
});

test('a tap on a pin whose card is not drawn draws up to that card and brings it into view', async () => {
  const c = await start();
  const drawn = new Set(names(c));
  const pins = screen.getAllByTestId('marker');
  const far = pins.find((pin) => fixture.some((r) => r.name === pin.title) && !drawn.has(pin.title));
  expect(far).toBeTruthy();
  const seen = [];
  const real = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function scrollIntoView() { seen.push(nameOf(this)); };
  try {
    fireEvent.click(far);
    expect(seen).toEqual([far.title]);
    expect(names(c)).toContain(far.title);
    expect(placed(c).length % STEP === 0 || placed(c).length === PLACED).toBe(true);
  } finally {
    Element.prototype.scrollIntoView = real;
  }
});

describe('a location from the device that comes late', () => {
  const offer = () => screen.queryByRole('button', { name: 'Show nearest first' });
  const miles = (c) => c.querySelectorAll('.resource-item .distance').length;

  test('untouched since asking, the list is sorted at once and there is no button', async () => {
    const c = await start();
    chip('Use my location');
    act(() => answer({ coords: OLATHE }));
    expect(offer()).toBeNull();
    expect(miles(c)).toBeGreaterThan(0);
  });

  test.each([
    ['a scroll', (c) => fireEvent.scroll(c.querySelector('.find-column'))],
    ['a tap', (c) => fireEvent.pointerDown(cards(c)[0])],
    ['a key', (c) => fireEvent.keyDown(c.querySelector('.search-input'), { key: 'f' })]
  ])('after %s the cards stay, and the button in the count\'s slot sorts them', async (what, touch) => {
    const c = await start();
    chip('Use my location');
    touch(c);
    const before = names(c);
    act(() => answer({ coords: OLATHE }));
    expect(names(c)).toEqual(before);
    expect(miles(c)).toBe(0);
    expect(within(c.querySelector('.found-count')).getByRole('button')).toBe(offer());

    const column = c.querySelector('.find-column');
    column.scrollTop = 600;
    fireEvent.click(offer());
    expect(offer()).toBeNull();
    expect(column.scrollTop).toBe(0);
    const order = [...showAll(c).querySelectorAll('.resource-item .distance:not(.distance-unknown)')].map((d) => parseFloat(d.textContent.replace('< ', '')));
    expect(order.length).toBeGreaterThan(5);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(document.activeElement).toBe(c.querySelector('.found-count'));
  });

  test('Skip drops it: no button and no distances', async () => {
    const c = await start();
    chip('Use my location');
    fireEvent.pointerDown(cards(c)[0]);
    act(() => answer({ coords: OLATHE }));
    expect(offer()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(offer()).toBeNull();
    expect(miles(c)).toBe(0);
  });
});
