/**
 * A5: the takeaway as text. What it says, who is offered it, and what happens
 * when the browser won't write to its clipboard.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import TakeawayView from './components/TakeawayView';
import { takeawayText } from './takeawayText';
import { learnServices, TRANSIT_NOTICE } from './lib';
import { crisisLines } from './crisis';
import { track } from './usage';
import fixture from './__fixtures__/resources.live.json';

jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));

const byId = (id) => fixture.find((r) => r.id === id);
const MONDAY = new Date('2026-12-14T16:00:00Z');
const lines = crisisLines(fixture);
const text = (...places) => takeawayText(places, lines, MONDAY);
// A place's own lines: the block that starts with its name.
const block = (whole, name) => whole.split('\n\n').find((b) => b.split('\n')[0] === name);

beforeAll(() => learnServices(fixture));

describe('takeawayText', () => {
  test('two places, the crisis lines and the fare notice, and no open or closed', () => {
    const open = byId(250);
    const clinic = byId(229);
    const whole = text(open, clinic);
    for (const place of [open, clinic]) {
      const own = block(whole, place.name);
      expect(own).toContain(place.phone);
      expect(own).toContain(place.address);
      expect(own).toContain(`Hours: ${place.hours}`);
    }
    expect(whole).toContain('2 places · Monday, December 14, 2026');
    expect(whole).toMatch(/^988 \(call or text\): 988 Suicide & Crisis Lifeline · 24\/7$/m);
    expect(whole).toContain('Text SAFE and your location (city, state, or ZIP) to 4HELP (44357)');
    expect(whole).toContain(TRANSIT_NOTICE);
    expect(whole).toContain('Hours change. If a number is listed, call before you travel.');
    expect(whole).not.toMatch(/open now|closed/i);
    expect(whole).not.toMatch(/undefined|null|\n{3}/);
  });

  test('who it is for shows where the card shows it, and not for "Open to all"', () => {
    const whole = text(byId(229), byId(110));
    expect(block(whole, byId(229).name)).toContain("Who it's for or what to bring: All patients; sliding fee scale.");
    expect(block(whole, byId(110).name)).not.toContain("Who it's for");
  });

  test('no phone, no website: staff to ask, and nothing that says to call', () => {
    const own = block(text(byId(110)), "St. Mary's Food Kitchen");
    expect(own).toContain('Not confirmed');
    expect(own).toContain('Ask library or shelter staff before you go.');
    expect(own).not.toMatch(/call/i);
  });

  test('no phone but a website: its name, and the hours less "call to confirm"', () => {
    const own = block(text(byId(109)), 'Avenue of Life');
    expect(own).toContain('Website: avenueoflife.org');
    expect(own).toContain('Check its website before you go.');
    expect(own).toMatch(/^Hours: Walk-in$/m);
  });

  test('a phone and unconfirmed: call before going', () => {
    expect(block(text(byId(229)), byId(229).name)).toContain('call before going');
  });

  test('over the whole list, no place without a phone tells anyone to call it', () => {
    const silent = fixture.filter((r) => !(r.phone || '').trim() && r.type !== 'crisis');
    expect(silent.length).toBeGreaterThan(15);
    for (const place of silent) expect(block(text(place), place.name)).not.toMatch(/\bcall\b/i);
  });
});

describe('"Copy as text"', () => {
  const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
  const agent = window.navigator.userAgent;
  const set = (name, value) => Object.defineProperty(window.navigator, name, { value, configurable: true });
  beforeEach(() => { track.mockClear(); set('userAgent', PHONE); });
  afterEach(() => { set('userAgent', agent); set('clipboard', undefined); });

  const places = [byId(250), byId(229)];
  const show = (resources = places, ticked = true) => render(
    <TakeawayView resources={resources} crisisLines={lines} origin={{ kind: 'skipped' }} onBack={() => {}} ticked={ticked} />
  );
  const press = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy as text' })); });

  test('writes the text, says so, and counts as a copy', async () => {
    const writeText = jest.fn(() => Promise.resolve());
    set('clipboard', { writeText });
    show();
    expect(screen.getByRole('status').textContent).toBe('');
    await press();
    expect(writeText).toHaveBeenCalledTimes(1);
    for (const place of places) expect(writeText.mock.calls[0][0]).toContain(place.name);
    expect(screen.getByRole('status').textContent).toBe('Copied. Paste it into a text or a note.');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(track.mock.calls).toEqual([['copy', { n: 2 }]]);
  });

  test.each([
    ['missing', undefined],
    ['refused', { writeText: () => Promise.reject(new Error('NotAllowedError')) }]
  ])('a clipboard that is %s: the same text in a selected read-only box', async (_, clipboard) => {
    set('clipboard', clipboard);
    show();
    await press();
    const box = screen.getByLabelText('Press and hold to copy');
    expect(box.readOnly).toBe(true);
    expect(box.value).toContain(places[0].name);
    expect(box.value).toContain(places[1].name);
    expect([box.selectionStart, box.selectionEnd]).toEqual([0, box.value.length]);
    expect(document.activeElement).toBe(box);
    expect(screen.getByRole('status').textContent).toBe('');
    // Not copied yet: it counts when the visitor copies it.
    expect(track).not.toHaveBeenCalled();
    fireEvent.copy(box);
    expect(track.mock.calls).toEqual([['copy', { n: 2 }]]);
  });

  test('the long-list warning is for paper: the copy is offered there too', async () => {
    const writeText = jest.fn(() => Promise.resolve());
    set('clipboard', { writeText });
    show(fixture.slice(0, 40), false);
    expect(screen.getByText('That would print everything')).toBeInTheDocument();
    await press();
    expect(writeText.mock.calls[0][0]).toContain('40 places');
  });

  test('not offered on a computer, nor with nothing to copy', () => {
    show([]);
    expect(screen.queryByRole('button', { name: 'Copy as text' })).toBeNull();
    set('userAgent', agent);
    show();
    expect(screen.queryByRole('button', { name: 'Copy as text' })).toBeNull();
  });
});
