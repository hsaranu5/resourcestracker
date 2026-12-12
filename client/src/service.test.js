/**
 * A7b: a searched service shows its own hours. Each case is one of the
 * study's: the place, what was typed, the minute, and what the badge may say.
 */
import { placeStatus } from './status';
import { statusLabel } from './hours';
import { createSearch, SAME } from './search';
import { at, kc } from './testClock';
import fixture from './__fixtures__/resources.live.json';

const search = createSearch(fixture);
const byId = (id) => fixture.find((r) => r.id === id);
const read = (id, text, when, record = byId(id)) => placeStatus(record, when, text ? { search, text } : null);
const status = (id, text, when) => read(id, text, at(when)).status;
const badge = (id, text, when) => statusLabel(read(id, text, at(when)));
const HOURS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  .flatMap((day) => Array.from({ length: 24 }, (_, h) => at(`${day} ${h}:30`)));
const all = (id, text) => [...new Set(HOURS.map((when) => read(id, text, when).status))];
const found = (text) => fixture.filter((r) => search.matches(r, text));
const TIMES = ['Tue 13:00', 'Wed 13:00', 'Sat 12:15', 'Mon 10:00', 'Mon 17:15', 'Thu 12:00', 'Sun 22:00'].map(at);

describe('The Beehive (id 21): the dentist comes on Wednesdays only', () => {
  test('"dentist" reads the dental segment alone', () => {
    expect(status(21, 'dentist', 'Tue 13:00')).toBe('closed');
    expect(badge(21, 'dentist', 'Tue 13:00')).toBe('Dental: opens Wed 11 am');
    expect(status(21, 'dentist', 'Wed 13:00')).toBe('open');
    expect(badge(21, 'dentist', 'Wed 13:00')).toBe('Dental: open now');
    expect(status(21, '', 'Tue 13:00')).toBe('open');
    expect(status(21, '', 'Wed 13:00')).toBe('open');
  });

  test('"denti" reads as "dentist"', () => {
    expect(status(21, 'denti', 'Tue 13:00')).toBe('closed');
    expect(status(21, 'denti', 'Wed 13:00')).toBe('open');
  });
});

test('half typed, no place reads open that the finished word, or another word the letters can become, doesn\'t', () => {
  const bad = [];
  for (const word of ['dentist', 'clinic', 'laundry', 'clothing', 'pantry', 'food pantry', 'urgent care']) {
    for (let n = 3; n < word.length; n += 1) {
      const typed = word.slice(0, n);
      for (const when of TIMES.slice(0, 3)) {
        for (const r of found(typed)) {
          const now = placeStatus(r, when, { search, text: typed }).status;
          if (now !== 'open' && now !== 'closing') continue;
          const whole = search.readingsOf(r, typed).map((e) => placeStatus(r, when, { search, text: e }).status);
          if (!whole.some((s) => s === 'open' || s === 'closing')) bad.push([typed, r.id]);
        }
      }
    }
  }
  expect(bad).toEqual([]);
});

describe('clinics and doctors', () => {
  test('Swope Independence (id 155) is read by "Clinic Mon-Fri 8:00am-5:00pm" alone', () => {
    for (const typed of ['doctor', 'medical', 'urgent care']) expect([typed, status(155, typed, 'Mon 17:15')]).toEqual([typed, 'closed']);
    expect(status(155, '', 'Mon 17:15')).toBe('closing');
  });

  test('where only other services\' hours are listed, or a sentence gives the service its own time: check, at every hour', () => {
    for (const [text, ids] of [['electric bill', [119, 126]], ['clothes', [7]], ['dentist', [27, 139]], ['clinic', [1, 27, 20]],
      ['meal', [47]], ['rent', [86]]]) {
      for (const id of ids) expect([text, id, all(id, text)]).toEqual([text, id, ['check']]);
    }
    expect(all(86, 'electric bill')).toEqual(['check']);
    expect(badge(139, 'dentist', 'Mon 10:00')).toBe('Dental: check hours');
    expect(badge(47, 'meal', 'Mon 10:00')).toBe('Meals: check hours');
    expect(badge(20, 'clinic', 'Mon 10:00')).toBe('Clinic: check hours');
    expect(badge(86, 'rent', 'Mon 10:00')).toBe('Rent: check hours');
    for (const id of [20, 47, 86]) expect([id, status(id, '', 'Mon 10:00')]).toEqual([id, 'open']);
  });

  test('"hiv testing" is one service, and id 27 keeps its own status', () => {
    for (const when of TIMES) expect(read(27, 'hiv testing', when)).toEqual(read(27, '', when));
  });
});

describe('a service the text gives by appointment', () => {
  test('rent and eviction at Seton Center (139) and Bishop Sullivan (22, 23)', () => {
    for (const typed of ['rent', 'eviction']) {
      expect(status(139, typed, 'Mon 10:00')).toBe('appointment');
      expect(badge(139, typed, 'Mon 10:00')).toBe('Rent: by appointment');
      const first = byId(23).hours.split(';')[0];
      expect(status(23, typed, 'Mon 10:00')).toBe(placeStatus({ ...byId(23), id: -23, hours: first }, at('Mon 10:00')).status);
      expect(['open', 'closing']).not.toContain(status(23, typed, 'Mon 10:00'));
      const first22 = byId(22).hours.split(';')[0];
      expect(status(22, typed, 'Mon 14:00')).toBe(placeStatus({ ...byId(22), id: -22, hours: first22 }, at('Mon 14:00')).status);
      expect(['open', 'closing']).not.toContain(status(22, typed, 'Mon 14:00'));
    }
    expect(status(23, '', 'Mon 10:00')).toBe('open');
    expect(status(139, '', 'Mon 10:00')).toBe('open');
  });

  test('at every hour: utilities and clothes at 139, the pantry at 187, water at 100', () => {
    for (const [text, id] of [['electric bill', 139], ['clothes', 139], ['pantry', 187], ['water', 100]]) {
      expect([text, id, all(id, text)]).toEqual([text, id, ['appointment']]);
    }
    expect(badge(139, 'electric bill', 'Mon 10:00')).toBe('Utilities: by appointment');
    expect(badge(139, 'clothes', 'Mon 10:00')).toBe('Clothes: by appointment');
    expect(badge(100, 'water', 'Mon 10:30')).toBe('Water: by appointment');
    expect(badge(187, 'pantry', 'Mon 10:30')).toBe('Pantry: by appointment');
    expect(status(100, '', 'Mon 10:30')).toBe('open');
    const copy = { ...byId(100), id: -100, hours: `${byId(100).hours}; Clothing Wed by appointment` };
    expect(read(-100, 'water', at('Mon 10:30'), copy).status).toBe('appointment');
  });

  test('mail at Hope Faith (id 20): sign up first, at every hour', () => {
    expect(all(20, 'mail')).toEqual(['appointment']);
    expect(badge(20, 'mail', 'Mon 10:00')).toBe('Mail: sign up first');
  });
});

describe('laundry', () => {
  test('TLFRC (id 3): days with no time take the place\'s own hours', () => {
    expect(status(3, 'laundry', 'Mon 10:00')).toBe('closed');
    expect(badge(3, 'laundry', 'Mon 10:00')).toBe('Laundry: opens Tue 8:30 am');
    expect(status(3, 'laundry', 'Tue 10:00')).toBe('open');
  });

  test('Hope Faith (id 20) is read by "Laundry Mon-Fri 9:00am-12:00pm" alone', () => {
    expect(status(20, 'laundry', 'Mon 10:00')).toBe('open');
    expect(status(20, 'laundry', 'Mon 12:30')).toBe('check');   // the campus is open; the laundry's own hours are over
    expect(status(20, 'laundry', 'Mon 15:00')).toBe('closed');
    expect(search.scoped(byId(20), 'laundry')[0].picks.map((i) => search.segments(byId(20).hours)[i]))
      .toEqual(['Laundry Mon-Fri 9:00am-12:00pm']);
  });
});

describe('meals', () => {
  test('TLFRC (id 3): the lunch has its own time in a bracket', () => {
    for (const typed of ['meal', 'lunch', 'somewhere to eat']) {
      expect(found(typed).map((r) => r.id)).toContain(3);
      for (const when of ['Mon 9:00', 'Mon 12:30', 'Mon 14:15']) expect([typed, when, status(3, typed, when)]).toEqual([typed, when, 'check']);
      expect(status(3, typed, 'Mon 15:00')).toBe('closed');
      expect(badge(3, typed, 'Mon 15:00')).toMatch(/: opens Tue 12 pm$/);
    }
    for (const typed of ['', 'shower']) {
      expect(status(3, typed, 'Mon 9:00')).toBe('open');
      expect(status(3, typed, 'Mon 12:30')).toBe('open');
    }
  });

  test('Trinity UMC (id 14): "(with pantry)" and "(lunch only)"', () => {
    for (const [typed, name] of [['pantry', 'Pantry'], ['laundry', 'Laundry']]) {
      expect(status(14, typed, 'Sat 12:15')).toBe('closed');
      expect(badge(14, typed, 'Sat 12:15')).toBe(`${name}: opens Mon 12 pm`);
      expect(status(14, typed, 'Mon 12:15')).toBe('closing');
    }
    expect(status(14, 'lunch', 'Sat 12:15')).toBe('closing');
    expect(status(14, 'lunch', 'Mon 12:15')).toBe('check');
    for (const typed of ['', 'food']) {
      expect(status(14, typed, 'Sat 12:15')).toBe('closing');
      expect(status(14, typed, 'Mon 12:15')).toBe('closing');
    }
  });

  test('places that list only one meal keep their own status; Hope City (id 128) follows its meals', () => {
    for (const typed of ['meal', 'soup kitchen', 'somewhere to eat']) {
      for (const id of [6, 7, 8, 10, 13, 18]) {
        for (const when of TIMES) expect([typed, id, read(id, typed, when).status]).toEqual([typed, id, read(id, '', when).status]);
      }
      expect(status(128, typed, 'Mon 12:15')).toBe('closing');
      expect(status(128, typed, 'Wed 13:15')).toBe('closed');
    }
  });

  test('"food pantry": the pantry segment alone, and never "Hours differ by service"', () => {
    for (const r of found('food pantry')) {
      for (const when of TIMES) expect(statusLabel(placeStatus(r, when, { search, text: 'food pantry' }))).not.toBe('Hours differ by service');
    }
    for (const id of [12, 17, 128, 138]) {
      const picks = search.scoped(byId(id), 'food pantry');
      expect(picks.length).toBe(1);
      for (const i of picks[0].picks) expect([id, /pantry|grocer|food/i.test(search.segments(byId(id).hours)[i])]).toEqual([id, true]);
    }
    expect(status(187, 'food pantry', 'Mon 10:00')).toBe('appointment');
  });

  test('"food" and the general hours', () => {
    expect(status(19, 'food', 'Thu 12:00')).toBe('check');
    expect(placeStatus(byId(131), kc('2026-12-05 10:00'), { search, text: 'food' }).status).toBe('closed');
    expect(status(211, 'food', 'Mon 11:00')).toBe('open');
    expect(placeStatus(byId(196), kc('2026-12-08 12:30'), { search, text: 'food' }).status).toBe('open');
    expect(status(11, 'food', 'Mon 9:05')).toBe('open');
    expect(badge(11, 'food', 'Mon 9:05')).toBe('Food: open now');
    expect(status(11, 'food', 'Mon 10:20')).toBe('check');
  });
});

describe('two services typed', () => {
  test('LifeConnection (id 131): only one of the two is open', () => {
    for (const day of ['2026-12-05 10:00', '2026-12-19 10:00']) {
      const r = placeStatus(byId(131), kc(day), { search, text: 'food clothes' });
      expect([day, r.status, statusLabel(r)]).toEqual([day, 'check', 'Hours differ by service']);
    }
  });

  test('Linwood (id 132) at Sat 11:05, when both run: closing, because the clothes end at 12', () => {
    expect(status(132, 'food clothes', 'Sat 11:05')).toBe('closing');
    expect(search.scoped(byId(132), 'toiletries')[0].picks.map((i) => search.segments(byId(132).hours)[i]))
      .toEqual(['Clothes, toiletries & housewares Sat 10:00am-12:00pm']);
  });
});

describe('what changes nothing', () => {
  test('a name, a city, or who a place is for', () => {
    for (const typed of ['hope house', 'olathe', 'women shelter']) {
      for (const r of found(typed)) {
        for (const when of TIMES) expect([typed, r.id, placeStatus(r, when, { search, text: typed })]).toEqual([typed, r.id, placeStatus(r, when)]);
      }
    }
    // "Shower" is a service: the badge may name it, and the status is the place's own.
    expect(found('women shower').length).toBeGreaterThan(0);
    for (const r of found('women shower')) {
      for (const when of HOURS) expect([r.id, placeStatus(r, when, { search, text: 'women shower' }).status]).toEqual([r.id, placeStatus(r, when).status]);
    }
  });

  test('one or two letters name no service yet', () => {
    for (const typed of ['d', 'de', 'fo', 'la']) {
      for (const when of TIMES.slice(0, 2)) expect(read(21, typed, when)).toEqual(read(21, '', when));
    }
  });

  test('every service a record lists, in its own words: the place is found, and never "Hours differ by service"', () => {
    const bad = [];
    for (const r of fixture) {
      for (const entry of (r.services || '').split(';').map((x) => x.trim().toLowerCase()).filter(Boolean)) {
        if (!search.matches(r, entry)) bad.push([r.id, entry, 'not found']);
        for (const when of TIMES) {
          if (statusLabel(placeStatus(r, when, { search, text: entry })) === 'Hours differ by service') bad.push([r.id, entry, 'differ']);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

test('words that mean the same give every place the same status at every hour of a week', () => {
  const bad = [];
  for (const [a, b] of [['urgent care', 'clinic'], ['walk in clinic', 'clinic'], ['clinics', 'clinic'], ['doctors', 'clinic'],
    ['dentists', 'dentist'], ['teeth', 'dentist'], ['food pantry', 'pantry'], ['food bank', 'pantry'], ['groceries', 'pantry'],
    ['medical', 'clinic'], ['primary care', 'clinic'], ['lunches', 'lunch'], ['soup kitchen', 'meal'], ['eat', 'meal'],
    ['hot meals', 'meal'], ['evictions', 'rent']]) {
    for (const r of found(a)) {
      if (!search.matches(r, b)) continue;
      for (const when of HOURS) {
        const one = placeStatus(r, when, { search, text: a }).status;
        const two = placeStatus(r, when, { search, text: b }).status;
        if (one !== two) { bad.push([a, b, r.id, one, two]); break; }
      }
    }
  }
  expect(bad).toEqual([]);
  expect(Object.keys(SAME).length).toBeGreaterThan(50);
});
