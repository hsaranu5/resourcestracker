import { render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';
import fixture from './__fixtures__/resources.live.json';

jest.mock('leaflet', () => require('./testMocks').leaflet);
jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
jest.mock('axios');

beforeEach(() => {
  // Create React App resets mocks before every test, so the answers are set here.
  axios.get.mockImplementation((url) => Promise.resolve({
    data: /\/resources$/.test(url) ? fixture : { events: [], posts: [] }
  }));
});

test('the fixture is the frozen live list of 2026-12-12: exactly 267 records', () => {
  expect(Array.isArray(fixture)).toBe(true);
  expect(fixture).toHaveLength(267);
  expect(new Set(fixture.map((r) => r.id)).size).toBe(267);
});

test('the app renders, with the Find and Community tabs and the list', async () => {
  render(<App />);
  expect(screen.getAllByRole('button', { name: 'Find' }).length).toBeGreaterThan(0);
  expect(screen.getAllByRole('button', { name: 'Community' }).length).toBeGreaterThan(0);
  expect(await screen.findByText('267 found')).toBeInTheDocument();
});
