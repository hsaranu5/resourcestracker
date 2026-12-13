/**
 * A6: every pin has a name, Tab skips the minimap's pins, and the expanded
 * map starts with a way past its pins.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { pinTitle } from './lib';
import fixture from './__fixtures__/resources.live.json';
import { map } from './testMocks';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));

beforeEach(() => {
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] }
  }));
});

const start = async () => {
  const view = render(<App />);
  await screen.findByText('267 found');
  return view.container;
};
const pins = () => screen.getAllByTestId('marker');

describe('pinTitle', () => {
  const at717 = fixture.filter((r) => /^717 E 31st St/.test(r.address || ''));

  test('one place: its name', () => {
    expect(pinTitle([fixture[0]])).toBe(fixture[0].name);
    expect(pinTitle([{ name: '' }])).toBe('A place');
  });

  test('several: how many, and the street address they share', () => {
    expect(at717.length).toBeGreaterThan(1);
    expect(pinTitle(at717)).toBe(`${at717.length} places at 717 E 31st Street`);
    expect(pinTitle([{ name: 'a' }, { name: 'b', address: 'x' }])).toBe('2 places at one address');
  });
});

describe('the minimap', () => {
  test('every pin has a name, and Tab skips them all', async () => {
    await start();
    act(() => map.closer());
    expect(pins().length).toBeGreaterThan(150);
    for (const pin of pins()) {
      expect(pin.getAttribute('title')).toBeTruthy();
      expect(pin.getAttribute('data-keyboard')).toBe('false');
    }
    expect(pins().some((pin) => /^\d+ places close together$/.test(pin.getAttribute('title')))).toBe(true);
    expect(screen.queryByText('Skip the map')).toBeNull();
  });

  test('after a filter change every pin still has one, and it is the pin\'s own', async () => {
    const container = await start();
    act(() => map.closer());
    fireEvent.click([...container.querySelectorAll('.chip-row button')].find((b) => /Food/.test(b.textContent)));
    const food = fixture.filter((r) => r.type === 'food' && r.latitude != null);
    expect(pins().length).toBeGreaterThan(10);
    expect(pins().length).toBeLessThanOrEqual(food.length);
    const names = new Set(food.map((r) => r.name));
    for (const pin of pins()) {
      const title = pin.getAttribute('title');
      expect(title).toBeTruthy();
      expect(names.has(title) || /^\d+ places at /.test(title)).toBe(true);
    }
  });
});

describe('the expanded map', () => {
  test('its pins take the keyboard, each with a name', async () => {
    await start();
    fireEvent.click(screen.getByRole('button', { name: /Expand map/ }));
    act(() => map.closer());
    expect(pins().length).toBeGreaterThan(150);
    for (const pin of pins()) {
      expect(pin.getAttribute('title')).toBeTruthy();
      expect(pin.getAttribute('data-keyboard')).toBe('true');
    }
  });

  test('"Skip the map" comes before the first pin and moves focus past the last', async () => {
    const container = await start();
    fireEvent.click(screen.getByRole('button', { name: /Expand map/ }));
    const skip = screen.getByRole('link', { name: 'Skip the map' });
    const first = pins()[0];
    const last = pins()[pins().length - 1];
    const back = screen.getByRole('button', { name: /Back to list/ });
    expect(skip.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(last.compareDocumentPosition(back) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(skip);
    expect(document.activeElement).toBe(back);
    expect(container.querySelector('.map-container').contains(skip)).toBe(true);
  });
});
