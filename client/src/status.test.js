/**
 * What the status reads on screen and on paper. The rules are in lib.test.js;
 * these render the badge and the takeaway line, because a rule that is right
 * and a label that is wrong still sends someone to a closed door.
 */
import { render, screen } from '@testing-library/react';
import { OpenBadge } from './components/ResourceList';
import TakeawayView from './components/TakeawayView';
import ResourceDetail from './components/ResourceDetail';
import { learnServices } from './lib';
import { at, kc } from './testClock';
import fixture from './__fixtures__/resources.live.json';

const byId = (id) => fixture.find((r) => r.id === id);
beforeAll(() => learnServices(fixture));

const setNow = (date) => {
  jest.useFakeTimers();
  jest.setSystemTime(date);
};
afterEach(() => { jest.useRealTimers(); });

const badgeText = (resource) => {
  const { container, unmount } = render(<OpenBadge resource={resource} />);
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
    expect(badgeText(swope)).toBe('Closed · opens 1 pm');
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
    render(<OpenBadge resource={byId(35)} />);
    expect(screen.getByText('Open now')).toBeInTheDocument();
  });
});

describe('A1c: words for hotlines, phone and appointments', () => {
  test('a hotline-only record reads "Hotline 24/7" on the badge and on paper', () => {
    const lightHouse = fixture.find((r) => r.hours === '24/7 hotline');
    setNow(at('Sun 22:00'));
    expect(badgeText(lightHouse)).toBe('Hotline 24/7');
    expect(takeawayLine(lightHouse)).toContain('Hotline 24/7 (as of printing)');
  });

  test('Relentless Pursuit at Sun 22:00 reads "Closed now · Hotline 24/7"', () => {
    setNow(at('Sun 22:00'));
    expect(badgeText(byId(46))).toBe('Closed now · Hotline 24/7');
    expect(takeawayLine(byId(46))).toContain('Closed · Hotline 24/7 (as of printing)');
    setNow(at('Tue 12:00'));
    expect(badgeText(byId(46))).toBe('Open now');
  });

  test('reStart reads "By appointment" on the badge and on paper, at any hour', () => {
    setNow(at('Sun 22:00'));
    expect(badgeText(byId(45))).toBe('By appointment');
    expect(takeawayLine(byId(45))).toContain('By appointment (as of printing)');
  });

  test('"By phone", and never "Open now", for hours by phone only (266)', () => {
    setNow(at('Mon 10:00'));
    expect(badgeText(byId(266))).toBe('By phone');
    expect(takeawayLine(byId(266))).toContain('By phone (as of printing)');
  });

  test('"Sign up first" where people must register or order first (216, 116)', () => {
    setNow(kc('2026-12-17 18:30'));
    expect(badgeText(byId(216))).toBe('Sign up first');
    expect(takeawayLine(byId(216))).toContain('Sign up first (as of printing)');
    expect(badgeText(byId(116))).toBe('Sign up first');
    expect(badgeText(byId(204))).toBe('By appointment');
  });

  test('a closed place on paper reads "Closed (as of printing)"', () => {
    setNow(at('Mon 12:30'));
    expect(takeawayLine(byId(35))).toContain('Closed (as of printing)');
  });
});

describe('A1h: beds, "Call for hours", and one status everywhere', () => {
  test('a shelter that says to call reads "Call about beds" on the badge and on paper', () => {
    setNow(at('Mon 10:00'));
    expect(badgeText(byId(43))).toBe('Call about beds');
    expect(takeawayLine(byId(43))).toContain('Call about beds (as of printing)');
    expect(badgeText(byId(50))).toBe('Call about beds');
    // The Hotline for the Homeless says the same words and is no shelter.
    expect(badgeText(byId(60))).toBe('Check hours');
    expect(badgeText({ id: 9001, type: 'health', services: 'Primary Care', hours: 'Call for intake', phone: '(816) 555-0100' }))
      .toBe('Check hours');
  });

  test('"Call for hours" with a phone says so; without one it reads "Check hours"', () => {
    setNow(at('Mon 10:00'));
    const asking = fixture.find((r) => (r.hours || '').trim() === 'Call for hours' && (r.phone || '').trim());
    expect(badgeText(asking)).toBe('Call for hours');
    expect(takeawayLine(asking)).toContain('Call for hours (as of printing)');
    expect(badgeText({ ...asking, phone: null })).toBe('Check hours');
    expect(takeawayLine({ ...asking, phone: null })).toContain('Call to check hours (as of printing)');
  });

  test('an appointment or a sign-up asked for outside the hours shows on the badge and on paper', () => {
    setNow(at('Tue 10:00'));
    expect(badgeText(byId(179))).toBe('By appointment');
    expect(takeawayLine(byId(179))).toContain('By appointment (as of printing)');
    expect(badgeText(byId(103))).toBe('Sign up first');
    expect(takeawayLine(byId(103))).toContain('Sign up first (as of printing)');
  });

  test('the detail sheet shows the badge, and "Hotline: 24/7" on its own line for Relentless Pursuit', () => {
    setNow(at('Sun 22:00'));
    const { container, unmount } = render(<ResourceDetail resource={byId(46)} onClose={() => {}} />);
    expect(container.querySelector('.sheet-badges').textContent).toContain('Closed now · Hotline 24/7');
    expect(container.querySelector('.detail-hotline').textContent).toBe('Hotline: 24/7');
    unmount();
    // A place with no hotline, and a hotline-only place, get no such line.
    for (const r of [byId(35), fixture.find((x) => x.hours === '24/7 hotline')]) {
      const view = render(<ResourceDetail resource={r} onClose={() => {}} />);
      expect(view.container.querySelector('.detail-hotline')).toBeNull();
      view.unmount();
    }
  });

  test('the printout\'s crisis heading has no "24 hours", and each line says its own hours', () => {
    setNow(at('Mon 10:00'));
    const lines = fixture.filter((r) => r.type === 'crisis' && r.phone);
    const { container } = render(
      <TakeawayView resources={[byId(35)]} crisisLines={lines} origin={{ kind: 'skipped' }} onBack={() => {}} ticked />
    );
    const footer = container.querySelector('.takeaway-footer');
    expect(footer.querySelector('h2').textContent).toBe('Crisis lines');
    expect(footer.textContent).not.toMatch(/24 hours/);
    const printed = [...footer.querySelectorAll('li')].map((li) => li.textContent);
    expect(printed.find((line) => line.includes('Hotline for the Homeless'))).toContain('Call for availability');
    expect(printed.find((line) => line.includes('988'))).toContain('24/7');
  });
});

describe('A1f: when it opens next', () => {
  test('the badge says when, the printout still says "Closed (as of printing)"', () => {
    const swope = byId(35);
    setNow(at('Mon 12:30'));
    expect(badgeText(swope)).toBe('Closed · opens 1 pm');
    expect(takeawayLine(swope)).toBe('Closed (as of printing)');
    setNow(at('Sun 22:00'));
    expect(badgeText(swope)).toBe('Closed · opens Mon 8:30 am');
    expect(badgeText(byId(30))).toBe('Closed · by appointment');
    expect(takeawayLine(byId(30))).toBe('Closed (as of printing)');
  });

  test('"opens" is its own element, so a narrow phone can hide it from the eye and not from a screen reader', () => {
    setNow(at('Sun 22:00'));
    const { container } = render(<OpenBadge resource={byId(35)} />);
    expect(container.querySelector('.badge .badge-opens').textContent).toBe('opens ');
    expect(container.querySelector('.badge').textContent).toBe('Closed · opens Mon 8:30 am');
    expect(container.querySelector('.badge-opens').getAttribute('aria-hidden')).toBeNull();
  });
});
