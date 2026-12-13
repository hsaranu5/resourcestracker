/**
 * C4e: pins that would overlap are one pin, with their number. `groupPins` over
 * the whole list at every zoom, and what a tap or Enter on a group does. That no
 * two pins overlap on the screen is the browser checks' (e2e/checks/c4e.py).
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import MapView from './components/MapView';
import { track } from './usage';
import { map } from './testMocks';
import { groupPins, learnServices, mercator, pinTitle } from './lib';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('./usage', () => ({ track: jest.fn() }));

beforeAll(() => learnServices(fixture));
beforeEach(() => track.mockClear());
afterEach(cleanup);

const mapped = fixture.filter((r) => r.latitude != null);

describe('groupPins', () => {
  const spots = mapped.map((r) => ({ id: r.id, lat: r.latitude, lng: r.longitude }));
  const ids = (groups) => groups.map((g) => g.map((s) => s.id));
  // The same shuffle every run.
  const shuffled = [...spots].sort((a, b) => ((a.id * 7919) % 263) - ((b.id * 7919) % 263));

  test.each([11, 12, 13, 14, 15, 16, 17, 18])('zoom %i: each place in one group, pins 40 px apart, whatever the order', (zoom) => {
    const project = mercator(zoom);
    const groups = groupPins(spots, project);
    expect(ids(groups).flat().sort((a, b) => a - b)).toEqual(spots.map((s) => s.id).sort((a, b) => a - b));
    const pins = groups.map((g) => project(g[0]));
    pins.forEach((a, i) => pins.slice(i + 1).forEach((b) => {
      expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(40);
    }));
    expect(shuffled).not.toEqual(spots);
    expect(ids(groupPins(shuffled, project))).toEqual(ids(groups));
  });

  test('30 px each way is one pin, though 42 apart in a straight line; 40 px one way is two', () => {
    const project = ({ lat, lng }) => ({ x: lng, y: lat });
    expect(ids(groupPins([{ id: 1, lat: 0, lng: 0 }, { id: 2, lat: 30, lng: 30 }], project))).toEqual([[1, 2]]);
    expect(ids(groupPins([{ id: 1, lat: 0, lng: 0 }, { id: 2, lat: 0, lng: 40 }], project))).toEqual([[1], [2]]);
  });

  test('places are put where Leaflet puts them', () => {
    const L = jest.requireActual('leaflet');
    for (const { lat, lng } of spots) {
      const its = L.CRS.EPSG3857.latLngToPoint(L.latLng(lat, lng), 12);
      const ours = mercator(12)({ lat, lng });
      expect(ours.x).toBeCloseTo(its.x, 3);
      expect(ours.y).toBeCloseTo(its.y, 3);
    }
  });
});

describe('a group on the map', () => {
  const place = (id, type, latitude, extra = {}) => ({
    ...mapped[0], id, name: `Place ${id}`, type, address: `${id} Main Street`, latitude, longitude: -94.58, ...extra
  });
  // 1 and 2 are 500 m apart: one pin at zoom 12, two at 14. 3 and 4 are across a
  // street, so one at any. 5 is far from them all.
  const near = [
    place(1, 'food', 39.1), place(2, 'food', 39.1045),
    place(3, 'food', 39.05), place(4, 'shelter', 39.0501),
    place(5, 'food', 39.2)
  ];
  const picked = jest.fn();
  const listed = jest.fn();
  beforeEach(() => { picked.mockClear(); listed.mockClear(); });
  const keep = () => ({ current: {} });
  const view = (props = {}) => (
    <MapView resources={near} userLocation={{ latitude: 39.1, longitude: -94.58 }} radiusMiles={10}
      origin={{ kind: 'unknown' }} keep={keep()} selectedResource={null} onResourceSelect={picked}
      onSpotSelect={listed} theme="light" {...props} />
  );
  const pins = () => screen.getAllByTestId('marker');
  const titles = () => pins().map((p) => p.title).sort();
  const pin = (title) => pins().find((p) => p.title === title);
  const phone = { phone: true, cardRef: { current: null } };

  test('its name says how many and what a tap does; one kind keeps its picture, several have the number alone', () => {
    render(view());
    expect(titles()).toEqual(['2 places, zoom in', '2 places, zoom in', 'Place 5']);
    const [food, mixed] = pins().filter((p) => /zoom in/.test(p.title)).map((p) => p.getAttribute('data-icon'));
    expect(food).toContain('<svg');
    expect(food).toContain('<span class="marker-count">2</span>');
    expect(mixed).toBe('<div class="marker-dot marker-mixed">2</div>');
  });

  test.each([
    ['a tap', (p) => fireEvent.click(p)],
    ['Enter', (p) => fireEvent.keyDown(p, { key: 'Enter' })]
  ])('%s goes closer, picks and records nothing, and the pin that now holds its first place has the focus', (_, go) => {
    render(view(phone));
    const group = pins().find((p) => /zoom in/.test(p.title));
    group.focus();
    go(group);
    expect(map.getZoom()).toBe(14);
    expect(titles()).toEqual(['2 places, zoom in', 'Place 1', 'Place 2', 'Place 5']);
    expect(group.isConnected).toBe(false);
    expect(document.activeElement).toBe(pin('Place 1'));
    expect(picked).not.toHaveBeenCalled();
    expect(listed).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
    // One that is still a group after it keeps the focus.
    const other = pin('2 places, zoom in');
    other.focus();
    go(other);
    expect(map.getZoom()).toBe(16);
    expect(document.activeElement).toBe(other);
  });

  test('where it can go no closer, a phone lists its places and a computer\'s popup has them all', () => {
    const { unmount } = render(view(phone));
    act(() => map.closer());
    expect(titles()).toEqual(['2 places close together', 'Place 1', 'Place 2', 'Place 5']);
    fireEvent.click(pin('2 places close together'));
    expect(listed).toHaveBeenCalledWith([near[2], near[3]]);
    unmount();
    render(view());
    act(() => map.closer());
    const pair = pin('2 places close together');
    expect(pair.textContent).toContain('2 services close together');
    fireEvent.click(pair);
    expect(picked).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });

  test('the picked place has a pin of its own, and its group is one fewer', () => {
    const keeps = keep();
    const three = [...near, place(6, 'food', 39.0995)];
    const { rerender } = render(view({ ...phone, keep: keeps, resources: three }));
    expect(titles()).toContain('3 places, zoom in');
    rerender(view({ ...phone, keep: keeps, resources: three, selectedResource: three[1] }));
    expect(titles()).toEqual(['2 places, zoom in', '2 places, zoom in', 'Place 2', 'Place 5']);
    expect(pin('Place 2').className).toContain('marker-picked');
  });

  test('the same pins, in the same places, however the list is sorted', () => {
    const keeps = keep();
    const { rerender } = render(view({ keep: keeps }));
    const before = pins();
    rerender(view({ keep: keeps, resources: [...near].reverse() }));
    expect(new Set(pins())).toEqual(new Set(before));
    before.forEach((p) => expect(p.isConnected).toBe(true));
  });

  test('a name for pins of several addresses says no street', () => {
    expect(pinTitle([near[0], near[1]])).toBe('2 places close together');
  });
});
