/**
 * A2b: who a place is for, on the card, and honest words on places nobody has
 * confirmed: "Call first" only where there is a number to call.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { render } from '@testing-library/react';
import ResourceList from './components/ResourceList';
import ResourceDetail from './components/ResourceDetail';
import TakeawayView from './components/TakeawayView';
import MapView, { PopupResource } from './components/MapView';
import { eligibilityNote, confirmNote, isUnconfirmed, learnServices } from './lib';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));

const byId = (id) => fixture.find((r) => r.id === id);
beforeAll(() => learnServices(fixture));

const card = (resource) => render(
  <ResourceList resources={[resource]} onSelectResource={() => {}} onShowDetail={() => {}} showDistance={false} />
).container;
// A copy, with the sheet itself taken down: each keeps the focus inside itself
// (D2), so two at once, which the app never shows, would pull it back and forth.
const sheet = (resource) => {
  const view = render(<ResourceDetail resource={resource} onClose={() => {}} />);
  const read = view.container.cloneNode(true);
  view.unmount();
  return read;
};
// Taken down once read: each takeaway keeps focus inside itself, so two at
// once, which the app never shows, would pull it back and forth for ever.
const printout = (resource) => {
  const view = render(
    <TakeawayView resources={[resource]} crisisLines={[]} origin={{ kind: 'skipped' }} onBack={() => {}} ticked />
  );
  const list = view.container.querySelector('.takeaway-list');
  view.unmount();
  return list;
};
const popup = (resource) => render(<PopupResource resource={resource} />).container;

describe('eligibilityNote', () => {
  test('nothing for an empty field or one that only says everyone is welcome', () => {
    for (const text of [undefined, null, '', '  ', 'Open to all', 'open to all.', 'Anyone', 'All are welcome']) {
      expect(eligibilityNote({ eligibility: text })).toBe('');
    }
  });

  test('the text as written otherwise, however long', () => {
    expect(eligibilityNote({ eligibility: 'Women' })).toBe('Women');
    expect(eligibilityNote({ eligibility: ' Photo ID ' })).toBe('Photo ID');
    expect(eligibilityNote({ eligibility: 'Open to all; sign-up required' })).toBe('Open to all; sign-up required');
    expect(eligibilityNote({ eligibility: 'Anyone in crisis' })).toBe('Anyone in crisis');
    const long = 'Photo ID and proof of address. '.repeat(7).trim();
    expect(long.length).toBeGreaterThanOrEqual(200);
    expect(eligibilityNote({ eligibility: long })).toBe(long);
  });

  test('on the live list: 173 records say something, 46 of them only that all are welcome', () => {
    const filled = fixture.filter((r) => (r.eligibility || '').trim());
    expect(filled.length).toBe(173);
    expect(filled.filter((r) => !eligibilityNote(r)).length).toBe(46);
  });
});

describe('the line on the card', () => {
  test('"Photo ID" shows as written, with no "For:" and with words for a screen reader', () => {
    const photoId = fixture.find((r) => r.eligibility === 'Photo ID');
    const line = card(photoId).querySelector('.resource-item .eligibility');
    expect(line.querySelector('.eligibility-text').textContent).toBe('Photo ID');
    expect(line.querySelector('.visually-hidden').textContent).toBe("Who it's for or what to bring: ");
    expect(line.textContent).not.toMatch(/For:/);
    expect(line.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
  });

  test('it stands under the badge row, and is left out where everyone is welcome', () => {
    const women = fixture.find((r) => r.eligibility === 'Women only');
    const item = card(women).querySelector('.resource-item');
    const order = [...item.children].map((c) => c.className);
    expect(order.indexOf('eligibility')).toBe(order.indexOf('badge-row') + 1);
    const open = fixture.find((r) => r.eligibility === 'Open to all');
    expect(card(open).querySelector('.eligibility')).toBeNull();
  });
});

describe('places nobody has confirmed', () => {
  const noPhone = fixture.filter((r) => isUnconfirmed(r) && !(r.phone || '').trim());
  const stMarys = byId(110);

  test('the counts on the live list: 164 unconfirmed, 17 of them with no phone, two of those with a website', () => {
    expect(fixture.filter(isUnconfirmed).length).toBe(164);
    expect(noPhone.length).toBe(17);
    expect(noPhone.filter((r) => (r.website || '').trim()).map((r) => r.id)).toEqual([108, 109]);
    expect(confirmNote(byId(35))).toBeNull();
    expect(confirmNote({ name: 'No word either way' })).toBeNull();
  });

  test('"Can\'t call?" is in the sheet of an unconfirmed place with a phone, and not of a confirmed one', () => {
    const unconfirmed = byId(229);
    expect(unconfirmed.phone).toBeTruthy();
    const warn = sheet(unconfirmed).querySelector('.sheet-warn').textContent;
    expect(warn).toContain('Call before you travel.');
    expect(warn).toContain("Can't call? Ask library or shelter staff to call for you.");
    const confirmed = fixture.find((r) => !isUnconfirmed(r) && r.phone);
    const page = sheet(confirmed);
    expect(page.querySelector('.sheet-warn')).toBeNull();
    expect(page.textContent).not.toContain("Can't call?");
  });

  test('St. Mary\'s Food Kitchen (no phone, no website) reads "Not confirmed" and is never told to call', () => {
    expect(stMarys.name).toBe("St. Mary's Food Kitchen");
    const onCard = card(stMarys);
    expect(onCard.querySelector('.badge-warn').textContent.trim()).toBe('Not confirmed');
    const warn = sheet(stMarys).querySelector('.sheet-warn').textContent;
    expect(warn).toBe('Not confirmed. We have no phone number for this place. Ask library or shelter staff before you go.');
    const line = printout(stMarys).querySelector('.takeaway-warn').textContent;
    expect(line).toBe('Not confirmed with the provider.');
    for (const text of [onCard.textContent, onCard.innerHTML, warn, line]) expect(text).not.toMatch(/call first|call before/i);
  });

  test('id 109 is pointed to its website, and id 229, which has a phone, keeps "Call first"', () => {
    expect(sheet(byId(109)).querySelector('.sheet-warn').textContent)
      .toBe('Not confirmed. We have no phone number for this place. Check its website before you go.');
    expect(card(byId(229)).querySelector('.badge-warn').textContent.trim()).toBe('Call first');
    expect(printout(byId(229)).querySelector('.takeaway-warn').textContent).toBe('Not confirmed with the provider — call before going.');
  });

  test('the map popup reads the same: "Not confirmed" on St. Mary\'s, "Call first" where there is a number', () => {
    expect(popup(stMarys).querySelector('.popup-warn').textContent.trim()).toBe('Not confirmed');
    expect(popup(stMarys).textContent).not.toContain('Call first');
    expect(popup(byId(229)).querySelector('.popup-warn').textContent.trim()).toBe('Call first');
    expect(popup(byId(35)).querySelector('.popup-warn')).toBeNull();
  });

  test('two places that share a pin, one with a phone and one without: "Call first" on the first only', () => {
    const withPhone = { ...byId(229), latitude: 39.1, longitude: -94.57 };
    const without = { ...stMarys, latitude: 39.1, longitude: -94.57 };
    const { container } = render(
      <MapView resources={[withPhone, without]} userLocation={{ latitude: 39.1, longitude: -94.57 }} radiusMiles={10}
        origin={{ kind: 'unknown' }} keep={{ current: {} }} selectedResource={null} onResourceSelect={() => {}} theme="light" />
    );
    expect(container.textContent).toContain('2 services at this location');
    const bodies = [...container.querySelectorAll('.popup-body')];
    const said = bodies.map((b) => [b.querySelector('h3').textContent, b.querySelector('.popup-warn').textContent.trim()]);
    expect(said).toEqual([[withPhone.name, 'Call first'], [without.name, 'Not confirmed']]);
  });

  test('over the fixture, no unconfirmed record without a phone is told to call, on any surface', () => {
    for (const r of noPhone) {
      const texts = [card(r).textContent, sheet(r).querySelector('.sheet-badges').textContent,
        sheet(r).querySelector('.sheet-warn').textContent, popup(r).textContent,
        printout(r).querySelector('.takeaway-warn').textContent];
      for (const text of texts) {
        if (/call first|call before/i.test(text)) throw new Error(`${r.id} ${r.name}: "${text}"`);
      }
    }
  });

  test('"Call first" is written in lib.js only, and nothing tells anyone to go during the listed hours', () => {
    const found = [];
    const walk = (dir) => {
      for (const name of fs.readdirSync(dir)) {
        const file = path.join(dir, name);
        if (fs.statSync(file).isDirectory()) {
          // The admin screens describe the badge to staff, in their own words.
          if (name !== '__fixtures__' && name !== 'admin') walk(file);
        } else if (/\.(js|css)$/.test(name) && !/\.test\.js$/.test(name)) {
          const text = fs.readFileSync(file, 'utf8');
          if (text.includes('Call first')) found.push(path.relative(__dirname, file));
          expect([name, /go during the listed hours/i.test(text)]).toEqual([name, false]);
        }
      }
    };
    walk(__dirname);
    expect(found).toEqual(['lib.js']);
  });

  test('the two general lines no longer tell everyone to call', () => {
    const app = fs.readFileSync(path.join(__dirname, 'App.js'), 'utf8');
    expect(app).toContain('Times can change. Call ahead if a number is listed.');
    expect(printout(stMarys).parentElement.textContent).toContain('Hours change. If a number is listed, call before you travel.');
  });
});
