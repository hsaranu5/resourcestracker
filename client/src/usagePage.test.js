/** The admin's Usage screen: each kind in words (A5), what visitors reported as wrong (A8). */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import UsagePage from './components/admin/UsagePage';
import { api } from './components/admin/adminApi';

jest.mock('./components/admin/UsageMap', () => ({ __esModule: true, default: () => null }));
jest.mock('./components/admin/adminApi', () => ({
  api: { usageSummary: jest.fn(), resolveReports: jest.fn(), removeReports: jest.fn() },
  errorText: (err, fallback) => fallback,
  isExpired: (err) => err?.response?.status === 401,
  usageExportUrl: () => '#'
}));

const summary = (more) => ({
  range: { from: '2026-12-01', to: '2026-12-14', timeZone: 'America/Chicago' },
  totals: { visits: 4, sessions: 4, called: 0, directions: 0, website: 0, acted: 0 },
  daily: [{ day: '2026-12-14', visits: 4, sessions: 4 }],
  kinds: [], tabs: [], categories: [], opened: [], acted: [], searches: [], zeroSearches: [],
  areas: [], areaMap: [], cities: [], devices: [], sources: [], referrers: [], hours: [],
  pinFunnel: { n: 0, m: 0 },
  ...more
});
const show = async (more, onExpired = () => {}) => {
  api.usageSummary.mockResolvedValue(summary(more));
  render(<UsagePage onExpired={onExpired} />);
  await screen.findByText('Everything people did');
};

test('copies are "Lists copied", apart from printouts', async () => {
  await show({ kinds: [{ label: 'copy', n: 3 }, { label: 'print', n: 2 }] });
  expect(within(screen.getByText('Lists copied').closest('tr')).getByText('3')).toBeInTheDocument();
  expect(within(screen.getByText('Printouts').closest('tr')).getByText('2')).toBeInTheDocument();
});

test('"Reported as wrong" gives the place, the reason, how many visits and the last day', async () => {
  await show({
    reports: [
      { id: '148', name: 'Swope Health', reason: 'closed', n: 2, last: '2026-12-11', upTo: 90 },
      { id: '777', name: null, reason: 'moved', n: 1, last: '2026-12-09', upTo: 80 }
    ]
  });
  const table = screen.getByText('Reported as wrong').closest('section');
  const rows = within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell').map((c) => c.textContent));
  expect(rows).toEqual([
    ['Swope HealthIt was closedMark as resolvedRemove', '2', 'Dec 11'],
    ['Resource #777 (removed)It moved or is goneMark as resolvedRemove', '1', 'Dec 9']
  ]);
});

test('with no reports, or a server that does not know them yet, the table says so', async () => {
  await show({});
  expect(within(screen.getByText('Reported as wrong').closest('section')).getByText('Nothing reported')).toBeInTheDocument();
});

const SWOPE = { id: '148', name: 'Swope Health', reason: 'closed', n: 2, last: '2026-12-11', upTo: 90 };
const section = () => within(screen.getByText('Reported as wrong').closest('section'));
const next = (more) => api.usageSummary.mockResolvedValue(summary(more));
const press = (name) => fireEvent.click(section().getByRole('button', { name }));

beforeEach(() => {
  api.resolveReports.mockReset().mockResolvedValue({ changed: 2 });
  api.removeReports.mockReset().mockResolvedValue({ changed: 2 });
});
afterEach(() => jest.restoreAllMocks());

test('a resolved report leaves the list, can be seen, and can be undone', async () => {
  await show({ reports: [SWOPE] });
  next({ reportsResolved: [SWOPE] });
  press(/^Mark as resolved: Swope Health/);
  const said = await section().findByText(/^Resolved: Swope Health/);
  expect(said).toHaveFocus();
  expect(api.resolveReports).toHaveBeenLastCalledWith({ id: '148', reason: 'closed', upTo: 90, resolved: true });
  expect(section().getByText('Nothing left to check')).toBeInTheDocument();
  expect(section().queryByRole('table')).toBeNull();

  press('Show resolved (1)');
  expect(section().queryByRole('button', { name: /^Remove/ })).toBeNull();
  next({ reports: [SWOPE] });
  press(/^Undo: Swope Health/);
  await section().findByText(/^Open again: Swope Health/);
  expect(api.resolveReports).toHaveBeenLastCalledWith({ id: '148', reason: 'closed', upTo: 90, resolved: false });
  expect(section().getByRole('button', { name: /^Mark as resolved/ })).toBeEnabled();
});

test('Remove asks first, and deletes only inside the dates shown', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  await show({ reports: [SWOPE] });
  press(/^Remove: Swope Health/);
  expect(confirm.mock.calls[0][0]).toMatch(/Delete this report for good\? Swope Health, "It was closed", from 2 visits\./);
  expect(api.removeReports).not.toHaveBeenCalled();

  confirm.mockReturnValue(true);
  next({});
  press(/^Remove: Swope Health/);
  await section().findByText(/^Removed: Swope Health/);
  expect(api.removeReports).toHaveBeenCalledWith({ id: '148', reason: 'closed', upTo: 90, from: '2026-12-01', to: '2026-12-14' });
  expect(section().getByText('Nothing reported')).toBeInTheDocument();
});

test('a failure says so and leaves the report; an ended session goes to sign-in', async () => {
  const onExpired = jest.fn();
  await show({ reports: [SWOPE] }, onExpired);
  api.resolveReports.mockRejectedValueOnce(new Error('offline'));
  press(/^Mark as resolved/);
  expect(await section().findByRole('alert')).toHaveTextContent('Could not mark it as resolved.');
  expect(section().getByRole('button', { name: /^Mark as resolved/ })).toBeEnabled();
  api.resolveReports.mockRejectedValueOnce({ response: { status: 401 } });
  press(/^Mark as resolved/);
  await waitFor(() => expect(onExpired).toHaveBeenCalled());
});
