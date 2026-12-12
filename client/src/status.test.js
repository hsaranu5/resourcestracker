/**
 * What the status reads on screen and on paper. The rules are in lib.test.js;
 * these render the badge and the takeaway line, because a rule that is right
 * and a label that is wrong still sends someone to a closed door.
 */
import { render, screen } from '@testing-library/react';
import { OpenBadge } from './components/ResourceList';
import TakeawayView from './components/TakeawayView';
import { at, kc } from './testClock';
import fixture from './__fixtures__/resources.live.json';

const byId = (id) => fixture.find((r) => r.id === id);

const setNow = (date) => {
  jest.useFakeTimers();
  jest.setSystemTime(date);
};
afterEach(() => { jest.useRealTimers(); });

const badgeText = (resource) => {
  const { container, unmount } = render(<OpenBadge hours={resource.hours} />);
  const text = container.textContent;
  unmount();
  return text;
};

const takeawayLine = (resource) => {
  const { container, unmount } = render(
    <TakeawayView resources={[resource]} crisisLines={[]} origin={{ kind: 'skipped' }} onBack={() => {}} ticked />
  );
  const note = [...container.querySelectorAll('.takeaway-list .takeaway-note')].map((n) => n.textContent).join(' | ');
  unmount();
  return note;
};

describe('A1b, A1i: the badge and the printout say what the hours say', () => {
  test('open, closing and closed', () => {
    const swope = byId(35);
    setNow(at('Mon 14:00'));
    expect(badgeText(swope)).toBe('Open now');
    expect(takeawayLine(swope)).toContain('Open now (as of printing)');
    setNow(at('Mon 15:30'));
    expect(badgeText(swope)).toBe('Closing soon');
    setNow(at('Mon 12:30'));
    expect(badgeText(swope)).toBe('Closed now');
  });

  test('Project 10/20 in July reads "Closed for the season", in January "Check hours"', () => {
    const project = byId(234);
    setNow(kc('2027-07-15 22:00'));
    expect(badgeText(project)).toBe('Closed for the season');
    expect(takeawayLine(project)).toContain('Closed for the season (as of printing)');
    setNow(kc('2027-01-15 22:00'));
    expect(badgeText(project)).toBe('Check hours');
  });

  test('the badge is in the page for the screen reader too', () => {
    setNow(at('Mon 14:00'));
    render(<OpenBadge hours={byId(35).hours} />);
    expect(screen.getByText('Open now')).toBeInTheDocument();
  });
});
