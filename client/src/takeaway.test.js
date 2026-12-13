/**
 * A2: the list someone leaves with. Every tick goes along whatever the filters
 * show, an entry says what the place offers, and a name is not said twice.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import ResourceList from './components/ResourceList';
import ResourceDetail from './components/ResourceDetail';
import TakeawayView, { estimatePages } from './components/TakeawayView';
import { organizationLine, offersLine, learnServices } from './lib';
import fixture from './__fixtures__/resources.live.json';
import { showAll } from './testList';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));

const byId = (id) => fixture.find((r) => r.id === id);
beforeAll(() => learnServices(fixture));
beforeEach(() => {
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] }
  }));
});

const takeaway = (resources) => render(
  <TakeawayView resources={resources} crisisLines={[]} origin={{ kind: 'skipped' }} onBack={() => {}} ticked />
);
const entry = (container, n = 0) => container.querySelectorAll('.takeaway-list li')[n];

describe('every tick goes along', () => {
  const tick = (name) => fireEvent.click(within(showAll(document.body)).getByRole('checkbox', { name: `Add ${name} to the printed list` }));

  test('a Food place ticked before choosing Shelter is on the takeaway, and the button counts what the page lists', async () => {
    const { container } = render(<App />);
    await screen.findByText('267 found');
    const food = fixture.filter((r) => r.type === 'food').sort((a, b) => a.name.localeCompare(b.name))[0];
    const shelter = fixture.filter((r) => r.type === 'shelter').sort((a, b) => a.name.localeCompare(b.name))[0];
    tick(food.name);
    expect(screen.getByRole('checkbox', { name: `Added: ${food.name}, on the printed list` }).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Shelter' }));
    expect(screen.queryByRole('checkbox', { name: `Added: ${food.name}, on the printed list` })).toBeNull();
    tick(shelter.name);
    // A search that matches neither changes nothing either.
    fireEvent.change(container.querySelector('.search-input, input[type="search"], .search input'), { target: { value: 'zzzz' } });
    const button = container.querySelector('.takeaway-button');
    expect(button.textContent.trim()).toBe('Take 2 with me');
    fireEvent.click(button);
    const names = [...container.querySelectorAll('.takeaway-list li h2')].map((h) => h.textContent);
    expect(names).toEqual([food.name, shelter.name].sort((a, b) => a.localeCompare(b)));
    expect(container.querySelector('.takeaway-head').textContent).toContain('2 places');
  });

  test('a click on the word under the box ticks the place, and neither picks the card nor opens it', async () => {
    const { container } = render(<App />);
    await screen.findByText('267 found');
    const card = container.querySelector('.resource-item');
    fireEvent.click(card.querySelector('.card-tick-word'));
    expect(card.querySelector('.print-check').checked).toBe(true);
    expect(card.querySelector('.card-tick-word').textContent).toBe('Added');
    expect(container.querySelector('.resource-item.selected')).toBeNull();
    expect(document.querySelector('.sheet')).toBeNull();
    fireEvent.click(card.querySelector('.card-tick-word'));
    expect(card.querySelector('.print-check').checked).toBe(false);
    expect(card.querySelector('.card-tick-word').textContent).toBe('Add');
  });

  test('with nothing ticked the takeaway is what the list shows', async () => {
    const { container } = render(<App />);
    await screen.findByText('267 found');
    fireEvent.click(screen.getByRole('button', { name: 'Veterans' }));
    const shown = container.querySelectorAll('.resource-item').length;
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThanOrEqual(12);
    const button = container.querySelector('.takeaway-button');
    expect(button.textContent.trim()).toBe(`Take these ${shown} with me`);
    fireEvent.click(button);
    expect(container.querySelectorAll('.takeaway-list li').length).toBe(shown);
  });
});

describe('what the place offers', () => {
  test('an entry with services prints them, one without prints its category', () => {
    const pantry = byId(243);   // services: "Food Pantry"
    const noServices = byId(267);
    expect(noServices.services || '').toBe('');
    expect(offersLine(pantry)).toBe('Food Pantry');
    expect(offersLine(noServices)).toBe('Youth');
    expect(offersLine({ type: 'food', services: 'Hot meals; Showers ;; Laundry' })).toBe('Hot meals, Showers, Laundry');
    const { container } = takeaway([pantry, noServices]);
    expect(entry(container, 0).querySelector('.takeaway-offers').textContent).toBe('Food Pantry');
    expect(entry(container, 1).querySelector('.takeaway-offers').textContent).toBe('Youth');
  });

  test('every record of the fixture gets a line', () => {
    for (const r of fixture) expect(offersLine(r)).toMatch(/\S/);
    expect(fixture.filter((r) => (r.services || '').trim()).length).toBe(241);
  });
});

describe('a name is not said twice', () => {
  const same = byId(266);     // organization equal to the name
  const begins = byId(256);   // "Mother's Refuge Transitional Living Program" by "Mother's Refuge"
  const other = byId(263);    // "KC Public Library - Career Resources" by "Kansas City Public Library"

  test('the rule', () => {
    expect(same.organization).toBe(same.name);
    expect(organizationLine(same)).toBe('');
    expect(organizationLine(begins)).toBe('');
    expect(organizationLine(other)).toBe('Kansas City Public Library');
    expect(organizationLine({ name: 'Hope Faith', organization: '  hope faith ' })).toBe('');
    expect(organizationLine({ name: 'Hope Faith' })).toBe('');
    // Counted on the live list of 2026-12-12.
    const equal = fixture.filter((r) => r.organization.trim().toLowerCase() === r.name.trim().toLowerCase());
    const shown = fixture.filter((r) => organizationLine(r));
    expect([equal.length, fixture.length - shown.length - equal.length, shown.length]).toEqual([123, 89, 55]);
  });

  const count = (container, text) => container.textContent.split(text).length - 1;

  test('in the printout', () => {
    const { container } = takeaway([same, begins, other]);
    expect(count(entry(container, 0), same.name)).toBe(1);
    expect(entry(container, 0).querySelector('.takeaway-org')).toBeNull();
    expect(entry(container, 1).querySelector('.takeaway-org')).toBeNull();
    expect(entry(container, 2).querySelector('.takeaway-org').textContent).toBe('Kansas City Public Library');
  });

  test('on the card', () => {
    const { container } = render(
      <ResourceList resources={[same, begins, other]} onSelectResource={() => {}} onShowDetail={() => {}} showDistance={false} />
    );
    const cards = container.querySelectorAll('.resource-item');
    expect(count(cards[0].querySelector('.resource-titles'), same.name)).toBe(1);
    expect(cards[0].querySelector('.organization')).toBeNull();
    expect(cards[1].querySelector('.organization')).toBeNull();
    expect(cards[2].querySelector('.organization').textContent).toBe('Kansas City Public Library');
  });

  test('in the detail sheet', () => {
    for (const [resource, line] of [[same, null], [begins, null], [other, 'Kansas City Public Library']]) {
      const { container, unmount } = render(<ResourceDetail resource={resource} onClose={() => {}} />);
      const header = container.querySelector('.sheet-header');
      expect(within(header).getByRole('heading').textContent).toBe(resource.name);
      const org = header.querySelector('.organization');
      expect(org ? org.textContent : null).toBe(line);
      unmount();
    }
  });
});

describe('the page count', () => {
  const byName = [...fixture].sort((x, y) => x.name.localeCompare(y.name));

  test('one place is one page, five are two, twelve are four (measured with page.pdf, e2e/checks/a2.py)', () => {
    expect([0, 1, 5, 12].map((n) => estimatePages(byName.slice(0, n)))).toEqual([1, 1, 2, 4]);
    for (let n = 1; n < byName.length; n += 1) {
      expect(estimatePages(byName.slice(0, n + 1))).toBeGreaterThanOrEqual(estimatePages(byName.slice(0, n)));
    }
  });

  test('long texts take more paper than short ones (C3)', () => {
    const short = Array.from({ length: 12 }, () => ({ name: 'A pantry', type: 'food', address: '1 Main St', phone: '816-555-0100' }));
    const long = short.map((r) => ({ ...r, hours: 'Mon-Fri 9am-5pm, call for holidays. '.repeat(12) }));
    expect(estimatePages(long)).toBeGreaterThan(estimatePages(short));
  });

  test('the header of one place says "about 1 page"', () => {
    const { container } = takeaway([byId(35)]);
    expect(container.querySelector('.takeaway-pages').textContent).toContain('about 1 page');
    expect(container.querySelector('.takeaway-pages').textContent).not.toContain('pages');
  });
});

describe('over the page, which stays beneath it (C3)', () => {
  const open = async () => {
    const view = render(<App />);
    await screen.findByText('267 found');
    const { container } = view;
    fireEvent.click(container.querySelectorAll('.print-check')[0]);
    fireEvent.click(container.querySelectorAll('.print-check')[1]);
    const list = container.querySelector('.find-column');
    const button = container.querySelector('.takeaway-button');
    list.scrollTop = 700;
    fireEvent.click(button);
    return { container, list, button };
  };
  const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement, { key: 'Tab', shiftKey });

  test('the same list is there after it, at its place, and focus is back on the button', async () => {
    const { container, list, button } = await open();
    const beneath = container.querySelector('.App');
    expect(container.querySelector('.find-column')).toBe(list);
    expect(beneath.getAttribute('aria-hidden')).toBe('true');
    expect(beneath.hasAttribute('inert')).toBe(true);
    expect(document.activeElement.textContent).toBe('CheckpointKC');
    list.scrollTop = 0; // what a browser may do to a list that printing hid
    fireEvent.click(screen.getByRole('button', { name: /Back to the list/ }));
    await waitFor(() => expect(container.querySelector('.takeaway')).toBeNull());
    expect(container.querySelector('.find-column')).toBe(list);
    expect(list.scrollTop).toBe(700);
    expect(document.activeElement).toBe(button);
    expect(beneath.hasAttribute('aria-hidden')).toBe(false);
    expect(beneath.hasAttribute('inert')).toBe(false);
  });

  test('Tab goes round inside it, and focus that lands beneath comes back', async () => {
    const { container, button } = await open();
    const box = container.querySelector('.takeaway');
    const stops = box.querySelectorAll('button');
    tab(); // from the heading: nothing but text after it
    expect(document.activeElement).toBe(stops[0]);
    tab(true);
    expect(document.activeElement).toBe(stops[stops.length - 1]);
    tab();
    expect(document.activeElement).toBe(stops[0]);
    button.focus();
    expect(box.contains(document.activeElement)).toBe(true);
  });

  test('Escape closes it; "Print all anyway" moves focus to the list\'s heading', async () => {
    const { container } = render(<App />);
    await screen.findByText('267 found');
    fireEvent.click(container.querySelector('.takeaway-button'));
    expect(document.activeElement.textContent).toBe('That would print everything');
    fireEvent.click(screen.getByRole('button', { name: /Print all 267 anyway/ }));
    expect(document.activeElement.textContent).toBe('CheckpointKC');
    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    await waitFor(() => expect(container.querySelector('.takeaway')).toBeNull());
  });
});
