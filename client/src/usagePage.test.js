/** The admin's Usage screen says what each kind is in words (A5). */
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
