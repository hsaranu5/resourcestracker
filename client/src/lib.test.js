import fs from 'fs';
import path from 'path';
import { openStatus, kcClock, placeStatus, statusLabel, learnServices, isHoliday } from './lib';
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

describe('A1i open status: nights, seasons and bare start times', () => {
  const full = (id, when) => openStatus(byId(id).hours, when);

  test('a range past midnight is "check" with overnight, at any hour', () => {
    // Project 10/20: "Dec 1-Mar 31, nightly 6:00pm-8:00am"; Willa Gill: "… (doors 6:30pm-7:00am when open)"
    for (const id of [234, 237]) {
      for (const time of ['03:00', '12:00', '22:00']) {
        expect(full(id, kc(`2027-01-11 ${time}`))).toEqual({ status: 'check', overnight: true });
      }
    }
    expect(openStatus('Daily 6:00pm-8:00am', at('Mon 22:00'))).toEqual({ status: 'check', overnight: true });
  });

  test('a season is read before the days: out of season the place is closed for the season', () => {
    expect(full(234, kc('2027-07-15 22:00'))).toEqual({ status: 'closed', season: true });
    expect(full(234, kc('2027-01-15 22:00'))).toEqual({ status: 'check', overnight: true });
    // Its first and last nights are in season.
    expect(full(234, kc('2026-12-01 22:00'))).toEqual({ status: 'check', overnight: true });
    expect(full(234, kc('2027-03-31 22:00'))).toEqual({ status: 'check', overnight: true });
  });

  test('a night belongs to the date it starts on, for the season too', () => {
    // April 1 at 3 am is still March 31's night.
    expect(full(234, kc('2027-04-01 03:00'))).toEqual({ status: 'check', overnight: true });
    expect(full(234, kc('2027-04-01 09:00'))).toEqual({ status: 'closed', season: true });
    expect(full(234, kc('2027-04-01 22:00'))).toEqual({ status: 'closed', season: true });
    // December 1 at 3 am is November 30's night: not yet in season.
    expect(full(234, kc('2026-12-01 03:00'))).toEqual({ status: 'closed', season: true });
  });

  test('a night takes its weekday from the day it starts on', () => {
    const hours = 'Fri-Sat 9:00pm-6:00am';
    expect(openStatus(hours, at('Sun 02:00'))).toEqual({ status: 'check', overnight: true }); // Saturday's night
    expect(openStatus(hours, at('Mon 02:00'))).toEqual({ status: 'closed' });                 // Sunday's night: none
    expect(openStatus(hours, at('Fri 02:00'))).toEqual({ status: 'closed' });                 // Thursday's night: none
    expect(openStatus(hours, at('Fri 12:00'))).toEqual({ status: 'check', overnight: true });
  });

  test('a season that does not wrap the year', () => {
    const hours = 'Jun 1-Aug 31, Mon-Fri 9:00am-12:00pm';
    expect(openStatus(hours, kc('2027-07-12 10:00'))).toEqual({ status: 'open' });
    expect(openStatus(hours, kc('2027-09-13 10:00'))).toEqual({ status: 'closed', season: true });
  });

  test('a start time with no end is "check" for two hours from that start, on its days', () => {
    // Hope City: "Lunch Mon-Fri 12:00pm-1:00pm; Dinner Mon & Fri 7:30pm; Food pantry Wed (sign-up 1:00pm, distribution 3:00pm)"
    expect(statusOf(128, at('Mon 19:45'))).toBe('check');
    expect(statusOf(128, at('Wed 13:15'))).toBe('check');
    expect(statusOf(128, at('Mon 12:30'))).toBe('closing');
    expect(statusOf(128, at('Mon 16:00'))).toBe('closed');
    expect(statusOf(128, at('Tue 19:45'))).toBe('closed');
    expect(statusOf(128, at('Mon 21:30'))).toBe('closed');
    // TLFRC Emancipation Station - Meals: "Breakfast Mon-Fri 8:30am-10:00am; Lunch 12:00pm (limited)"
    expect(statusOf(16, at('Mon 12:05'))).toBe('check');
    expect(statusOf(16, at('Mon 08:45'))).toBe('open');
    expect(statusOf(16, at('Mon 09:00'))).toBe('closing');
    expect(statusOf(16, at('Sat 12:05'))).toBe('closed');
    // Shelter KC keeps its ranges.
    expect(statusOf(47, at('Mon 10:00'))).toBe('open');
    expect(statusOf(47, at('Mon 20:00'))).toBe('closed');
  });

  test('a time in a remark beside a range is not a start: "(lunch at 12pm)"', () => {
    const hours = 'Mon-Fri 8:30am-2:30pm (lunch at 12pm); Laundry Tue-Thu';
    expect(parseHours(hours).pairs).toHaveLength(1);
    expect(status(hours, at('Mon 15:00'))).toBe('closed');
    // "1200 Energy Center Dr" is an address, not noon.
    expect(parseHours('Thu 1:00pm (at 1200 Energy Center Dr)').pairs[0].starts).toEqual([13 * 60]);
  });
});

describe('A1j open status: weeks of the month', () => {
  const on = (id, when) => statusOf(id, kc(when));

  test('plain weekday hours are read even when another segment names a week (231)', () => {
    // "Mon-Fri 8:00am-5:00pm; 2nd & 4th Sat 8:00am-12:00pm"
    expect(on(231, '2026-12-14 10:00')).toBe('open');
    expect(on(231, '2026-12-12 09:00')).toBe('open');   // 2nd Saturday
    expect(on(231, '2026-12-19 09:00')).toBe('closed'); // 3rd Saturday
  });

  test('a 3rd-Saturday pantry is closed on a Monday and on the 2nd Saturday (213)', () => {
    expect(on(213, '2026-12-14 10:00')).toBe('closed');
    expect(on(213, '2026-12-19 10:30')).toBe('open');
    expect(on(213, '2026-12-19 11:00')).toBe('closing');
    expect(on(213, '2026-12-12 11:00')).toBe('closed');
  });

  test('"2nd & 4th Thu" is never every Thursday (201)', () => {
    const thursdays = ['03', '10', '17', '24', '31'].map((d) => on(201, `2026-12-${d} 17:00`));
    expect(thursdays).toEqual(['closed', 'open', 'closed', 'open', 'closed']);
  });

  test('"except 2nd Sat" and "closed 4th Wednesday of each month" take that date out', () => {
    expect(on(133, '2026-12-12 10:30')).toBe('closed');
    expect(on(133, '2026-12-19 10:30')).toBe('open');
    expect(on(85, '2026-12-23 10:00')).toBe('closed');
    expect(on(85, '2026-12-16 10:00')).toBe('open');
    expect(on(85, '2026-12-22 10:00')).toBe('open');
  });

  test('a bracket with its own week and hours replaces the hours on that date (97)', () => {
    // "…; Sat 9:00am-11:00am (3rd Sat 10:00am-12:00pm)"
    expect(on(97, '2026-12-19 09:30')).toBe('closed');
    expect(on(97, '2026-12-19 10:30')).toBe('open');
    expect(on(97, '2026-12-19 11:30')).toBe('closing');
    expect(on(97, '2026-12-12 09:30')).toBe('open');
  });

  test('"last 2 weeks of the month" stays "check", but only in its own hours on its own days (123)', () => {
    expect(statusOf(123, at('Tue 10:00'))).toBe('check');
    expect(statusOf(123, at('Tue 13:00'))).toBe('closed');
    expect(statusOf(123, at('Sun 10:00'))).toBe('closed');
    expect(status('Every other Tue 9:00am-11:00am', at('Tue 10:00'))).toBe('check');
    expect(status('Monthly, Sat 9:00am-11:00am', at('Sat 10:00'))).toBe('check');
    expect(status('Mon-Thu 9:00am-4:00pm (one visit per month)', at('Mon 10:00'))).toBe('open');
  });

  test('"first" with no weekday after it is no marker (107, 187)', () => {
    expect(statusOf(107, at('Mon 09:00'))).toBe('open');    // "(first 30 people each day)"
    expect(statusOf(187, at('Wed 18:00'))).toBe('closing'); // "(first come, first served)"
  });

  test('a start with no end keeps its two hours, on those dates only (98)', () => {
    // "1st Saturday of each month from 9:00am"
    expect(on(98, '2027-01-02 10:00')).toBe('check');
    expect(on(98, '2027-01-09 10:00')).toBe('closed');
  });

  test('"last Fri" is the last one of the month', () => {
    const hours = 'Last Fri 9:00am-12:00pm';
    expect(status(hours, kc('2027-01-29 10:00'))).toBe('open');
    expect(status(hours, kc('2027-01-22 10:00'))).toBe('closed');
    // The last Friday of December 2026 is Christmas Day (A1g).
    expect(status(hours, kc('2026-12-25 10:00'))).toBe('holiday');
  });

  test('over December 2026, hour by hour, only 123 is "check" outside the two hours after a bare start', () => {
    const MARK = /\b(1st|2nd|3rd|4th|first|second|third|fourth|every other|bi-?weekly|of (?:each|the) month|monthly)\b/i;
    const named = fixture.filter((r) => MARK.test(r.hours || ''));
    expect(named).toHaveLength(25);
    const unclear = new Set();
    for (let day = 1; day <= 31; day += 1) {
      for (let hour = 0; hour < 24; hour += 1) {
        const when = kc(`2026-12-${String(day).padStart(2, '0')} ${hour}:00`);
        const now = hour * 60;
        for (const r of named) {
          if (openStatus(r.hours, when).status !== 'check') continue;
          const afterStart = parseHours(r.hours).pairs.some((p) => p.starts.some((s) => now >= s && now < s + 120));
          if (!afterStart) unclear.add(r.id);
        }
      }
    }
    expect([...unclear]).toEqual([123]);
  });
});

describe('A1c open status: hotlines, phone and appointments', () => {
  const full = (id, when) => openStatus(byId(id).hours, when);

  test('drop-in hours with a 24/7 hotline: closed outside them, with the hotline carried along', () => {
    const hours = 'Tue, Wed, Fri & Sat 11:00am-4:00pm; hotline 24/7'; // Relentless Pursuit
    expect(byId(46).hours).toBe(hours);
    expect(openStatus(hours, at('Sun 22:00'))).toEqual({ status: 'closed', hotline: true });
    expect(openStatus(hours, at('Tue 12:00'))).toMatchObject({ status: 'open' });
    expect(full(162, at('Sun 22:00'))).toEqual({ status: 'closed', hotline: true }); // Sheffield Place
  });

  test('a 24/7 hotline alone is "hotline", plain 24/7 stays "always"', () => {
    expect(openStatus('24/7 hotline', at('Sun 22:00'))).toEqual({ status: 'hotline' });
    expect(openStatus('24/7', at('Sun 22:00'))).toEqual({ status: 'always' });
    expect(openStatus('Open 24 hours', at('Sun 22:00'))).toEqual({ status: 'always' });
  });

  test('"by phone only" never reads open (266)', () => {
    expect(statusOf(266, at('Mon 10:00'))).toBe('phone');
    expect(statusOf(266, at('Mon 20:00'))).toBe('closed');
  });

  test('a note at the end covers every segment that names no service (265, 229, 93)', () => {
    expect(statusOf(265, at('Sat 09:00'))).toBe('appointment');
    expect(statusOf(265, at('Mon 10:00'))).toBe('appointment');
    expect(statusOf(229, at('Mon 10:00'))).toBe('appointment');
    expect(statusOf(93, at('Mon 11:00'))).toBe('appointment');
  });

  test('a segment that names its own service keeps its own reading (211, 207, 23)', () => {
    expect(statusOf(211, at('Mon 11:00'))).toBe('open');   // "… walk-in (bread and perishables); pantry boxes by appointment"
    expect(statusOf(211, at('Sun 22:00'))).toBe('closed'); // not "appointment": the note names no day
    expect(statusOf(207, at('Tue 10:30'))).toBe('closing'); // the note is the drive-through's
    // Bishop Sullivan – Troost: the note is in the first segment and stays there.
    expect(statusOf(23, at('Mon 10:00'))).toBe('open');
    expect(statusOf(23, at('Mon 14:00'))).toBe('appointment');
  });

  test('a note with no time counts on the weekday it names, all that day (97, 158)', () => {
    expect(statusOf(97, at('Tue 10:00'))).toBe('appointment');
    expect(statusOf(97, at('Wed 18:00'))).toBe('open');
    expect(statusOf(97, at('Sun 22:00'))).toBe('closed');
    // Uzazi Village: "Food pantry Wed & Fri 9:00am-5:00pm; Women's clinic 2nd & 4th Fri (by appointment)"
    expect(statusOf(158, kc('2026-12-11 10:00'))).toBe('open');
    expect(statusOf(158, kc('2026-12-11 19:00'))).toBe('appointment');
    expect(statusOf(158, kc('2026-12-18 19:00'))).toBe('closed'); // 3rd Friday
  });

  test('appointment in any wording, during its range (220, 30)', () => {
    expect(statusOf(220, at('Sat 10:00'))).toBe('appointment');
    expect(statusOf(220, at('Sat 13:00'))).toBe('closed');
    expect(statusOf(30, at('Fri 10:00'))).toBe('appointment'); // La Clinica: "(appointment only)"
  });

  test('hours that are only an appointment note read "appointment" at every hour', () => {
    for (const id of [178, 45, 129]) {
      expect(full(id, at('Mon 10:00'))).toEqual({ status: 'appointment' });
      expect(full(id, at('Sun 22:00'))).toEqual({ status: 'appointment' });
    }
    expect(byId(178).hours).toBe('By appointment');
    expect(byId(45).hours).toBe('Call for appointment');
    expect(byId(129).hours).toBe('Weekdays by appointment');
  });

  test('registering, signing up or ordering first counts the same way, as "sign up first"', () => {
    // Stilwell: "2nd & 4th Tue 2:00pm-4:00pm; Thu 6:00pm-7:00pm (drive-thru; call that day to pre-register)"
    expect(full(216, kc('2026-12-17 18:30'))).toEqual({ status: 'appointment', signUp: true });
    expect(full(216, kc('2026-12-08 15:00'))).toEqual({ status: 'appointment', signUp: true });
    expect(full(216, kc('2026-12-16 15:00'))).toEqual({ status: 'closed' });
    // "Pre-order required - call ahead" has no times.
    expect(full(116, at('Mon 10:00'))).toEqual({ status: 'appointment', signUp: true });
    expect(full(116, at('Sun 22:00'))).toEqual({ status: 'appointment', signUp: true });
    // "By appointment only (sign up online)" stays an appointment.
    expect(full(204, at('Mon 10:00'))).toEqual({ status: 'appointment' });
  });

  test('sign-up with a clock time of its own happens at the door (128, 242)', () => {
    for (const id of [128, 242]) {
      for (let hour = 0; hour < 24 * 7; hour += 1) {
        const when = new Date(at('Mon 00:00').getTime() + hour * 3600000);
        expect(full(id, when).signUp).toBeUndefined();
      }
    }
  });

  test('"no appointment" is never an appointment (219)', () => {
    expect(byId(219).hours).toBe('Open daily; no appointment');
    for (let hour = 0; hour < 24 * 7; hour += 1) {
      const when = new Date(at('Mon 00:00').getTime() + hour * 3600000);
      expect(statusOf(219, when)).not.toBe('appointment');
    }
  });

  test('the fixture holds 29 hours texts that ask for an appointment', () => {
    const asking = fixture.filter((r) => /appoint/i.test(r.hours || '') && !/no appointment/i.test(r.hours || ''));
    expect(asking).toHaveLength(29);
    // None of them is ever "open" during a range its note covers; spot-check the whole set at one busy hour.
    const open = asking.filter((r) => ['open', 'closing'].includes(status(r.hours, at('Tue 10:00')))).map((r) => r.id);
    // The three that are open are open by a walk-in segment of their own:
    // 23's food pantry, 207's Tuesday pantry (its note is the drive-through's), 211's walk-in.
    expect(open.sort((a, b) => a - b)).toEqual([23, 207, 211]);
  });
});

describe('A1h place status: beds, and what the rest of the record says', () => {
  // eslint-disable-next-line global-require
  const { placeStatus, learnServices } = require('./lib');
  beforeAll(() => learnServices(fixture));

  test('a shelter whose hours say to call reads "beds"; a hotline with the same words does not', () => {
    expect(byId(43).hours).toBe('Call for availability');
    expect(placeStatus(byId(43), at('Mon 10:00'))).toEqual({ status: 'check', beds: true });
    expect(byId(50).hours).toBe('Call for intake');
    expect(placeStatus(byId(50), at('Mon 10:00'))).toEqual({ status: 'check', beds: true });
    // Hotline for the Homeless: a crisis line, though "Shelter Placement" is among its services.
    expect(byId(60).hours).toBe('Call for availability');
    expect(placeStatus(byId(60), at('Mon 10:00'))).toEqual({ status: 'check' });
    const clinic = { id: 9001, type: 'health', services: 'Primary Care', hours: 'Call for intake', phone: '(816) 555-0100' };
    expect(placeStatus(clinic, at('Mon 10:00'))).toEqual({ status: 'check' });
  });

  test('the sixteen shelters that say to call, and no other record', () => {
    const beds = fixture.filter((r) => placeStatus(r, at('Mon 10:00')).beds).map((r) => r.id).sort((a, b) => a - b);
    expect(beds).toEqual([43, 44, 48, 49, 50, 52, 54, 79, 80, 82, 159, 160, 235, 236, 256, 257]);
  });

  test('"Call for hours" with a phone reads askHours; without one it stays plain "check"', () => {
    const asking = fixture.filter((r) => (r.hours || '').trim() === 'Call for hours');
    expect(asking).toHaveLength(52);
    const withPhone = asking.find((r) => (r.phone || '').trim());
    expect(placeStatus(withPhone, at('Mon 10:00'))).toEqual({ status: 'check', askHours: true });
    expect(placeStatus({ ...withPhone, phone: '' }, at('Mon 10:00'))).toEqual({ status: 'check' });
  });

  test('a sentence outside the hours that asks for an appointment speaks for the whole place (179)', () => {
    // Women's Employment Network: hours "Mon-Fri 9:00am-4:00pm", description "Call for an appointment or email from the website."
    expect(placeStatus(byId(179), at('Tue 10:00'))).toEqual({ status: 'appointment' });
    expect(placeStatus(byId(179), at('Tue 20:00'))).toEqual({ status: 'closed', next: { only: 'appointment' } });
  });

  test('"sign-up required" in the eligibility reads sign up first (103)', () => {
    expect(placeStatus(byId(103), at('Tue 10:00'))).toEqual({ status: 'appointment', signUp: true });
    expect(placeStatus(byId(110), at('Tue 10:00')).signUp).toBeUndefined(); // "no sign-up or registration needed"
  });

  test('"call or check before going" turns open into check (18)', () => {
    expect(placeStatus(byId(18), at('Tue 19:00'))).toEqual({ status: 'check' });
    expect(placeStatus(byId(18), at('Tue 12:00'))).toEqual({ status: 'closed' });
  });

  test('a sentence that names a service, or asks for nothing, leaves the place alone', () => {
    // 100 "Water assistance by appointment.", 21 "Walk-ins and appointments available.", 197 "Appointments encouraged.",
    // 163 "Apply online", 207 "Register for a Link2feed card"
    for (const id of [21, 100, 197, 163, 207]) {
      for (const when of [kc('2026-12-15 17:30'), kc('2026-12-16 11:30'), at('Tue 10:30')]) {
        expect(placeStatus(byId(id), when)).toMatchObject(openStatus(byId(id).hours, when));
      }
    }
  });

  test('over a week, hour by hour, the record outside the hours changes the status of 18, 103 and 179 only', () => {
    const changed = new Set();
    for (let hour = 0; hour < 24 * 7; hour += 1) {
      const when = new Date(at('Mon 00:00').getTime() + hour * 3600000);
      for (const r of fixture) {
        if (placeStatus(r, when).status !== openStatus(r.hours, when).status) changed.add(r.id);
      }
    }
    expect([...changed].sort((a, b) => a - b)).toEqual([18, 103, 179]);
  });
});

describe('A1e events in Kansas City time', () => {
  // eslint-disable-next-line global-require
  const { eventOver, eventDayLabel, eventTimeRange } = require('./lib');

  test('an event with no end is over once its Kansas City day is', () => {
    const sundayNight = { startsAt: kc('2026-12-13 23:30').toISOString() };
    expect(eventOver(sundayNight, kc('2026-12-13 23:50'))).toBe(false);
    expect(eventOver(sundayNight, kc('2026-12-14 00:10'))).toBe(true);
    const mondayMorning = { startsAt: kc('2026-12-14 08:00').toISOString(), endsAt: null };
    expect(eventOver(mondayMorning, kc('2026-12-14 21:00'))).toBe(false);
    expect(eventOver(mondayMorning, kc('2026-12-15 00:00'))).toBe(true);
  });

  test('an event with an end is over once that time has passed', () => {
    const fair = { startsAt: kc('2026-12-14 10:00').toISOString(), endsAt: kc('2026-12-14 12:00').toISOString() };
    expect(eventOver(fair, kc('2026-12-14 11:59'))).toBe(false);
    expect(eventOver(fair, kc('2026-12-14 12:00'))).toBe(true);
  });

  test('the day the clocks go back is 25 hours long, and an event at 00:05 lasts all of it', () => {
    const early = { startsAt: kc('2026-11-01 00:05').toISOString() };
    expect(eventOver(early, kc('2026-11-01 23:55'))).toBe(false);
    expect(eventOver(early, kc('2026-11-02 00:05'))).toBe(true);
  });

  test('day headers and times follow Kansas City, not the device', () => {
    const now = new Date('2026-12-14T15:00:00Z'); // Mon 9:00 in Kansas City
    expect(eventDayLabel('2026-12-14T18:00:00Z', now)).toBe('Today');
    expect(eventDayLabel('2026-12-15T04:30:00Z', now)).toBe('Today');     // Mon 22:30 there
    expect(eventDayLabel('2026-12-15T18:00:00Z', now)).toBe('Tomorrow');
    expect(eventDayLabel('2026-12-17T18:00:00Z', now)).toBe('Thursday');
    expect(eventDayLabel('2026-12-26T18:00:00Z', now)).toBe('Saturday, Dec 26');
    expect(eventTimeRange('2026-12-14T18:00:00Z')).toBe('12:00 PM');
    expect(eventTimeRange('2026-12-14T18:00:00Z', '2026-12-14T20:30:00Z')).toBe('12:00 PM – 2:30 PM');
  });
});

describe('A1f say when it opens next', () => {
  beforeAll(() => learnServices(fixture));
  const words = (id, when) => statusLabel(placeStatus(byId(id), when));
  const HOURS = Array.from({ length: 24 }, (x, h) => h);
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const everyHour = (fn) => {
    for (const day of DAYS) for (const h of HOURS) fn(at(`${day} ${String(h).padStart(2, '0')}:00`), `${day} ${h}:00`);
  };

  test('Swope: after lunch today, Monday morning from the weekend and from Friday evening', () => {
    expect(words(35, at('Mon 12:30'))).toBe('Closed · opens 1 pm');
    expect(words(35, at('Sun 22:00'))).toBe('Closed · opens Mon 8:30 am');
    expect(words(35, at('Fri 17:00'))).toBe('Closed · opens Mon 8:30 am');
    expect(words(35, at('Mon 07:00'))).toBe('Closed · opens 8:30 am');
  });

  test('an exclusion is respected: Catholic Charities at Mon 12:30 opens at 1 pm', () => {
    expect(words(86, at('Mon 12:30'))).toBe('Closed · opens 1 pm');
  });

  test('only a closed place gets an opening time', () => {
    const quiet = new Set(['check', 'unknown', 'phone', 'appointment', 'hotline', 'always', 'open', 'closing']);
    everyHour((when, label) => {
      for (const r of fixture) {
        const read = placeStatus(r, when);
        if (quiet.has(read.status) && read.next) throw new Error(`${r.id} ${r.name} at ${label}: ${read.status} with an opening time`);
        if (read.next && (read.hotline || read.season)) throw new Error(`${r.id} at ${label}: an opening time beside a hotline or a season`);
      }
    });
    expect(words(46, at('Sun 22:00'))).toBe('Closed now · Hotline 24/7');
  });

  test('a start with no end counts: TLFRC lunch at 12 pm, Hope City dinner at 7:30 pm', () => {
    expect(words(16, at('Mon 10:30'))).toBe('Closed · opens 12 pm');
    expect(words(128, at('Mon 16:00'))).toBe('Closed · opens 7:30 pm');
  });

  test('a week of the month: SouthWoods opens Saturday the 19th, and says nothing twelve days ahead', () => {
    expect(words(213, kc('2026-12-14 10:00'))).toBe('Closed · opens Sat 10 am');
    expect(words(213, kc('2026-12-07 10:00'))).toBe('Closed now');
    // Seven days exactly is the edge: Saturday the 12th at 9:59 is over seven days off, at 10:01 under.
    expect(words(213, kc('2026-12-12 09:59'))).toBe('Closed now');
    expect(words(213, kc('2026-12-12 10:01'))).toBe('Closed · opens Sat 10 am');
  });

  test('a place that takes no walk-ins never "opens"', () => {
    const closedWords = new Map();
    const ids = [30, 93, 123, 137, 154, 179, 184, 212, 220, 229, 265, 103, 216, 18, 266];
    everyHour((when) => {
      for (const id of ids) {
        const read = placeStatus(byId(id), when);
        if (read.status !== 'closed') continue;
        if (!closedWords.has(id)) closedWords.set(id, new Set());
        closedWords.get(id).add(statusLabel(read));
      }
    });
    const said = (id) => [...(closedWords.get(id) || [])];
    for (const id of [30, 93, 123, 137, 154, 179, 184, 212, 220, 229, 265]) expect([id, said(id)]).toEqual([id, ['Closed · by appointment']]);
    for (const id of [103, 216]) expect([id, said(id)]).toEqual([id, ['Closed · sign up first']]);
    expect(said(18)).toEqual(['Closed now']);
    expect(said(266)).toEqual(['Closed · by phone']);
  });

  test('ranges by appointment are passed over: Bishop Sullivan says its pantry hours', () => {
    expect(words(22, at('Sun 22:00'))).toBe('Closed · opens Mon 1 pm');
    expect(words(23, at('Sun 22:00'))).toBe('Closed · opens Mon 9 am');
  });

  test('Shelter KC between intake and check-in opens at 3:30 pm', () => {
    expect(words(47, at('Mon 15:10'))).toBe('Closed · opens 3:30 pm');
  });

  test('the opening time is always ahead, within seven days, and the place really is not closed then', () => {
    const DAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    everyHour((when, label) => {
      const now = kcClock(when);
      for (const r of fixture) {
        const { next } = placeStatus(r, when);
        if (!next || next.only) continue;
        const ahead = (next.day - now.day + 7) % 7 || (next.today ? 0 : 7);
        const then = new Date(when.getTime() + (ahead * 1440 + next.minutes - now.minutes) * 60000);
        const gap = then.getTime() - when.getTime();
        if (gap <= 0 || gap >= 7 * 86400000) throw new Error(`${r.id} at ${label}: ${JSON.stringify(next)}`);
        const read = placeStatus(r, then);
        if (read.status === 'closed') throw new Error(`${r.id} ${r.hours} at ${label}: says ${JSON.stringify(next)} but is closed then`);
      }
    });
    expect(DAY.Mon).toBe(1);
  });
});

describe('A1g holidays', () => {
  beforeAll(() => learnServices(fixture));
  const words = (id, when) => statusLabel(placeStatus(byId(id), when));
  const holiday = (date) => isHoliday(kcClock(kc(`${date} 10:00`)));

  test('the six days, by rule', () => {
    for (const date of ['2026-01-01', '2026-05-25', '2026-07-04', '2026-09-07', '2026-11-26', '2026-12-25',
      '2027-01-01', '2027-05-31', '2027-07-04', '2027-09-06', '2027-11-25', '2027-12-25', '2028-01-01']) {
      expect([date, holiday(date)]).toEqual([date, true]);
    }
  });

  test('the weekday a weekend holiday is observed on counts too', () => {
    // July 4, 2027 is a Sunday; Christmas 2027 and New Year's Day 2028 are Saturdays.
    expect(holiday('2027-07-05')).toBe(true);
    expect(holiday('2027-12-24')).toBe(true);
    expect(holiday('2027-12-31')).toBe(true);
    // July 4, 2026 is a Saturday: kept on Friday the 3rd.
    expect(holiday('2026-07-03')).toBe(true);
    // In a year when the day falls midweek, its neighbours are ordinary days.
    expect(holiday('2026-12-24')).toBe(false);
    expect(holiday('2026-12-28')).toBe(false);
    expect(holiday('2026-07-06')).toBe(false);
  });

  test('other Mondays, Thursdays and public holidays are ordinary days', () => {
    for (const date of ['2027-05-24', '2027-09-13', '2026-11-19', '2026-12-03', '2027-01-18', '2027-06-19', '2026-11-11',
      '2026-12-14', '2027-05-03', '2027-09-27']) {
      expect([date, holiday(date)]).toEqual([date, false]);
    }
    const days = [];
    for (let d = 0; d < 365; d += 1) {
      const date = new Date(Date.UTC(2026, 0, 1 + d));
      if (isHoliday({ day: date.getUTCDay(), year: 2026, month: date.getUTCMonth() + 1, date: date.getUTCDate() })) {
        days.push(date.toISOString().slice(5, 10));
      }
    }
    expect(days).toEqual(['01-01', '05-25', '07-03', '07-04', '09-07', '11-26', '12-25']);
  });

  test('isHoliday reads Kansas City\'s date, not the device\'s', () => {
    // 03:00 UTC on December 26 is still 21:00 on Christmas Day in Kansas City.
    expect(isHoliday(new Date('2026-12-26T03:00:00Z'))).toBe(true);
    expect(isHoliday(new Date('2026-12-25T03:00:00Z'))).toBe(false);
  });

  test('Swope on Christmas: holiday until its last range ends, then closed until Monday', () => {
    expect(statusOf(35, kc('2026-12-25 10:30'))).toBe('holiday');
    expect(statusOf(35, kc('2026-12-25 07:00'))).toBe('holiday');
    expect(statusOf(35, kc('2026-12-25 12:30'))).toBe('holiday');
    expect(statusOf(35, kc('2026-12-25 18:00'))).toBe('closed');
    expect(words(35, kc('2026-12-25 10:30'))).toBe('Holiday: call first');
    expect(words(35, kc('2026-12-25 18:00'))).toBe('Closed · opens Mon 8:30 am');
    // The evening before, the next opening passes over the holiday.
    expect(words(35, kc('2026-12-24 18:00'))).toBe('Closed · opens Mon 8:30 am');
    expect(words(35, kc('2026-12-23 18:00'))).toBe('Closed · opens Thu 8:30 am');
  });

  test('around the clock and hotlines read as usual', () => {
    expect(status('24/7', kc('2026-12-25 10:30'))).toBe('always');
    expect(status('24/7 hotline', kc('2026-12-25 10:30'))).toBe('hotline');
    expect(openStatus('Mon-Fri 9:00am-5:00pm; hotline 24/7', kc('2026-12-25 10:30'))).toEqual({ status: 'holiday', hotline: true });
  });

  test('on Christmas morning no record reads open or closing', () => {
    const when = kc('2026-12-25 10:30');
    const open = fixture.filter((r) => ['open', 'closing'].includes(placeStatus(r, when).status)).map((r) => r.id);
    expect(open).toEqual([]);
    const count = (s) => fixture.filter((r) => placeStatus(r, when).status === s).length;
    // The ordinary Friday before, the same minute, for the size of the change.
    const usual = fixture.filter((r) => ['open', 'closing'].includes(placeStatus(r, kc('2026-12-18 10:30')).status)).length;
    expect(count('holiday')).toBeGreaterThanOrEqual(usual);
    expect(usual).toBeGreaterThan(50);
  });

  test('a place with no hours that day, or none at all, reads as usual', () => {
    // SouthWoods is the 3rd Saturday; Christmas 2026 is a Friday.
    expect(statusOf(213, kc('2026-12-25 10:30'))).toBe('closed');
    expect(status('', kc('2026-12-25 10:30'))).toBe('unknown');
    expect(status('Call for hours', kc('2026-12-25 10:30'))).toBe('check');
    expect(status('By appointment only', kc('2026-12-25 10:30'))).toBe('appointment');
  });

  test('with no phone the badge says "may be closed": ids 8, 11, 142 and 244 on Christmas 2026', () => {
    expect(words(11, kc('2026-12-25 10:30'))).toBe('Holiday: may be closed');
    const noPhone = new Set();
    for (let h = 0; h < 24; h += 1) {
      const when = kc(`2026-12-25 ${String(h).padStart(2, '0')}:30`);
      for (const r of fixture) if (placeStatus(r, when).noPhone) noPhone.add(r.id);
    }
    expect([...noPhone].sort((a, b) => a - b)).toEqual([8, 11, 142, 244]);
  });

  test('a night keeps its own words: Project 10/20 on Christmas night', () => {
    expect(openStatus(byId(234).hours, kc('2026-12-25 22:00'))).toEqual({ status: 'check', overnight: true });
    expect(openStatus(byId(234).hours, kc('2026-12-25 03:00'))).toEqual({ status: 'check', overnight: true });
  });

  test('an ordinary week has no holiday in it', () => {
    for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
      for (const r of fixture) expect(placeStatus(r, at(`${day} 10:30`)).status).not.toBe('holiday');
    }
  });
});
