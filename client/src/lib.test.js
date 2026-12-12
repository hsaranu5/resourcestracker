import fs from 'fs';
import path from 'path';
import { openStatus, kcClock } from './lib';
import { parseHours } from './hours';
import { at, kc } from './testClock';
import fixture from './__fixtures__/resources.live.json';

const byId = (id) => {
  const r = fixture.find((x) => x.id === id);
  if (!r) throw new Error(`no record ${id} in the fixture`);
  return r;
};
const status = (hours, when) => openStatus(hours, when).status;
const statusOf = (id, when) => status(byId(id).hours, when);

const SWOPE = 'Mon-Fri 8:30am-12:00pm & 1:00pm-4:00pm';

describe('kcClock', () => {
  test('reads Kansas City time from an instant, whatever the device zone', () => {
    // 16:00 UTC on Monday 14 December 2026 is 10:00 in Kansas City.
    expect(kcClock(new Date('2026-12-14T16:00:00Z'))).toMatchObject({ day: 1, minutes: 600, year: 2026, month: 12, date: 14 });
    // In summer the offset is five hours, and a UTC morning is still the evening before.
    expect(kcClock(new Date('2026-07-05T03:30:00Z'))).toMatchObject({ day: 6, minutes: 22 * 60 + 30, month: 7, date: 4 });
  });
});

describe('A1b open status: time ranges', () => {
  test('two ranges on the same days: Swope is open at 14:00 and closed over lunch', () => {
    expect(byId(35).hours).toBe(SWOPE);
    expect(status(SWOPE, at('Mon 14:00'))).toBe('open');
    expect(status(SWOPE, at('Mon 12:30'))).toBe('closed');
    expect(status(SWOPE, at('Sat 10:00'))).toBe('closed');
  });

  test('"(closed 12:00pm-1:00pm)" is taken out of the range', () => {
    const hours = 'Mon-Thu 9:00am-3:30pm (closed 12:00pm-1:00pm)'; // Catholic Charities
    expect(byId(86).hours).toBe(hours);
    expect(status(hours, at('Mon 12:30'))).toBe('closed');
    expect(status(hours, at('Mon 10:00'))).toBe('open');
  });

  test('"closed for lunch" is read the same way', () => {
    const hours = 'Mon-Fri 9:00am-4:00pm (closed for lunch 12:30pm-1:00pm)';
    expect(status(hours, at('Mon 12:45'))).toBe('closed');
    expect(status(hours, at('Mon 13:15'))).toBe('open');
  });

  test('plain "24/7" is always open, and no hours is unknown', () => {
    expect(status('24/7', at('Sun 03:00'))).toBe('always');
    expect(status('', at('Mon 10:00'))).toBe('unknown');
    expect(status(null, at('Mon 10:00'))).toBe('unknown');
  });

  test('each day group keeps its own range: Village Presbyterian (220) is shut on Saturday afternoon', () => {
    expect(statusOf(220, at('Sat 13:00'))).toBe('closed');
  });

  test('an exclusion stays in its own segment: Veterans Community Project (76)', () => {
    // Friday's own range ends at noon, but the VSO segment runs to 14:30.
    expect(statusOf(76, at('Fri 12:45'))).toBe('open');
    expect(statusOf(76, at('Fri 11:30'))).toBe('open');
    expect(statusOf(76, at('Sat 10:00'))).toBe('closed');
  });

  test('times with no days take the days of the nearest earlier segment', () => {
    // Youth Resiliency Center: "Mon-Fri 2:30pm-6:30pm; Drop-in 11:00am-2:30pm"
    expect(statusOf(84, at('Mon 12:00'))).toBe('open');
    // One range ends at 14:30 and the next starts there, so 14:00 is not "closing".
    expect(statusOf(84, at('Mon 14:00'))).toBe('open');
    expect(statusOf(84, at('Mon 18:00'))).toBe('closing');
    expect(statusOf(84, at('Sat 12:00'))).toBe('closed');
    // Shelter KC: "Intake daily 9:00am-3:00pm; check in 3:30pm-5:00pm"
    expect(statusOf(47, at('Mon 15:45'))).toBe('open');
    expect(statusOf(47, at('Mon 16:15'))).toBe('closing');
    expect(statusOf(47, at('Mon 15:10'))).toBe('closed');
    // Neighbor2Neighbor: "Mon-Fri …; Breakfast …; Lunch 10:30am-11:45am; …"
    expect(statusOf(11, at('Sun 11:00'))).toBe('closed');
    expect(statusOf(11, at('Mon 11:00'))).toBe('closing');
  });

  test('the day rule changes the status of three records, and no others', () => {
    const inherited = fixture
      .filter((r) => r.hours && parseHours(r.hours).pairs.some((p) => p.inherited && p.ranges.length > 0))
      .map((r) => r.id).sort((a, b) => a - b);
    expect(inherited).toEqual([11, 47, 84]);
  });

  test('times with no days anywhere are "check", and only during those times', () => {
    expect(status('9:00am-5:00pm', at('Mon 10:00'))).toBe('check');
    expect(status('9:00am-5:00pm', at('Mon 20:00'))).toBe('closed');
  });

  test('a segment with no time is skipped, and text with no times at all is "check"', () => {
    expect(status('Mon-Fri 8:30am-2:30pm (lunch at 12pm); Laundry Tue-Thu', at('Tue 15:00'))).toBe('closed');
    expect(status('Call for hours', at('Mon 10:00'))).toBe('check');
  });

  test('a range past midnight, and a week of the month, stay "check" for now', () => {
    expect(status('Daily 6:00pm-8:00am', at('Mon 22:00'))).toBe('check');
    expect(status('2nd & 4th Tue 2:00pm-4:00pm', at('Tue 15:00'))).toBe('check');
    expect(status('2nd & 4th Tue 2:00pm-4:00pm', at('Mon 15:00'))).toBe('check');
  });

  test('the last hour reads "closing", the minute after is closed', () => {
    expect(status(SWOPE, at('Mon 15:00'))).toBe('closing');
    expect(status(SWOPE, at('Mon 15:59'))).toBe('closing');
    expect(status(SWOPE, at('Mon 16:00'))).toBe('closed');
    expect(status(SWOPE, at('Mon 14:59'))).toBe('open');
  });

  test('a start with no am/pm takes the end\'s half of the day, or the other when that runs backwards', () => {
    expect(status('Mon 1:00-4:00pm', at('Mon 14:00'))).toBe('open');
    expect(status('Mon 10:00-4:00pm', at('Mon 11:00'))).toBe('open');
    expect(status('Mon 10:00-4:00pm', at('Mon 22:30'))).toBe('closed');
  });

  test('day names are read whole: "Monthly" is not Monday, "Thurs" is Thursday', () => {
    expect(parseHours('Thurs 9:00am-11:00am').pairs[0].days.has(4)).toBe(true);
    expect(parseHours('Saturdays and Sundays 9:00am-11:00am').pairs[0].days.size).toBe(2);
    expect(status('Weekdays 9:00am-5:00pm', at('Sat 10:00'))).toBe('closed');
    expect(status('Weekdays 9:00am-5:00pm', at('Wed 10:00'))).toBe('open');
  });

  test('Kansas City time, not the device\'s: Swope at 16:00 UTC on a Monday is open', () => {
    expect(status(SWOPE, new Date('2026-12-14T16:00:00Z'))).toBe('open');
    // 02:00 UTC on Tuesday is Monday 20:00 in Kansas City.
    expect(status(SWOPE, new Date('2026-12-15T02:00:00Z'))).toBe('closed');
  });

  test('every hours text, in the seed file and in the live list, is read without throwing', () => {
    const seed = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../data/resources.json'), 'utf8'));
    const seedRecords = Array.isArray(seed) ? seed : seed.resources;
    expect(seedRecords.length).toBe(116);
    for (const r of [...seedRecords, ...fixture]) {
      for (const when of [at('Mon 10:00'), at('Sun 22:00'), at('Sat 03:00')]) {
        expect(() => openStatus(r.hours, when)).not.toThrow();
        expect(typeof openStatus(r.hours, when).status).toBe('string');
      }
    }
  });
});
