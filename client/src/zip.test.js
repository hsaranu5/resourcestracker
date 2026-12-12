/**
 * A4b: a ZIP sent before the list has arrived waits for it; a ZIP the list
 * has no centre for is looked up in the table; the latest choice wins.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import { loadZipTable } from './zipTable';
import kcZips from './components/admin/kcZips.json';
import { buildZipCentroids, haversineMiles } from './lib';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));
jest.mock('./zipTable');

// A promise the test settles when it chooses.
const deferred = () => {
  let resolve; let reject;
  const promise = new Promise((ok, no) => { resolve = ok; reject = no; });
  return { promise, resolve, reject };
};

let list;      // the pending /api/resources request
let table;     // the pending table load
let tableLoads;

beforeEach(() => {
  localStorage.clear();
  list = deferred();
  axios.get.mockImplementation((url) => (
    /\/resources$/.test(url) ? list.promise.then((data) => ({ data })) : Promise.resolve({ data: { events: [], posts: [] } })
  ));
  tableLoads = 0;
  table = null;
  loadZipTable.mockImplementation(() => {
    tableLoads += 1;
    return table ? table.promise : Promise.resolve(kcZips);
  });
});

const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
const listArrives = async () => { list.resolve(fixture); await settle(); };
const submitZip = (container, zip) => {
  if (!container.querySelector('#zip-input')) fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
  fireEvent.change(container.querySelector('#zip-input'), { target: { value: zip } });
  fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
};
const bar = (container) => container.querySelector('.location-bar').textContent;
const firstDistance = (container) => container.querySelector('.resource-item .distance').textContent;

describe('a ZIP sent before the list has arrived', () => {
  test('64127 waits under "Checking 64127…" and becomes the origin when the list arrives', async () => {
    const { container } = render(<App />);
    submitZip(container, '64127');
    expect(bar(container)).toContain('Checking 64127…');
    expect(container.querySelector('#zip-input').value).toBe('64127');
    expect(bar(container)).not.toContain('No resources listed');
    await listArrives();
    expect(bar(container)).toContain('Distances from 64127');
    expect(container.textContent).not.toContain('No resources listed');
    expect(tableLoads).toBe(0);

    // The same ZIP sent after the list has loaded gives the same first distance.
    const waited = firstDistance(container);
    const again = render(<App />);
    await settle();
    submitZip(again.container, '64127');
    await settle();
    expect(firstDistance(again.container)).toBe(waited);
  });

  test('64102, which holds no mapped place, waits and then takes the table\'s centre', async () => {
    expect(buildZipCentroids(fixture)['64102']).toBeUndefined();
    const { container } = render(<App />);
    submitZip(container, '64102');
    expect(bar(container)).toContain('Checking 64102…');
    await listArrives();
    expect(bar(container)).toContain('Distances from 64102');
    expect(tableLoads).toBe(1);
    // Distances are from the table's centre: the nearest card is as far as the nearest mapped place is from it.
    const [lat, lng] = kcZips['64102'];
    const nearest = Math.min(...fixture.filter((r) => r.latitude != null)
      .map((r) => haversineMiles(lat, lng, r.latitude, r.longitude)));
    expect(firstDistance(container)).toBe(nearest < 0.1 ? '< 0.1 mi' : `${nearest.toFixed(1)} mi`);
  });

  test('with the list failing and nothing saved, the form shows the load error with Retry, and Retry applies the ZIP', async () => {
    const { container } = render(<App />);
    submitZip(container, '64127');
    list.reject(new Error('Network Error'));
    await settle();
    expect(bar(container)).toContain("Couldn't load the list of places.");
    expect(bar(container)).not.toContain('No resources listed');
    list = deferred();
    fireEvent.click(container.querySelector('.location-bar .location-link:not([type="button"]), .location-bar .location-error button'));
    await listArrives();
    expect(bar(container)).toContain('Distances from 64127');
  });
});

describe('with the list loaded', () => {
  const loaded = async () => {
    const view = render(<App />);
    await listArrives();
    return view.container;
  };

  test('64102 sets the origin at the table\'s centre and distances show', async () => {
    const container = await loaded();
    submitZip(container, '64102');
    await settle();
    expect(bar(container)).toContain('Distances from 64102');
    expect(firstDistance(container)).toMatch(/mi$/);
  });

  test('64127 has a centre of its own and asks for no table', async () => {
    const container = await loaded();
    expect(tableLoads).toBe(0);
    submitZip(container, '64127');
    await settle();
    expect(bar(container)).toContain('Distances from 64127');
    expect(tableLoads).toBe(0);
  });

  test('99999 is in neither: "No resources listed in 99999"', async () => {
    const container = await loaded();
    submitZip(container, '99999');
    await settle();
    expect(bar(container)).toContain('No resources listed in 99999 yet. Try a nearby ZIP, or go back to skip.');
    expect(bar(container)).not.toContain('Checking');
  });

  test('when the table can\'t be loaded: "Couldn\'t check 64102" with Retry, and Retry sets it', async () => {
    const container = await loaded();
    table = deferred();
    submitZip(container, '64102');
    expect(bar(container)).toContain('Checking 64102…');
    table.reject(new Error('Loading chunk kc-zips failed'));
    await settle();
    expect(bar(container)).toContain("Couldn't check 64102.");
    expect(bar(container)).not.toContain('No resources listed');
    expect(container.querySelector('#zip-input').value).toBe('64102');
    table = null;
    fireEvent.click(container.querySelector('.location-error button'));
    await settle();
    expect(bar(container)).toContain('Distances from 64102');
    expect(tableLoads).toBe(2);
  });
});

describe('A4c: a Retry that fails', () => {
  const failing = (stale) => {
    loadZipTable.mockImplementation((retry) => {
      tableLoads += 1;
      // What loadChunk rejects with: `stale` on a Retry that failed while online.
      return Promise.reject(Object.assign(new Error('chunk'), { stale: Boolean(retry) && stale }));
    });
  };
  const start = async (stale) => {
    const { container } = render(<App />);
    await listArrives();
    failing(stale);
    submitZip(container, '64102');
    await settle();
    expect(bar(container)).toContain("Couldn't check 64102.");
    fireEvent.click(container.querySelector('.location-error button'));
    await settle();
    return container;
  };

  test('while online: "This page is out of date." with Reload, and the page does not reload by itself', async () => {
    const container = await start(true);
    expect(bar(container)).toContain('This page is out of date.');
    expect(bar(container)).not.toContain("Couldn't check");
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(tableLoads).toBe(2);
    expect(container.querySelector('#zip-input').value).toBe('64102');
  });

  test('while offline: still "Couldn\'t check 64102" with Retry', async () => {
    const container = await start(false);
    expect(bar(container)).toContain("Couldn't check 64102.");
    expect(bar(container)).not.toContain('out of date');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  test('the second try is told it is a Retry', async () => {
    await start(true);
    expect(loadZipTable.mock.calls.map((c) => Boolean(c[0]))).toEqual([false, true]);
  });
});

describe('a waiting ZIP gives way to any later choice', () => {
  test('64127, then Back and Skip: when the list arrives the bar still reads "No distances"', async () => {
    const { container } = render(<App />);
    submitZip(container, '64127');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await listArrives();
    expect(bar(container)).toContain('No distances');
    expect(container.querySelector('.resource-item .distance')).toBeNull();
  });

  test('64102 waiting for the table, then Back and Skip: the table\'s answer changes nothing', async () => {
    const { container } = render(<App />);
    await listArrives();
    table = deferred();
    submitZip(container, '64102');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    table.resolve(kcZips);
    await settle();
    expect(bar(container)).toContain('No distances');
  });

  test('64127 then 64102, both before the list: it ends on 64102', async () => {
    const { container } = render(<App />);
    submitZip(container, '64127');
    submitZip(container, '64102');
    expect(bar(container)).toContain('Checking 64102…');
    await listArrives();
    expect(bar(container)).toContain('Distances from 64102');
  });

  test('64102 waiting for the table, then 64127: it ends on 64127 whenever the table answers', async () => {
    const { container } = render(<App />);
    await listArrives();
    table = deferred();
    submitZip(container, '64102');
    submitZip(container, '64127');
    await settle();
    expect(bar(container)).toContain('Distances from 64127');
    table.resolve(kcZips);
    await settle();
    expect(bar(container)).toContain('Distances from 64127');
  });

  test('a waiting ZIP gives way to "Use my location"', async () => {
    const real = navigator.geolocation;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (ok) => ok({ coords: { latitude: 38.8814, longitude: -94.8191, accuracy: 20 } }) }
    });
    const { container } = render(<App />);
    submitZip(container, '64127');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Use my location' })); });
    await listArrives();
    expect(bar(container)).toContain('Distances from you');
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: real });
  });
});
