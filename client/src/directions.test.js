/**
 * A3: Directions only where there is somewhere to go, by bus, and one rule
 * for what counts as a findable address.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import ResourceList from './components/ResourceList';
import ResourceDetail from './components/ResourceDetail';
import TakeawayView from './components/TakeawayView';
import EventsList from './components/EventsList';
import { PopupResource } from './components/MapView';
import { isFindable, googleMapsUrl, addressesInHours, buildZipCentroids, learnServices } from './lib';
import fixture from './__fixtures__/resources.live.json';
import { showAll } from './testList';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));

const byId = (id) => fixture.find((r) => r.id === id);
const byName = (name) => fixture.find((r) => r.name === name);
beforeAll(() => learnServices(fixture));

const list = (resources, props = {}) => render(
  <ResourceList resources={resources} onSelectResource={() => {}} onShowDetail={() => {}} showDistance={false} {...props} />
).container;
// A copy, with the sheet itself taken down: each keeps the focus inside itself
// (D2), so two at once, which the app never shows, would pull it back and forth.
const sheet = (resource) => {
  const view = render(<ResourceDetail resource={resource} onClose={() => {}} />);
  const read = view.container.cloneNode(true);
  view.unmount();
  return read;
};
const popup = (resource) => render(<PopupResource resource={resource} />).container;
const printout = (resource) => render(
  <TakeawayView resources={[resource]} crisisLines={[]} origin={{ kind: 'skipped' }} onBack={() => {}} ticked />
).container;
const mapLinks = (container) => [...container.querySelectorAll('a[href*="google.com/maps"]')];

describe('the address rule', () => {
  test('coordinates, a street number or an intersection', () => {
    expect(isFindable({ latitude: 39.1, longitude: -94.5, address: 'Call for location' })).toBe(true);
    expect(isFindable({ address: '407 S Claiborne Road' })).toBe(true);
    expect(isFindable({ address: '2301 Holmes Street, 5th Floor' })).toBe(true);
    expect(isFindable({ address: 'Independence Ave & Monroe Ave' })).toBe(true);
    expect(isFindable({ address: '39th and Troost' })).toBe(true);
    for (const address of ['Confidential - call hotline', 'Call for location', 'Phone only', 'Text 4HELP', '', undefined,
      'Kansas City', 'Phone and text only', 'Call for location and hours']) {
      expect([address, isFindable({ address, city: 'Kansas City', state: 'MO' })]).toEqual([address, false]);
    }
  });

  test('on the live list: 214 mapped, five more with a findable address, 48 reached by phone', () => {
    const mapped = fixture.filter((r) => r.latitude != null && r.longitude != null);
    const unmapped = fixture.filter((r) => r.latitude == null || r.longitude == null);
    expect(mapped.length).toBe(214);
    expect(unmapped.filter(isFindable).map((r) => r.name).sort()).toEqual([
      'Food Not Bombs', 'Health Partnership Clinic - Olathe', 'Hope Chapel Food Pantry', 'New Hope Food Pantry',
      'University Health LGBTQ Specialty Clinic'
    ]);
    expect(unmapped.filter((r) => !isFindable(r)).length).toBe(48);
  });
});

describe('Directions', () => {
  test('every link asks for the bus route, and no place without a findable address gets one', () => {
    for (const r of fixture) {
      const url = googleMapsUrl(r);
      if (isFindable(r)) expect(url).toContain('travelmode=transit');
      else expect([r.name, url]).toEqual([r.name, null]);
    }
    const container = showAll(list(fixture));
    const links = mapLinks(container);
    expect(links.length).toBe(fixture.filter(isFindable).length - 1); // Divine Mercy has two addresses
    for (const a of links) expect(a.getAttribute('href')).toContain('travelmode=transit');
  });

  test('Hope House, whose address is confidential, has no map link on its card, sheet, popup or printout', () => {
    const hopeHouse = byName('Hope House');
    expect(hopeHouse.address).toBe('Confidential - call hotline');
    for (const container of [list([hopeHouse]), sheet(hopeHouse), popup(hopeHouse), printout(hopeHouse)]) {
      expect(container.innerHTML).not.toContain('google.com/maps');
    }
  });

  test('over the fixture, no record without a findable address renders a map link anywhere', () => {
    for (const r of fixture.filter((x) => !isFindable(x))) {
      for (const container of [sheet(r), popup(r)]) {
        if (container.innerHTML.includes('google.com/maps')) throw new Error(`${r.id} ${r.name} has a map link`);
      }
    }
    expect(list(fixture.filter((x) => !isFindable(x))).innerHTML).not.toContain('google.com/maps');
  });

  test('Food Not Bombs has Directions to its corner', () => {
    const fnb = byId(125);
    expect(fnb.latitude).toBeNull();
    const [link] = mapLinks(list([fnb]));
    expect(decodeURIComponent(link.getAttribute('href'))).toContain('destination=Independence Ave & Monroe Ave, Kansas City, MO');
    expect(link.textContent).toContain('Directions');
  });

  test('the sheet of a place with Directions says the bus costs money, with a link; Hope House\'s does not', () => {
    const fare = sheet(byId(35)).querySelector('.sheet-fare');
    expect(fare.textContent).toBe('KC buses are no longer fare-free. Fares: ridekc.org/fares');
    expect(fare.querySelector('a').getAttribute('href')).toBe('https://ridekc.org/fares');
    expect(fare.querySelector('a').getAttribute('rel')).toBe('noopener noreferrer');
    expect(sheet(byName('Hope House')).querySelector('.sheet-fare')).toBeNull();
    // The card stays without it.
    expect(list([byId(35)]).textContent).not.toContain('fare-free');
  });
});

describe('hours that name a second address', () => {
  const divineMercy = byId(192);

  test('Divine Mercy is the only record of the list with two', () => {
    expect(fixture.filter((r) => addressesInHours(r)).map((r) => r.id)).toEqual([192]);
    expect(addressesInHours(divineMercy).map((a) => [a.when, a.address])).toEqual([
      ['2nd Thu 1:00pm', '555 W Main Street'], ['3rd Sat 12:00pm', '1200 Energy Center Dr']
    ]);
    expect(addressesInHours({ hours: 'Mon 9:00am-5:00pm (at the side door)', address: '1 Main St' })).toBeNull();
  });

  test('its card and popup say "Two addresses: see details", which opens the sheet, and have no Directions link', () => {
    const opened = [];
    const container = list([divineMercy], { onShowDetail: (r) => opened.push(r.id) });
    expect(mapLinks(container)).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Two addresses: see details' }));
    expect(opened).toEqual([192]);

    const shown = [];
    const inPopup = render(<PopupResource resource={divineMercy} onShowDetail={(r) => shown.push(r.id)} />).container;
    expect(mapLinks(inPopup)).toEqual([]);
    fireEvent.click(inPopup.querySelector('.popup-two'));
    expect(shown).toEqual([192]);
  });

  test('its sheet has a link for each address, the second with no coordinates in it', () => {
    const links = mapLinks(sheet(divineMercy));
    expect(links.map((a) => a.textContent.trim())).toEqual([
      '2nd Thu 1:00pm · 555 W Main Street', '3rd Sat 12:00pm · 1200 Energy Center Dr'
    ]);
    const second = decodeURIComponent(links[1].getAttribute('href'));
    expect(second).toContain('destination=1200 Energy Center Dr, Gardner, KS');
    expect(second).not.toContain(String(divineMercy.latitude));
    expect(second).toContain('travelmode=transit');
    expect(links[0].getAttribute('href')).toContain(`${divineMercy.latitude},${divineMercy.longitude}`);
  });
});

describe('walk-in places we have no coordinates for', () => {
  test('New Hope Food Pantry has no "Phone only" badge, sits outside the phone-only group and has Directions', () => {
    const newHope = byName('New Hope Food Pantry');
    const hotline = byName('Hope House');
    const container = list([hotline, newHope, byId(35)]);
    const head = container.querySelector('.list-group-head');
    expect(head.textContent).toContain('(1)');
    const names = (nodes) => nodes.map((c) => c.querySelector('h3').textContent);
    const all = [...container.querySelectorAll('.resource-item')];
    const before = all.filter((c) => c.compareDocumentPosition(head) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(names(before)).toEqual(['New Hope Food Pantry', 'Swope Health']);
    const card = all.find((c) => c.querySelector('h3').textContent === 'New Hope Food Pantry');
    expect(card.querySelector('.badge-phone')).toBeNull();
    expect(mapLinks(card).length).toBe(1);
    expect(all.find((c) => c.querySelector('h3').textContent === 'Hope House').querySelector('.badge-phone')).not.toBeNull();
  });
});

describe('events', () => {
  const event = (id, title, more) => ({
    id, title, organization: 'Test Org', category: 'food', description: '', status: 'scheduled',
    startsAt: new Date(Date.now() + 3600000).toISOString(), endsAt: null, ...more
  });

  test('an event with coordinates gets Directions by bus; one with only a city gets none', async () => {
    axios.get.mockImplementation(() => Promise.resolve({
      data: {
        events: [
          event('a', 'Mapped meal', { latitude: 39.1, longitude: -94.57, address: '1 Main St', city: 'Kansas City', state: 'MO' }),
          event('b', 'Somewhere in town', { latitude: null, longitude: null, address: '', city: 'Kansas City', state: 'MO' })
        ]
      }
    }));
    const { container } = render(<EventsList userLocation={{ latitude: 39.0997, longitude: -94.5786 }} />);
    await screen.findByText('Mapped meal');
    const cards = [...container.querySelectorAll('.event-card')];
    const links = cards.map((c) => mapLinks(c).map((a) => a.getAttribute('href')));
    expect(links[0]).toEqual(['https://www.google.com/maps/dir/?api=1&destination=39.1,-94.57&travelmode=transit']);
    expect(links[1]).toEqual([]);
  });
});

describe('the radius, for a place known only by its ZIP', () => {
  const OLATHE = ['Health Partnership Clinic - Olathe', 'Hope Chapel Food Pantry', 'New Hope Food Pantry'];
  const centre = buildZipCentroids(fixture)['66062'];
  const MILE_LAT = 1 / 69.0;

  beforeEach(() => {
    axios.get.mockImplementation((url) => Promise.resolve({
      data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] }
    }));
  });

  const names = (container) => [...showAll(container).querySelectorAll('.resource-item h3')].map((h) => h.textContent);
  const found = (container) => Number(/(\d+) found/.exec(container.querySelector('.found-count').textContent)[1]);

  const withZip = async (zip) => {
    const view = render(<App />);
    await screen.findByText('267 found');
    fireEvent.click(screen.getByRole('button', { name: 'Enter a ZIP' }));
    fireEvent.change(view.container.querySelector('#zip-input'), { target: { value: zip } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this ZIP' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'How far to look' }), { target: { value: '1' } });
    return view.container;
  };

  const withDevice = async (latitude, longitude) => {
    const original = navigator.geolocation;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (ok) => ok({ coords: { latitude, longitude, accuracy: 20 } }) }
    });
    const view = render(<App />);
    await screen.findByText('267 found');
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Use my location' })); });
    fireEvent.change(screen.getByRole('combobox', { name: 'How far to look' }), { target: { value: '1' } });
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: original });
    return view.container;
  };

  test('the three Olathe places are ids 196, 203 and 223, all in 66062', () => {
    expect(OLATHE.map((n) => byName(n).id).sort()).toEqual([196, 203, 223]);
    for (const n of OLATHE) expect(byName(n).zip_code).toBe('66062');
    expect(centre).toBeTruthy();
  });

  test('from ZIP 64127 with 1 mile, none of them is in the list or the count', async () => {
    const container = await withZip('64127');
    const shown = names(container);
    for (const n of OLATHE) expect(shown).not.toContain(n);
    expect(found(container)).toBe(shown.length);
  });

  test('from ZIP 66062 with 1 mile all three are in the list, saying the distance is not known', async () => {
    const container = await withZip('66062');
    const check = () => {
      const cards = [...container.querySelectorAll('.resource-list > .resource-item')];
      const main = cards.filter((c) => !c.querySelector('.badge-phone'));
      const lastWithMiles = Math.max(-1, ...main.map((c, i) => (/\d mi$/.test((c.querySelector('.distance') || {}).textContent || '') ? i : -1)));
      for (const n of OLATHE) {
        const index = main.findIndex((c) => c.querySelector('h3').textContent === n);
        // After every place with a distance.
        expect([n, index > lastWithMiles]).toEqual([n, true]);
        expect(main[index].querySelector('.distance').textContent).toBe('In 66062 · distance not known');
        expect(main[index].textContent).not.toMatch(/\d+(\.\d+)?\s?mi\b/);
      }
      expect(found(container)).toBe(names(container).length);
      return lastWithMiles;
    };
    // No mapped place lies within a mile of that ZIP's centre (the nearest is 1.3 miles off),
    // so the three stand alone above the phone lines.
    expect(check()).toBe(-1);
    // At 3 miles there are places with a distance, and the three come after the last of them.
    fireEvent.change(screen.getByRole('combobox', { name: 'How far to look' }), { target: { value: '3' } });
    expect(check()).toBeGreaterThanOrEqual(3);
  });

  test('from a device 3.5 miles from that ZIP\'s centre they still show, from 4.5 miles they do not', async () => {
    const near = await withDevice(centre.latitude + 3.5 * MILE_LAT, centre.longitude);
    for (const n of OLATHE) expect(names(near)).toContain(n);
    document.body.innerHTML = '';
    const far = await withDevice(centre.latitude + 4.5 * MILE_LAT, centre.longitude);
    for (const n of OLATHE) expect(names(far)).not.toContain(n);
  });
});
