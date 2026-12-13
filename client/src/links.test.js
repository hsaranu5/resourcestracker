/**
 * A3c: one function builds every phone link, and the website is a link only
 * when it is a web address.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import ResourceList from './components/ResourceList';
import ResourceDetail from './components/ResourceDetail';
import CrisisStrip from './components/CrisisStrip';
import { telHref, websiteLink, learnServices } from './lib';
import { track } from './usage';
import fixture from './__fixtures__/resources.live.json';

jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));

const byId = (id) => fixture.find((r) => r.id === id);
beforeAll(() => learnServices(fixture));

describe('telHref', () => {
  test('an extension follows a pause, a note is left out, short numbers stay short', () => {
    expect(byId(178).phone).toBe('(816) 231-0227 ext. 101');
    expect(telHref(byId(178).phone)).toBe('tel:8162310227,101');
    expect(telHref(byId(169).phone)).toBe('tel:8168427425,2');
    expect(telHref(byId(202).phone)).toBe('tel:9134324141');
    expect(telHref('988')).toBe('tel:988');
    expect(telHref('211')).toBe('tel:211');
    expect(telHref('+1 (816) 555-0100 x12')).toBe('tel:+18165550100,12');
    expect(telHref('816.555.0100 extension 7')).toBe('tel:8165550100,7');
  });

  test('no number, no link', () => {
    for (const text of [undefined, null, '', 'Call the front desk', '(see website)']) expect(telHref(text)).toBeNull();
  });

  test('on the live list only ids 169, 178 and 202 dial anything but their digits', () => {
    const differ = fixture.filter((r) => r.phone && telHref(r.phone) !== `tel:${r.phone.replace(/[^\d+]/g, '')}`);
    expect(differ.map((r) => r.id).sort((a, b) => a - b)).toEqual([169, 178, 202]);
    for (const r of fixture) if (r.phone) expect(telHref(r.phone)).toMatch(/^tel:\+?\d+(,\d+)?$/);
  });

  test('the card, the sheet and the crisis strip all dial what telHref says', () => {
    const whatsoever = byId(178);
    const card = render(
      <ResourceList resources={[whatsoever]} onSelectResource={() => {}} onShowDetail={() => {}} showDistance={false} />
    ).container;
    expect(card.querySelector('a[href^="tel:"]').getAttribute('href')).toBe('tel:8162310227,101');
    expect(card.querySelector('a[href^="tel:"]').textContent).toContain('(816) 231-0227 ext. 101');
    const sheet = render(<ResourceDetail resource={byId(202)} onClose={() => {}} />).container;
    expect(sheet.querySelector('a[href^="tel:"]').getAttribute('href')).toBe('tel:9134324141');
    expect(sheet.querySelector('a[href^="tel:"]').textContent).toBe('Phone: (913) 432-4141 (option 2)');
    const strip = render(<CrisisStrip resources={fixture} />).container;
    const dialled = [...strip.querySelectorAll('a[href^="tel:"]')].map((a) => a.getAttribute('href'));
    expect(dialled).toContain('tel:988');
    expect(dialled).toContain('tel:211');
  });

  test('no other code builds a tel: link', () => {
    const found = [];
    const walk = (dir) => {
      for (const name of fs.readdirSync(dir)) {
        const file = path.join(dir, name);
        if (fs.statSync(file).isDirectory()) {
          if (name !== '__fixtures__') walk(file);
        } else if (/\.js$/.test(name) && !/\.test\.js$/.test(name) && fs.readFileSync(file, 'utf8').includes('tel:')) {
          found.push(path.relative(__dirname, file));
        }
      }
    };
    walk(__dirname);
    expect(found).toEqual(['lib.js']);
  });
});

describe('the website', () => {
  test('only http and https addresses become a link', () => {
    expect(websiteLink('https://www.veronicasvoice.org')).toEqual({ href: 'https://www.veronicasvoice.org/', host: 'veronicasvoice.org' });
    expect(websiteLink('http://example.org/path?x=1').href).toBe('http://example.org/path?x=1');
    // eslint-disable-next-line no-script-url
    for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,hi', 'veronicasvoice.org', '', null,
      undefined, 'https://', 'ftp://example.org']) {
      expect([bad, websiteLink(bad)]).toEqual([bad, null]);
    }
    // Every website on the live list is one we can link.
    const sites = fixture.filter((r) => (r.website || '').trim());
    expect(sites.length).toBe(97);
    for (const r of sites) expect(websiteLink(r.website)).not.toBeNull();
  });

  test('Veronica\'s Voice has a Website link that opens apart from the page, and a tap is recorded with its id', () => {
    const veronica = fixture.find((r) => r.name === "Veronica's Voice");
    const { getByRole } = render(<ResourceDetail resource={veronica} onClose={() => {}} />);
    const link = getByRole('link', { name: /^Website/ });
    expect(link.getAttribute('href')).toBe('https://www.veronicasvoice.org/');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.textContent).toBe('veronicasvoice.org');
    link.addEventListener('click', (e) => e.preventDefault());
    fireEvent.click(link);
    expect(track).toHaveBeenCalledWith('website', { label: String(veronica.id) });
  });

  test('a record with a javascript: website renders no link, and one with none renders no row', () => {
    // eslint-disable-next-line no-script-url
    const bad = { ...byId(35), website: 'javascript:alert(document.cookie)' };
    const sheet = render(<ResourceDetail resource={bad} onClose={() => {}} />).container;
    expect(sheet.innerHTML).not.toContain('javascript:');
    expect(sheet.querySelector('.website-pill')).toBeNull();
    const none = render(<ResourceDetail resource={{ ...byId(35), website: '' }} onClose={() => {}} />).container;
    expect(none.querySelector('.website-pill')).toBeNull();
  });
});
