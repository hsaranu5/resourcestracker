/**
 * A1d: one shared clock. Badges turn over by themselves, a tick that flips
 * nothing commits nothing, and the printout is re-read at the moment of printing.
 */
import React, { Profiler } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import ResourceList, { OpenBadge } from './components/ResourceList';
import TakeawayView from './components/TakeawayView';
import { placeStatus, statusLabel, learnServices } from './lib';
import { at } from './testClock';
import fixture from './__fixtures__/resources.live.json';

jest.mock('./usage', () => ({ track: () => {}, startUsage: () => {} }));

const byId = (id) => fixture.find((r) => r.id === id);
const swope = byId(35);
const MINUTE = 60000;

beforeAll(() => learnServices(fixture));
beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

const takeaway = (resources) => (
  <TakeawayView resources={resources} crisisLines={[]} origin={{ kind: 'skipped' }} onBack={() => {}} ticked />
);
const statusLine = (container) => container.querySelector('.takeaway-list .takeaway-note').textContent;

test('a minute in which no status flips commits nothing, across the whole list', () => {
  jest.setSystemTime(at('Mon 10:00'));
  const flips = fixture.filter((r) =>
    statusLabel(placeStatus(r, at('Mon 10:00'))) !== statusLabel(placeStatus(r, at('Mon 10:01'))));
  expect(flips).toEqual([]);

  const commits = [];
  render(
    <Profiler id="list" onRender={(id, phase) => commits.push(phase)}>
      <ResourceList resources={fixture} onSelectResource={() => {}} onShowDetail={() => {}} showDistance={false} />
    </Profiler>
  );
  expect(screen.getAllByText('Open now').length).toBeGreaterThan(10);
  const before = commits.length;
  act(() => { jest.advanceTimersByTime(MINUTE); });
  expect(commits.length - before).toBe(0);
});

test('at 12:30 Swope turns closed by itself, and only the badges whose words changed render again', () => {
  jest.setSystemTime(at('Mon 10:00'));
  const renders = new Map();
  const count = (id) => renders.set(id, (renders.get(id) || 0) + 1);
  const { container } = render(
    <div>
      {fixture.map((r) => (
        <Profiler key={r.id} id={String(r.id)} onRender={count}>
          <span data-id={r.id}><OpenBadge resource={r} /></span>
        </Profiler>
      ))}
    </div>
  );
  const badgeOf = (id) => container.querySelector(`[data-id="${id}"]`).textContent;
  expect(badgeOf(35)).toBe('Open now');
  const first = new Map(renders);

  act(() => {
    jest.setSystemTime(at('Mon 12:30'));
    jest.advanceTimersByTime(MINUTE);
  });

  expect(badgeOf(35)).toBe('Closed · opens 1 pm');
  expect(renders.get('35') - first.get('35')).toBe(1);
  const same = fixture.filter((r) =>
    statusLabel(placeStatus(r, at('Mon 10:00'))) === statusLabel(placeStatus(r, at('Mon 12:31'))));
  expect(same.length).toBeGreaterThan(150);
  for (const r of same) expect(renders.get(String(r.id)) - first.get(String(r.id))).toBe(0);
});

test('beforeprint re-reads the time: the printout says "Closed (as of printing)"', () => {
  jest.setSystemTime(at('Mon 10:00'));
  const { container } = render(takeaway([swope]));
  expect(statusLine(container)).toBe('Open now (as of printing)');
  jest.setSystemTime(at('Mon 12:30')); // no timers run: the tab sat in the background
  act(() => { window.dispatchEvent(new Event('beforeprint')); });
  expect(statusLine(container)).toBe('Closed (as of printing)');
});

test('"Print this page" re-reads the time before the preview is built', () => {
  jest.setSystemTime(at('Mon 10:00'));
  const { container } = render(takeaway([swope]));
  let seen = null;
  window.print = jest.fn(() => { seen = statusLine(container); });
  jest.setSystemTime(at('Mon 12:30'));
  fireEvent.click(screen.getByRole('button', { name: 'Print this page' }));
  expect(window.print).toHaveBeenCalledTimes(1);
  expect(seen).toBe('Closed (as of printing)');
});

test('the printed date is Kansas City\'s, and is re-read on print', () => {
  // Mon 17:00 in Kansas City; then Tue 00:30.
  jest.setSystemTime(new Date('2026-12-14T23:00:00Z'));
  const { container } = render(takeaway([swope]));
  const heading = () => container.querySelector('.takeaway-head').textContent;
  expect(heading()).toContain('Monday, December 14');
  let seen = null;
  window.print = jest.fn(() => { seen = heading(); });
  jest.setSystemTime(new Date('2026-12-15T06:30:00Z'));
  fireEvent.click(screen.getByRole('button', { name: 'Print this page' }));
  expect(seen).toContain('Tuesday, December 15');
});

test('a Monday-evening printout is dated Monday, whatever zone the computer is set to', () => {
  // 03:00 UTC on Tuesday is Mon 21:00 in Kansas City.
  jest.setSystemTime(new Date('2026-12-15T03:00:00Z'));
  const { container } = render(takeaway([swope]));
  let seen = null;
  window.print = jest.fn(() => { seen = container.querySelector('.takeaway-head').textContent; });
  fireEvent.click(screen.getByRole('button', { name: 'Print this page' }));
  expect(seen).toContain('Monday, December 14');
  expect(seen).not.toContain('Tuesday');
});

test('coming back to the tab re-reads the time', () => {
  jest.setSystemTime(at('Mon 10:00'));
  const { container } = render(<OpenBadge resource={swope} />);
  expect(container.textContent).toBe('Open now');
  jest.setSystemTime(at('Mon 12:30'));
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(container.textContent).toBe('Closed · opens 1 pm');
});

test('A1f: Swope goes from "Closed · opens 1 pm" at 12:59 to open at 13:00 with no input', () => {
  jest.setSystemTime(at('Mon 12:59'));
  const { container } = render(<OpenBadge resource={swope} />);
  expect(container.textContent).toBe('Closed · opens 1 pm');
  act(() => { jest.advanceTimersByTime(MINUTE); });
  expect(container.textContent).toBe('Open now');
});
