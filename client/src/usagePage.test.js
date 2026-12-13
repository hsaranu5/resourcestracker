/** The admin's Usage screen: each kind in words (A5), what visitors reported as wrong (A8). */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import UsagePage from './components/admin/UsagePage';
import { api } from './components/admin/adminApi';

jest.mock('./components/admin/UsageMap', () => ({ __esModule: true, default: () => null }));
jest.mock('./components/admin/adminApi', () => ({
  api: { usageSummary: jest.fn() },
  errorText: () => '',
  isExpired: () => false,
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
const show = async (more) => {
  api.usageSummary.mockResolvedValue(summary(more));
  render(<UsagePage onExpired={() => {}} />);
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
      { id: '148', name: 'Swope Health', reason: 'closed', n: 2, last: '2026-12-11' },
      { id: '777', name: null, reason: 'moved', n: 1, last: '2026-12-09' }
    ]
  });
  const table = screen.getByText('Reported as wrong').closest('section');
  const rows = within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell').map((c) => c.textContent));
  expect(rows).toEqual([
    ['Swope HealthIt was closed', '2', 'Dec 11'],
    ['Resource #777 (removed)It moved or is gone', '1', 'Dec 9']
  ]);
});

test('with no reports, or a server that does not know them yet, the table says so', async () => {
  await show({});
  expect(within(screen.getByText('Reported as wrong').closest('section')).getByText('Nothing reported')).toBeInTheDocument();
});
