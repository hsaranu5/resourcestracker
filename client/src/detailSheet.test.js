/**
 * D2: a place's details are a dialog over the page, with at most one filled
 * action. What a browser does with the focus and the scrolling is in
 * e2e/checks/d2.py; here the rules, over the whole live list.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import ResourceDetail from './components/ResourceDetail';
import { addressesInHours, googleMapsUrl, learnServices, telHref } from './lib';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');
jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const asPhone = () => jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
afterEach(() => jest.restoreAllMocks());
beforeAll(() => learnServices(fixture));

const byName = (name) => fixture.find((r) => r.name === name);
const lifeline = fixture.find((r) => r.phone === '988');
const DIVINE_MERCY = fixture.find((r) => r.id === 192);

const filled = (box) => [...box.querySelectorAll('.sheet-action-main')].map((a) => a.textContent.trim());
const actions = (box) => [...box.querySelectorAll('.sheet-action')].map((a) => a.textContent.trim());
const number = (box) => { const n = box.querySelector('.sheet-number'); return n && n.textContent; };

/** Each place's sheet in turn, one at a time: two would fight over the focus. */
const eachSheet = (read) => {
  for (const r of fixture) {
    const { container, unmount } = render(<ResourceDetail resource={r} onClose={() => {}} />);
    read(r, container);
    unmount();
  }
};

describe('the actions', () => {
  test('on a phone Call is the filled one, then Directions; neither when there is neither', () => {
    asPhone();
    eachSheet((r, box) => {
      const want = telHref(r.phone) ? [`Call ${r.phone}`]
        : googleMapsUrl(r) && !addressesInHours(r) ? ['Directions'] : [];
      expect([r.name, filled(box)]).toEqual([r.name, want]);
      expect([r.name, number(box)]).toEqual([r.name, null]);
    });
  });

  test('on a computer Directions is the filled one, and the number is large text', () => {
    eachSheet((r, box) => {
      const want = googleMapsUrl(r) && !addressesInHours(r) ? ['Directions'] : [];
      expect([r.name, filled(box)]).toEqual([r.name, want]);
      expect([r.name, number(box)]).toEqual([r.name, telHref(r.phone) ? `Phone: ${r.phone}` : null]);
    });
  });

  test('the 988 Lifeline on a computer has its number and no action', () => {
    const { container } = render(<ResourceDetail resource={lifeline} onClose={() => {}} />);
    expect(actions(container)).toEqual([]);
    expect(number(container)).toBe('Phone: 988');
  });

  test('two addresses are two links, neither filled', () => {
    const { container } = render(<ResourceDetail resource={DIVINE_MERCY} onClose={() => {}} />);
    expect(actions(container).length).toBe(2);
    expect(filled(container)).toEqual([]);
  });

  test('a number is said once, and one that cannot be dialled is still shown', () => {
    const place = byName('Swope Health West');
    const { container, unmount } = render(<ResourceDetail resource={place} onClose={() => {}} />);
    expect(container.textContent.split(place.phone).length - 1).toBe(1);
    unmount();
    const odd = render(<ResourceDetail resource={{ ...place, phone: 'See website' }} onClose={() => {}} />).container;
    expect(odd.querySelector('.sheet-number')).toBeNull();
    expect(odd.querySelector('.detail-rows').textContent).toContain('See website');
  });
});

describe('"Add to my list"', () => {
  test('is a ticked or unticked box that hands over the id, and is gone for a place that has left the list', () => {
    const place = fixture[0];
    const toggle = jest.fn();
    const props = { resource: place, onClose: () => {}, onToggleListed: toggle };
    const { rerender } = render(<ResourceDetail {...props} listed={false} />);
    const box = () => screen.queryByRole('checkbox', { name: 'Add to my list' });
    expect(box()).not.toBeChecked();
    fireEvent.click(box());
    expect(toggle).toHaveBeenCalledWith(place.id);
    rerender(<ResourceDetail {...props} listed />);
    expect(box()).toBeChecked();
    rerender(<ResourceDetail {...props} listed={null} />);
    expect(box()).toBeNull();
  });
});

describe('the dialog', () => {
  const start = async () => {
    axios.get.mockImplementation((url) => Promise.resolve({ data: url.includes('/resources') ? fixture : [] }));
    const { container } = render(<App />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    return container;
  };
  const detailsOf = (container, n) => [...container.querySelectorAll('.resource-item')[n].querySelectorAll('button')]
    .find((b) => b.textContent.trim() === 'Details');
  const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

  test('is named after the place and starts on its name; the page beneath is out of reach until it closes', async () => {
    const container = await start();
    const name = container.querySelector('.resource-item h3').textContent;
    const page = container.querySelector('.App');
    fireEvent.click(detailsOf(container, 0));
    const dialog = screen.getByRole('dialog', { name });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.activeElement).toBe(within(dialog).getByRole('heading', { name }));
    expect(page).toHaveAttribute('aria-hidden', 'true');
    expect(page).toHaveAttribute('inert');
    expect(page.contains(dialog)).toBe(false);
    fireEvent.keyDown(document, { key: 'Escape' });
    await gone();
    expect(page).not.toHaveAttribute('aria-hidden');
    expect(page).not.toHaveAttribute('inert');
  });

  test('gives the focus back to the button that opened it, by Done and by Escape', async () => {
    const container = await start();
    for (const [n, close] of [
      [3, () => fireEvent.click(screen.getByRole('button', { name: 'Done' }))],
      [5, () => fireEvent.keyDown(document, { key: 'Escape' })]
    ]) {
      const button = detailsOf(container, n);
      fireEvent.click(button);
      expect(document.activeElement).not.toBe(button);
      close();
      await gone();
      expect(document.activeElement).toBe(button);
    }
  });

  test('its tick is the card\'s own, and counts in "Take"', async () => {
    const container = await start();
    const onCard = () => container.querySelectorAll('.resource-item')[1].querySelector('.print-check');
    const take = () => container.querySelector('.takeaway-button').textContent.trim();
    fireEvent.click(detailsOf(container, 1));
    const box = screen.getByRole('checkbox', { name: 'Add to my list' });
    fireEvent.click(box);
    expect(onCard()).toBeChecked();
    expect(take()).toMatch(/^Take 1\b/);
    fireEvent.click(box);
    expect(onCard()).not.toBeChecked();
    expect(take()).not.toMatch(/\d/);
  });
});
