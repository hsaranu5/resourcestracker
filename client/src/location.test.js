/**
 * B2: the location row. The question and what it asks, the ZIP form, a failed
 * GPS fix, a rejected ZIP, where focus goes after a choice, and the words a
 * rough position settles on.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { loadZipTable } from './zipTable';
import kcZips from './components/admin/kcZips.json';
import fixture from './__fixtures__/resources.live.json';
import { showAll } from './testList';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));
jest.mock('./zipTable');

const OLATHE = { latitude: 38.8814, longitude: -94.8191 };

let answer = null;   // { ok, fail }: the pending getCurrentPosition call
const realGeolocation = navigator.geolocation;
beforeEach(() => {
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] }
  }));
  loadZipTable.mockImplementation(() => Promise.resolve(kcZips));
  answer = null;
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok, fail) => { answer = { ok, fail }; } }
  });
});
afterAll(() => {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: realGeolocation });
});

const start = async () => {
  const view = render(<App />);
  await screen.findByText('267 found');
  return view.container;
};
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
const askDevice = () => fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
const fixWith = (accuracy) => act(() => answer.ok({ coords: { ...OLATHE, accuracy } }));
const bar = (container) => container.querySelector('.location-bar');

describe('the question', () => {
  test('a line asks it above the controls and the group carries it as its name', async () => {
    const container = await start();
    expect(container.querySelector('.location-ask').textContent).toBe('Show the closest places first?');
    const group = screen.getByRole('group', { name: 'Show the closest places first?' });
    expect(group).toBe(bar(container));
    expect(group.textContent).toContain('Use my location');
    expect(screen.getByRole('button', { name: 'Enter a ZIP' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Skip' })).toBeInTheDocument();
  });

  test('"Use my location" is the one filled button of the row; the other two are links', async () => {
    const container = await start();
    const primaries = [...bar(container).querySelectorAll('.location-primary')];
    expect(primaries.map((b) => b.textContent)).toEqual(['Use my location']);
    expect(screen.getByRole('button', { name: 'Enter a ZIP' }).className).toBe('location-textlink');
    expect(screen.getByRole('button', { name: 'Skip' }).className).toBe('location-textlink');
  });

  test('the ZIP form asks it too, and its label reads "ZIP"', async () => {
    const container = await start();
    fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
    expect(container.querySelector('.location-ask').textContent).toBe('Show the closest places first?');
    expect(screen.getByRole('group', { name: 'Show the closest places first?' })).toBeInTheDocument();
    expect(container.querySelector('label[for="zip-input"]').textContent).toBe('ZIP');
    expect(screen.getByLabelText('ZIP')).toBe(container.querySelector('#zip-input'));
  });

  test('"Locating…" keeps the question and the row', async () => {
    const container = await start();
    askDevice();
    expect(screen.getByRole('button', { name: 'Locating…' })).toBeDisabled();
    expect(container.querySelector('.location-ask').textContent).toBe('Show the closest places first?');
  });
});

describe('a failed GPS fix', () => {
  test('opens the ZIP form with the cursor in the box and one sentence under it', async () => {
    const container = await start();
    askDevice();
    act(() => answer.fail({ code: 1 }));
    const input = container.querySelector('#zip-input');
    expect(input).not.toBeNull();
    expect(document.activeElement).toBe(input);
    const alerts = screen.getAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0].textContent).toBe('Location unavailable. Enter a ZIP, or go back to skip.');
    expect(alerts[0].compareDocumentPosition(input) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Locating…' })).toBeNull();
  });

  test('a browser with no geolocation opens the form the same way', async () => {
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: undefined });
    const container = await start();
    askDevice();
    expect(document.activeElement).toBe(container.querySelector('#zip-input'));
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  test('Back leaves the form and the sentence with it', async () => {
    await start();
    askDevice();
    act(() => answer.fail({ code: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Use my location' })).toBeEnabled();
  });
});

describe('a rejected ZIP', () => {
  test('one sentence with role=alert, and the cursor stays in the ZIP box', async () => {
    const container = await start();
    fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
    const input = container.querySelector('#zip-input');
    fireEvent.change(input, { target: { value: '99999' } });
    // A tap on the button, the way a phone does it: the focus is on the button.
    const submit = screen.getByRole('button', { name: 'Use this ZIP' });
    submit.focus();
    fireEvent.click(submit);
    await settle();
    const alerts = screen.getAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0].textContent).toBe('No resources listed in 99999 yet. Try a nearby ZIP, or go back to skip.');
    expect(container.querySelector('#zip-input')).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('99999');
  });
});

describe('the settled row', () => {
  test('a fix with an accuracy of 5,000 m reads "Roughly here" and Change says why', async () => {
    const container = await start();
    askDevice();
    fixWith(5000);
    expect(bar(container).textContent).toContain('Roughly here');
    expect(bar(container).textContent).not.toContain('Near you');
    const change = screen.getByRole('button', { name: 'Change: your device gave only a rough location, a ZIP is closer' });
    expect(change.textContent).toBe('Change');
  });

  test('a fix of 50 m does not say "Roughly here", and Change is plain', async () => {
    const container = await start();
    askDevice();
    fixWith(50);
    expect(bar(container).textContent).toContain('Near you');
    expect(bar(container).textContent).not.toContain('Roughly');
    expect(screen.getByRole('button', { name: 'Change' })).toBeInTheDocument();
  });

  test.each([
    ['a precise fix', async () => { askDevice(); fixWith(20); }],
    ['a rough fix', async () => { askDevice(); fixWith(5000); }],
    ['Skip', async () => { fireEvent.click(screen.getByRole('button', { name: 'Skip' })); }],
    ['a ZIP typed and sent from the keyboard', async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
      const input = document.querySelector('#zip-input');
      input.focus();
      fireEvent.change(input, { target: { value: '64127' } });
      fireEvent.submit(input.closest('form'));
      await settle();
    }]
  ])('after %s, the cursor is on the Change button, not the page', async (_name, choose) => {
    await start();
    await choose();
    const change = document.querySelector('.location-bar-settled .location-link');
    expect(change).not.toBeNull();
    expect(document.activeElement).toBe(change);
  });

  // B4c: one row, the radius first; the words shortened.
  const radiusSelect = () => screen.queryByRole('combobox', { name: 'How far to look' });
  // What the row shows: the select reads as the radius it is on, not as its five options.
  const rowText = (container) => [...container.querySelector('.location-bar-settled').children]
    .map((e) => (e.tagName === 'SELECT' ? e.options[e.selectedIndex].textContent : e.textContent))
    .filter(Boolean).join(' ');

  test('with a ZIP the row is one select, "Near 64127" and Change, in that order', async () => {
    const container = await start();
    fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
    fireEvent.change(document.querySelector('#zip-input'), { target: { value: '64127' } });
    fireEvent.submit(document.querySelector('#zip-input').closest('form'));
    await settle();
    const row = container.querySelector('.location-bar-settled');
    expect([...row.children].map((e) => e.tagName)).toEqual(['SELECT', 'svg', 'SPAN', 'BUTTON']);
    expect(row.firstChild).toBe(radiusSelect());
    expect(rowText(container)).toBe('Within 10 mi Near 64127 Change');
    expect(screen.queryByText('Distances from 64127')).toBeNull();
    expect(container.querySelector('.radius-pill')).toBeNull();
  });

  test('the select holds the radius, lists the five radii as "Within N mi" and changes it', async () => {
    const container = await start();
    askDevice();
    fixWith(20);
    expect(rowText(container)).toContain('Near you');
    const select = radiusSelect();
    expect(select.tagName).toBe('SELECT');
    expect([...select.options].map((o) => o.textContent)).toEqual(
      ['Within 1 mi', 'Within 3 mi', 'Within 5 mi', 'Within 10 mi', 'Within 25 mi']);
    expect(select.value).toBe('10');
    fireEvent.change(select, { target: { value: '3' } });
    expect(radiusSelect().value).toBe('3');
    // Nothing farther than three miles is listed any more.
    const miles = [...showAll(container).querySelectorAll('.resource-item .distance')].map((d) => parseFloat(d.textContent)).filter((n) => !Number.isNaN(n));
    expect(miles.length).toBeGreaterThan(0);
    expect(Math.max(...miles)).toBeLessThanOrEqual(3);
  });

  test('skipped, the row is "No distances" and Change, with no select', async () => {
    const container = await start();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(radiusSelect()).toBeNull();
    expect(rowText(container)).toBe('No distances Change');
  });

  test('a rough fix reads "Roughly here" after the select', async () => {
    const container = await start();
    askDevice();
    fixWith(5000);
    expect(radiusSelect()).not.toBeNull();
    expect(rowText(container)).toBe('Within 10 mi Roughly here Change');
  });

  test('a late fix does not take the cursor from somewhere else', async () => {
    await start();
    askDevice();
    const search = document.querySelector('.search-input');
    search.focus();
    fixWith(20);
    expect(document.activeElement).toBe(search);
  });
});
