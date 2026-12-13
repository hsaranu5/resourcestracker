/**
 * Open-now detection from the free-text hours the records carry:
 *
 *   "Mon-Fri 8:30am-12:00pm & 1:00pm-4:00pm"
 *   "Mon-Fri 9:30am-2:30pm or Sat 9:30am-11:00am"
 *   "Mon-Thu 9:00am-3:30pm (closed 12:00pm-1:00pm)"
 *   "Intake daily 9:00am-3:00pm; check in 3:30pm-5:00pm"
 *   "Dec 1-Mar 31, nightly 6:00pm-8:00am"
 *   "Dinner Mon & Fri 7:30pm"
 *   "2nd & 4th Tue 2:00pm-4:00pm"
 *   "Sat 9:00am-11:00am (3rd Sat 10:00am-12:00pm)"
 *   "Mon-Fri 9:00am-5:00pm; Sat 8:00am-12:00pm (by appointment)"
 *   "Tue, Wed, Fri & Sat 11:00am-4:00pm; hotline 24/7"
 *   "24/7"
 *
 * A wrong "Open now" costs someone a bus fare and a closed door, so every rule
 * here leans the same way: when the text can't be read for certain, the answer
 * is "check", never "open".
 *
 * Everything is worked out in Kansas City time, whatever zone the device is
 * set to: the hours are Kansas City's.
 */

// ---------------------------------------------------------------------------
// The clock: Kansas City's weekday, minute and date.
//
// One formatter, built once. A formatter with a timeZone costs about 20 µs to
// build, and a full list asks for 267 statuses per render.
// ---------------------------------------------------------------------------

const KC_ZONE = 'America/Chicago';
const WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

let kcFormatter = null;
try {
  kcFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: KC_ZONE,
    weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', hour12: false
  });
  kcFormatter.formatToParts(new Date());
} catch (e) {
  // A browser without time zone data: fall back to the device's own clock.
  kcFormatter = null;
}

/**
 * Kansas City's wall clock at an instant:
 * { day 0-6 (Sunday 0), minutes since midnight, year, month 1-12, date, ms }.
 */
export const kcClock = (at = new Date()) => {
  const date = at instanceof Date ? at : new Date(at);
  if (kcFormatter) {
    const part = {};
    for (const p of kcFormatter.formatToParts(date)) part[p.type] = p.value;
    return {
      day: WEEKDAY_INDEX[part.weekday],
      // Some engines write midnight as hour 24.
      minutes: (Number(part.hour) % 24) * 60 + Number(part.minute),
      year: Number(part.year),
      month: Number(part.month),
      date: Number(part.day),
      ms: date.getTime()
    };
  }
  return {
    day: date.getDay(),
    minutes: date.getHours() * 60 + date.getMinutes(),
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    date: date.getDate(),
    ms: date.getTime()
  };
};

/** Kansas City's calendar date at an instant, as a day count: two instants on the same local day give the same number. */
export const kcDayNumber = (at = new Date()) => {
  const c = kcClock(at);
  return Math.round(Date.UTC(c.year, c.month - 1, c.date) / 86400000);
};

/** Options for toLocale*String that put the result in Kansas City time ({} where the browser can't). */
export const kcZone = kcFormatter ? { timeZone: KC_ZONE } : {};

/** A date in Kansas City, written out: "Monday, December 14, 2026". */
export const kcLongDate = (at) => new Date(at).toLocaleDateString('en-US', {
  weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', ...kcZone
});

/** A clock as given, or one made from a Date (or from now). */
const asClock = (clock) => (clock && typeof clock.minutes === 'number' ? clock : kcClock(clock || new Date()));

// ---------------------------------------------------------------------------
// Reading the text.
//
// The hours are cut into segments at ";". Inside a segment, each group of days
// is paired with the time ranges that follow it, so "Mon-Fri 9:30am-2:30pm or
// Sat 9:30am-11:00am" is two pairs, not Monday to Saturday with one range.
// ---------------------------------------------------------------------------

const DAY_INDEX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
// A weekday, short or long ("Tue", "Tues", "Tuesday", "Tuesdays"), and nothing
// that merely starts like one ("Monthly", "Saturated").
const DAY = '(sun|mon|tue|wed|thu|fri|sat)(?:s|sday|nesday|r|rs|rsday|urday|day)?s?';
const CLOCK = '(\\d{1,2})(?::(\\d{2}))?\\s*(?:([ap])\\.?m\\b\\.?)?';
const DASH = '\\s*(?:-|–|—|to|until|till)\\s*';
// A week of the month. It counts only right before a weekday ("2nd & 4th Tue",
// "1st Saturday of each month"): "(first 30 people each day)" names no week.
const ORDINAL = '(?:1st|2nd|3rd|4th|5th|first|second|third|fourth|fifth|last)';
const ORDINAL_INDEX = {
  '1st': 1, first: 1, '2nd': 2, second: 2, '3rd': 3, third: 3, '4th': 4, fourth: 4, '5th': 5, fifth: 5, last: 'last'
};

// Tried in this order at each position of a segment; the first that fits wins.
// All sticky, so each is anchored where the scan stands.
const MATCHERS = [
  ['range', new RegExp(`${CLOCK}${DASH}(\\d{1,2})(?::(\\d{2}))?\\s*([ap])\\.?m\\b\\.?`, 'iy')],
  ['weekOfMonth', new RegExp(`\\b(${ORDINAL}(?:\\s*(?:,|&|and)\\s*${ORDINAL})*)\\s+${DAY}\\b`, 'iy')],
  ['dayRange', new RegExp(`\\b${DAY}\\b\\.?${DASH}${DAY}\\b`, 'iy')],
  ['day', new RegExp(`\\b${DAY}\\b`, 'iy')],
  ['everyDay', /\b(?:daily|every\s*day|nightly|7\s*days(?:\s+a\s+week)?)\b/iy],
  ['weekdays', /\bweekdays\b/iy],
  ['weekends', /\bweekends\b/iy],
  // A start with no end: "Dinner Mon & Fri 7:30pm". It needs its am or pm.
  ['time', /(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b\.?/iy]
];

const toMinutes = (hour, minute, meridiem) => {
  let h = parseInt(hour, 10) % 24;
  const m = minute ? parseInt(minute, 10) : 0;
  const mer = (meridiem || '').toLowerCase();
  if (mer === 'p' && h < 12) h += 12;
  if (mer === 'a' && h === 12) h = 0;
  return h * 60 + m;
};

/** "10:00-4:00pm": a start with no am/pm takes the end's, or the other half when that would run backwards. */
const readRange = (m) => {
  const end = toMinutes(m[4], m[5], m[6]);
  let start = toMinutes(m[1], m[2], m[3] || m[6]);
  if (!m[3] && start >= end) start = toMinutes(m[1], m[2], m[6].toLowerCase() === 'p' ? 'a' : 'p');
  return { start, end };
};

const scan = (text) => {
  const tokens = [];
  let i = 0;
  while (i < text.length) {
    let hit = null;
    // A number is read from its first digit, never from the middle ("1200 Energy Center Dr").
    const midNumber = i > 0 && /[\d:]/.test(text[i - 1]) && /\d/.test(text[i]);
    if (!midNumber) {
      for (const [type, re] of MATCHERS) {
        re.lastIndex = i;
        const m = re.exec(text);
        if (m && m[0].length > 0) { hit = { type, m }; break; }
      }
    }
    if (hit) {
      hit.at = i;
      tokens.push(hit);
      i += hit.m[0].length;
    } else {
      i += 1;
    }
  }
  return tokens;
};

const newPair = () => ({ days: new Map(), ranges: [], starts: [] });

// days: weekday -> null (every week) or the set of weeks of the month it is on.
const addDays = (pair, from, to = from) => {
  let d = from;
  pair.days.set(d, null);
  while (d !== to) {
    d = (d + 1) % 7;
    pair.days.set(d, null);
  }
};

const addWeekOfMonth = (pair, m) => {
  const day = DAY_INDEX[m[2].toLowerCase()];
  const weeks = pair.days.get(day) || new Set();
  for (const word of m[1].toLowerCase().match(new RegExp(ORDINAL, 'g'))) weeks.add(ORDINAL_INDEX[word]);
  pair.days.set(day, weeks);
};

/** The day groups of one stretch of text, each with the ranges written after it. */
const readPairs = (text) => {
  const pairs = [];
  let current = null;
  const forDays = () => {
    // A weekday after a time starts the next pair: "… 2:30pm or Sat 9:30am-11:00am".
    if (!current || current.ranges.length > 0 || current.starts.length > 0) {
      current = newPair();
      pairs.push(current);
    }
    return current;
  };
  const forTimes = () => {
    if (!current) {
      current = newPair();
      pairs.push(current);
    }
    return current;
  };
  for (const { type, m } of scan(text)) {
    if (type === 'range') {
      forTimes().ranges.push(readRange(m));
    } else if (type === 'time') {
      forTimes().starts.push(toMinutes(m[1], m[2], m[3]));
    } else if (type === 'weekOfMonth') {
      addWeekOfMonth(forDays(), m);
    } else if (type === 'dayRange') {
      addDays(forDays(), DAY_INDEX[m[1].toLowerCase()], DAY_INDEX[m[2].toLowerCase()]);
    } else if (type === 'day') {
      addDays(forDays(), DAY_INDEX[m[1].toLowerCase()]);
    } else if (type === 'everyDay') {
      addDays(forDays(), 0, 6);
    } else if (type === 'weekdays') {
      addDays(forDays(), 1, 5);
    } else if (type === 'weekends') {
      addDays(forDays(), 6, 0);
    }
  }
  return pairs;
};

/** Take the excluded stretches ("closed 12:00pm-1:00pm") out of a pair's ranges. */
const cutOut = (ranges, exclusions) => {
  let out = ranges;
  for (const x of exclusions) {
    const next = [];
    for (const r of out) {
      if (x.end <= r.start || x.start >= r.end) {
        next.push(r);
      } else {
        if (x.start > r.start) next.push({ start: r.start, end: x.start });
        if (x.end < r.end) next.push({ start: x.end, end: r.end });
      }
    }
    out = next;
  }
  return out;
};

const ALWAYS = /24\s*\/\s*7|24\s*hours/i;
// A 24/7 item that is a phone line, not a door: "24/7 hotline".
const PHONE_LINE = /\b(?:hot ?line|help ?line|crisis line|phone|call|text)\b/i;

// Notes that mean nobody just walks in. "No appointment" says the opposite.
const APPOINTMENT = /\bappoint/i;
const NO_APPOINTMENT = /\b(?:no|without an?) appointments?\b/i;
const BY_PHONE = /\bby phone\b/i;
// A request to register, sign up or order before coming. With a clock time of
// its own ("sign-up 1:00pm") it happens at the door, and "no registration
// needed" says the opposite.
const SIGN_UP = /\b(?:sign-?up|pre-?registration|registration|pre-?order)s? (?:is |are )?(?:required|needed)|\brequires? (?:signing up|sign-?up|(?:pre-?)?registration)|\b(?:must|call(?: that day)? to|please) (?:pre-?)?(?:register|order|sign up)/i;
const SIGN_UP_AT_THE_DOOR = /\b(?:sign-?up|register|registration) (?:at )?\d{1,2}(?::\d\d)? ?(?:am|pm)/i;
const NO_SIGN_UP = /\bno (?:sign-?up|(?:pre-?)?registration|pre-?order)s?\b/i;

/** Whether a text asks people to sign up, register or order before they come. */
export const asksSignUp = (text, hours = text) =>
  SIGN_UP.test(text || '') && !NO_SIGN_UP.test(text || '') && !SIGN_UP_AT_THE_DOOR.test(hours || '');

// Words that say how or when, not what: a segment made only of these (beside
// its days and times) names no service of its own.
const NOT_A_SERVICE = new Set((
  'by only call for an a required needed appointment appointments phone and or from to at on the of each every ' +
  'month open hours ahead'
).split(' '));

/** Whether a segment names a service of its own: "Food Pantry Mon-Thu …", "Drive-through Thu …". */
const namesService = (segment) => {
  const main = segment.replace(/\(([^)]*)\)?/g, ' ');
  let rest = '';
  let from = 0;
  for (const token of scan(main)) {
    rest += `${main.slice(from, token.at)} `;
    from = token.at + token.m[0].length;
  }
  rest += main.slice(from);
  return (rest.toLowerCase().match(/[a-z]{2,}/g) || []).some((word) => !NOT_A_SERVICE.has(word));
};

// Rhythms the text doesn't pin to a date: the segment is "check" during its own
// hours on its own days, and closed outside them. "(one visit per month)" is
// about the visitor, not the opening, and is none of these.
const UNPINNED = /\b(?:every other|bi-?weekly|alternat(?:e|ing)|last \d+ weeks?)\b/i;
const MONTHLY = /\b(?:monthly|once a month|of (?:each|the|every) month)\b/i;

const MONTH_INDEX = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
// A season written in front of the days: "Dec 1-Mar 31, nightly 6:00pm-8:00am".
const SEASON = new RegExp(`^\\s*${MONTH}\\s+(\\d{1,2})${DASH}${MONTH}\\s+(\\d{1,2})\\s*[,:]?`, 'i');

const parseSegment = (segment) => {
  let season = null;
  const text = segment.replace(SEASON, (all, m1, d1, m2, d2) => {
    season = {
      from: MONTH_INDEX[m1.toLowerCase()] * 100 + Number(d1),
      to: MONTH_INDEX[m2.toLowerCase()] * 100 + Number(d2)
    };
    return ' ';
  });

  // Brackets hold either an exclusion or a remark; the pairs are read without them.
  const brackets = [];
  const main = text.replace(/\(([^)]*)\)?/g, (all, inside) => {
    brackets.push(inside);
    return ' ';
  });

  const pairs = readPairs(main);
  const exclusions = [];   // stretches of the day taken out: "closed 12:00pm-1:00pm"
  const daysOff = [];      // dates taken out: "except 2nd Sat"
  const overrides = [];    // dates with hours of their own: "(3rd Sat 10:00am-12:00pm)"
  for (const inside of brackets) {
    const tokens = scan(inside);
    const ranges = tokens.filter((t) => t.type === 'range').map((t) => readRange(t.m));
    const starts = tokens.filter((t) => t.type === 'time').map((t) => toMinutes(t.m[1], t.m[2], t.m[3]));
    const namesWeek = tokens.some((t) => t.type === 'weekOfMonth');
    if (/^\s*(?:closed|except)\b/i.test(inside)) {
      if (ranges.length > 0) {
        // "closed 12:00pm-1:00pm", "closed for lunch 12:30pm-1:00pm"
        exclusions.push(...ranges);
      } else {
        // "except 2nd Sat", "closed 4th Wednesday of each month"
        daysOff.push(...readPairs(inside).map((p) => p.days));
      }
    } else if (namesWeek && ranges.length > 0) {
      overrides.push(...readPairs(inside).filter((p) => p.ranges.length > 0));
    } else if ((ranges.length > 0 || starts.length > 0) && !pairs.some((p) => p.ranges.length > 0 || p.starts.length > 0)) {
      // The only times stand in the bracket: "(doors 6:30pm-7:00am when open)",
      // "Food pantry Wed (sign-up 1:00pm, distribution 3:00pm)".
      const pair = pairs[pairs.length - 1] || newPair();
      if (!pairs.includes(pair)) pairs.push(pair);
      pair.ranges.push(...ranges);
      pair.starts.push(...starts);
    }
  }
  const weekNamed = pairs.some((p) => [...p.days.values()].some(Boolean)) || daysOff.length > 0 || overrides.length > 0;
  const unpinned = UNPINNED.test(text) || (MONTHLY.test(text) && !weekNamed);
  for (const pair of pairs) {
    pair.season = season;
    pair.unpinned = unpinned;
    pair.daysOff = daysOff;
    pair.overrides = overrides;
    // A range that ends before it starts runs past midnight.
    pair.nights = pair.ranges.filter((r) => r.end <= r.start);
    pair.ranges = cutOut(pair.ranges.filter((r) => r.end > r.start), exclusions);
    // A start with no end counts only where no range says more:
    // "Mon-Fri 8:30am-2:30pm (lunch at 12pm)" keeps its range alone.
    if (pair.ranges.length > 0 || pair.nights.length > 0) pair.starts = [];
  }
  return pairs;
};

const parseCache = new Map();

const timed = (pair) => pair.ranges.length > 0 || pair.nights.length > 0 || pair.starts.length > 0;

/**
 * The whole hours text, read once:
 *   pairs     day groups with their times (and all-day notes: "Tue by appointment")
 *   always    a 24/7 item that isn't a phone line
 *   hotline   a 24/7 phone line
 *   timed     some segment gives a time
 *   only      with no time anywhere, what the text asks for: 'appointment' or 'phone'
 *   signUp    the text asks people to sign up, register or order first
 */
export const parseHours = (hours) => {
  const cached = parseCache.get(hours);
  if (cached) return cached;

  const parsed = { always: false, hotline: false, timed: false, only: null, signUp: asksSignUp(hours), pairs: [] };
  const segments = [];
  let lastDays = null;
  let index = -1;   // counts every piece that isn't empty, as search.js's segments() does
  for (const text of hours.split(/;|\n/)) {
    if (!text.trim()) continue;
    index += 1;
    if (ALWAYS.test(text)) {
      if (PHONE_LINE.test(text)) parsed.hotline = true; else parsed.always = true;
      continue;
    }
    const pairs = parseSegment(text);
    for (const pair of pairs) {
      if (pair.days.size > 0) {
        lastDays = pair.days;
      } else if (lastDays) {
        // Times with no days of their own take the days of the nearest earlier
        // segment that has any: "Intake daily 9:00am-3:00pm; check in 3:30pm-5:00pm".
        pair.days = lastDays;
        pair.inherited = true;
      } else {
        // No days anywhere before it: the times are known, the days are not.
        pair.noDays = true;
      }
    }
    const appointment = APPOINTMENT.test(text) && !NO_APPOINTMENT.test(text);
    segments.push({
      index,
      kept: [],
      pairs,
      note: appointment ? 'appointment' : BY_PHONE.test(text) ? 'phone' : null,
      labelled: namesService(text),
      timed: pairs.some(timed),
      named: pairs.some((p) => p.days.size > 0 && !p.inherited)
    });
  }

  // A note at the end of the text ("…; Sat 8:00am-12:00pm (appointments
  // required)") lands in the last segment only. When that segment names no
  // service of its own, the note is about the whole text, and covers every
  // segment that names none either.
  const last = segments[segments.length - 1];
  const whole = last && last.note && !last.labelled && (last.timed || !last.named) ? last.note : null;

  for (const segment of segments) {
    const note = segment.note || (whole && !segment.labelled ? whole : null);
    if (segment.timed) parsed.timed = true;
    for (const pair of segment.pairs) {
      // A segment with no time at all ("Laundry Tue-Thu") says nothing about now.
      if (!timed(pair)) continue;
      pair.note = note;
      parsed.pairs.push(pair);
      segment.kept.push(pair);
    }
    // Beside segments with hours, a note with no time counts only on the days
    // it names, all that day ("Tue by appointment"), and decides nothing when
    // it names none ("pantry boxes by appointment").
    if (segment.note && !segment.timed) {
      for (const pair of segment.pairs) {
        if (pair.days.size > 0 && !pair.inherited) {
          const allDay = { ...pair, allDay: true, note: segment.note };
          parsed.pairs.push(allDay);
          segment.kept.push(allDay);
        }
      }
      if (!parsed.only || segment.note === 'appointment') parsed.only = segment.note;
    }
  }
  parsed.segments = segments;
  parseCache.set(hours, parsed);
  return parsed;
};

/** The weekdays two sets of days share, with the weeks of the month of whichever names them. */
const sharedDays = (a, b) => {
  const days = new Map();
  for (const [day, weeks] of a) {
    if (b.has(day)) days.set(day, b.get(day) || weeks);
  }
  return days;
};

/**
 * The same text read through some of its segments only: a searched service
 * reads the segments that name it (A7b, status.js). `picked` and `own` are
 * sets of segment numbers, counted as the text is cut at ";".
 *
 * Days were worked out for the whole text first, so a picked segment keeps
 * the days it took from an earlier one. A picked segment with days and no
 * time ("Laundry Tue-Thu") takes the times of the `own` segments, the
 * place's general hours, on those days.
 */
export const pickSegments = (hours, picked, own = new Set()) => {
  const whole = parseHours(hours);
  const part = { always: false, hotline: false, timed: false, only: null, signUp: whole.signUp, pairs: [] };
  const ownPairs = whole.segments.filter((segment) => own.has(segment.index))
    .reduce((all, segment) => all.concat(segment.kept.filter((pair) => !pair.allDay)), []);
  for (const segment of whole.segments) {
    if (!picked.has(segment.index)) continue;
    part.pairs.push(...segment.kept);
    if (segment.timed) {
      part.timed = true;
    } else if (segment.note) {
      if (!part.only || segment.note === 'appointment') part.only = segment.note;
    } else {
      for (const pair of segment.pairs) {
        if (pair.days.size === 0 || pair.inherited) continue;
        for (const general of ownPairs) {
          const days = sharedDays(pair.days, general.days);
          if (days.size > 0) {
            part.pairs.push({ ...general, days });
            part.timed = true;
            part.borrowed = true;
          }
        }
      }
    }
  }
  return part;
};

// How close to closing time we start warning, in minutes.
const CLOSING_SOON_MIN = 60;

// A start time with no end ("Dinner Mon & Fri 7:30pm") is "check" for this
// long from that start: long enough for a meal line or a sign-up. Our choice.
const START_ONLY_MIN = 120;

/** Whether a set of days (weekday -> weeks of the month) holds a date. */
const daysHold = (days, when) => {
  if (!days.has(when.day)) return false;
  const weeks = days.get(when.day);
  if (!weeks) return true;
  if (weeks.has(Math.ceil(when.date / 7))) return true;
  // "last": no later date of this month falls on the same weekday.
  return weeks.has('last') && when.date + 7 > new Date(Date.UTC(when.year, when.month, 0)).getUTCDate();
};

/** Whether a pair runs on a date: its weekday, its week of the month, and no "except" for it. */
const pairOn = (pair, when) =>
  (pair.noDays || daysHold(pair.days, when)) && !pair.daysOff.some((days) => daysHold(days, when));

/** The ranges a pair keeps on a date: its own, or that date's own ("(3rd Sat 10:00am-12:00pm)"). */
const rangesOn = (pair, when) => {
  const special = pair.overrides.filter((o) => daysHold(o.days, when));
  return special.length > 0 ? special.reduce((all, o) => all.concat(o.ranges), []) : pair.ranges;
};

/** Whether a date falls in a season, which may wrap the new year (Dec 1 to Mar 31). */
const inSeason = (season, when) => {
  if (!season) return true;
  const md = when.month * 100 + when.date;
  return season.from <= season.to ? md >= season.from && md <= season.to : md >= season.from || md <= season.to;
};

/** A clock's calendar date moved on by whole days, as { day, year, month, date }. */
const dayAfter = (clock, days) => {
  const d = new Date(Date.UTC(clock.year, clock.month - 1, clock.date + days));
  return { day: d.getUTCDay(), year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, date: d.getUTCDate() };
};

// The three holidays with a fixed date. On a Saturday they are kept the Friday
// before, on a Sunday the Monday after, and offices close on that day too.
const FIXED_HOLIDAYS = [[1, 1], [7, 4], [12, 25]];
const falls = (when, [month, date]) => when.month === month && when.date === date;

/**
 * Whether a Kansas City date is one of the six holidays most places close for:
 * New Year's Day, Memorial Day, July 4, Labor Day, Thanksgiving and Christmas,
 * or the weekday on which New Year's Day, July 4 or Christmas is observed.
 * Worked out by rule, so there is no table to keep up each year.
 *
 * Martin Luther King Day, Juneteenth, Veterans Day and the like are left out
 * on purpose: no record says who closes then, and a warning on every card for
 * five more days would mostly be wrong. The few public offices can therefore
 * read "Open now" on such a day.
 */
export const isHoliday = (clock) => {
  // A clock, a bare date ({ day, year, month, date }) or a Date.
  const when = clock && typeof clock.year === 'number' ? clock : asClock(clock);
  if (FIXED_HOLIDAYS.some((h) => falls(when, h))) return true;
  if (when.day === 5 && FIXED_HOLIDAYS.some((h) => falls(dayAfter(when, 1), h))) return true;
  if (when.day === 1 && FIXED_HOLIDAYS.some((h) => falls(dayAfter(when, -1), h))) return true;
  const lastOfMonth = new Date(Date.UTC(when.year, when.month, 0)).getUTCDate();
  // Memorial Day: the last Monday of May. Labor Day: the first Monday of September.
  if (when.month === 5 && when.day === 1 && when.date + 7 > lastOfMonth) return true;
  if (when.month === 9 && when.day === 1 && when.date <= 7) return true;
  // Thanksgiving: the fourth Thursday of November.
  return when.month === 11 && when.day === 4 && Math.ceil(when.date / 7) === 4;
};

/** When the stretch that is open now ends, following on into any range that takes over before it does. */
const openUntil = (ranges, now) => {
  let end = -1;
  for (const r of ranges) if (now >= r.start && now < r.end && r.end > end) end = r.end;
  let grew = true;
  while (grew) {
    grew = false;
    for (const r of ranges) {
      if (r.start <= end && r.end > end) {
        end = r.end;
        grew = true;
      }
    }
  }
  return end;
};

/**
 * What the hours say about this minute: { status, hotline, overnight, season, signUp }.
 *
 *   always       24/7, and not just a phone line
 *   open         open right now
 *   closing      open, and within CLOSING_SOON_MIN of closing
 *   hotline      the only hours are a 24/7 phone line
 *   check        can't be read for certain: times with no days, a start with
 *                no end, a rhythm with no date ("every other week"), no times
 *                at all, or a range that runs past midnight (overnight: true),
 *                which is never called open or closed
 *   appointment  the current hours are by appointment (signUp: true when the
 *                text asks people to register, sign up or order first)
 *   phone        the current hours are by phone only
 *   holiday      one of the six holidays (isHoliday), on a place with hours
 *                that day, until the last of them ends: nobody's record says
 *                whether it keeps them, so the badge says to call first
 *   closed       readable hours, and this minute is outside them (season: true
 *                when the place is shut until its season starts)
 *   unknown      no hours text
 *
 * hotline: true rides along when a place with hours of its own also has a 24/7
 * phone line, so a closed place can still say "Hotline 24/7".
 *
 * When segments disagree at one moment, the first of these wins: always, open
 * or closing, check, appointment, phone, closed. A holiday comes before all of
 * them but `always`, a 24/7 phone line and a night ("check", overnight). `clock` is a kcClock() result
 * or a Date; left out, it is now.
 */
export const openStatus = (hours, clock) => {
  if (!hours || !hours.trim()) return { status: 'unknown' };
  return readParsed(parseHours(hours), clock);
};

/** openStatus() for a text already parsed, or for some of its segments (pickSegments). */
export const readParsed = (parsed, clock) => {
  if (parsed.always) return { status: 'always' };
  const hotline = parsed.hotline ? { hotline: true } : {};
  if (!parsed.timed) {
    // No time anywhere: the text is a note, and reads the same at every hour.
    if (parsed.signUp) return { status: 'appointment', signUp: true, ...hotline };
    if (parsed.only) return { status: parsed.only, ...hotline };
    return parsed.hotline ? { status: 'hotline' } : { status: 'check' };
  }

  const today = asClock(clock);
  const now = today.minutes;
  const openToday = [];
  let check = false;
  let overnight = false;
  let appointment = false;
  let phone = false;
  let outOfSeason = 0;
  let seasonal = 0;
  let lastEnd = -1;   // when the last of today's hours ends, whatever kind they are
  for (const pair of parsed.pairs) {
    const within = (r) => now >= r.start && now < r.end;
    const note = parsed.signUp ? 'appointment' : pair.note;

    if (pair.allDay) {
      if (pairOn(pair, today)) {
        if (note === 'phone') phone = true; else appointment = true;
      }
      continue;
    }
    seasonal += 1;
    if (pair.nights.length > 0) {
      // A night belongs to the date it starts on: before the range's end, the
      // weekday and the season are the day before's.
      const night = pair.nights.some((r) => now < r.end) ? dayAfter(today, -1) : today;
      if (!inSeason(pair.season, night)) {
        outOfSeason += 1;
      } else if (pairOn(pair, night)) {
        check = true;
        overnight = true;
      }
      continue;
    }
    if (!inSeason(pair.season, today)) {
      outOfSeason += 1;
      continue;
    }
    if (!pairOn(pair, today)) continue;
    const ranges = rangesOn(pair, today);
    for (const r of ranges) lastEnd = Math.max(lastEnd, r.end);
    for (const s of pair.starts) lastEnd = Math.max(lastEnd, s + START_ONLY_MIN);
    if (note) {
      // By appointment or by phone: never "open", whatever the range says.
      if (ranges.some(within)) {
        if (note === 'phone') phone = true; else appointment = true;
      }
    } else if (pair.noDays || pair.unpinned) {
      // The times are known, the days are not: "check", and only during them.
      if (ranges.some(within)) check = true;
    } else {
      openToday.push(...ranges);
    }
    if (pair.starts.some((s) => now >= s && now < s + START_ONLY_MIN)) check = true;
  }

  // A holiday, on a place with hours today that aren't over. It never says
  // "closed": many meal sites do open. A night keeps its own words, because
  // those nights matter most at Christmas.
  if (now < lastEnd && !overnight && isHoliday(today)) return { status: 'holiday', ...hotline };

  const end = openUntil(openToday, now);
  if (end >= 0) return { status: end - now <= CLOSING_SOON_MIN ? 'closing' : 'open', ...hotline };
  if (check) return overnight ? { status: 'check', overnight: true, ...hotline } : { status: 'check', ...hotline };
  if (appointment) return parsed.signUp ? { status: 'appointment', signUp: true, ...hotline } : { status: 'appointment', ...hotline };
  if (phone) return { status: 'phone', ...hotline };
  // Shut until the season starts, when no part of the place is in season.
  if (seasonal > 0 && outOfSeason === seasonal) return { status: 'closed', season: true, ...hotline };
  return { status: 'closed', ...hotline };
};

/**
 * When a closed place next opens its door to someone who just walks up:
 *
 *   { day, minutes, today }   the next start within seven days
 *   { only: 'appointment' }   every range is by appointment: it never opens to a walk-in
 *   { only: 'signUp' }        the text asks people to sign up, register or order first
 *   { only: 'phone' }         every range is by phone
 *   null                      nothing to say
 *
 * It answers for the hours alone, and is asked only of a place that is closed
 * (placeStatus). Ranges by appointment or by phone are passed over, so a
 * center whose office takes appointments from 9 and whose pantry opens at 1
 * says 1. Times whose days can't be pinned down ("every other week", no days
 * at all) and nights give no answer: saying "opens" of them would promise
 * more than the text does. A start with no end ("Lunch 12:00pm") counts; it
 * is when to be there.
 */
export const nextOpening = (hours, clock) => {
  if (!hours || !hours.trim()) return null;
  return nextParsed(parseHours(hours), clock);
};

/** nextOpening() for a text already parsed, or for some of its segments (pickSegments). */
export const nextParsed = (parsed, clock) => {
  if (parsed.always || !parsed.timed) return null;
  if (parsed.signUp) return { only: 'signUp' };

  const doors = parsed.pairs.filter((pair) => !pair.allDay);
  if (doors.length > 0 && doors.every((pair) => pair.note)) {
    return { only: doors.some((pair) => pair.note === 'appointment') ? 'appointment' : 'phone' };
  }
  const walkIn = doors.filter((pair) => !pair.note && !pair.noDays && !pair.unpinned && pair.nights.length === 0);
  if (walkIn.length === 0) return null;

  const today = asClock(clock);
  for (let ahead = 0; ahead <= 7; ahead += 1) {
    const when = ahead === 0 ? today : dayAfter(today, ahead);
    // Nobody's record says whether it opens on a holiday, so none is promised.
    if (isHoliday(when)) continue;
    let first = -1;
    for (const pair of walkIn) {
      if (!inSeason(pair.season, when) || !pairOn(pair, when)) continue;
      for (const start of rangesOn(pair, when).map((r) => r.start).concat(pair.starts)) {
        // Today only what is still to come; a week from today only what is under seven days off.
        if (ahead === 0 && start <= today.minutes) continue;
        if (ahead === 7 && start >= today.minutes) continue;
        if (first < 0 || start < first) first = start;
      }
    }
    if (first >= 0) return { day: when.day, minutes: first, today: ahead === 0 };
  }
  return null;
};

const DAY_NAME = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "1 pm", "8:30 am", "12 pm". */
const clockWords = (minutes) => {
  const hour = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''} ${hour < 12 ? 'am' : 'pm'}`;
};

/** The second half of a closed badge: "opens 1 pm", "opens Mon 8:30 am", "by appointment". */
export const nextWords = (next) => {
  if (next.only === 'appointment') return 'by appointment';
  if (next.only === 'signUp') return 'sign up first';
  if (next.only === 'phone') return 'by phone';
  return `opens ${next.today ? '' : `${DAY_NAME[next.day]} `}${clockWords(next.minutes)}`;
};

/**
 * A searched service's badge: "Dental: open now", "Clinic: by appointment",
 * "Dental: opens Wed 11 am". "Closed ·" drops out, because the name takes
 * its room; "Dental: closed now" when no opening is known.
 */
const serviceLabel = (read) => {
  const say = (words) => `${read.service}: ${words}`;
  switch (read.status) {
    case 'always': return say('open 24/7');
    case 'open': return say('open now');
    case 'closing': return say('closing soon');
    case 'check': return say('check hours');
    case 'appointment': return say(read.signUp ? 'sign up first' : 'by appointment');
    case 'phone': return say('by phone');
    case 'closed':
      if (read.season) return say('closed for the season');
      return say(read.next ? nextWords(read.next) : 'closed now');
    // A holiday is about the day, not the service.
    default: return statusLabel({ ...read, service: null });
  }
};

/** The badge's words for a status, or '' when there is nothing to say. */
export const statusLabel = (read) => {
  // While a search is on (status.js): two typed services that don't agree,
  // or one service's own reading, which starts with its name.
  if (read.differ) return 'Hours differ by service';
  if (read.service) return serviceLabel(read);
  switch (read.status) {
    case 'always': return 'Open 24/7';
    case 'open': return 'Open now';
    case 'closing': return 'Closing soon';
    case 'hotline': return 'Hotline 24/7';
    case 'check':
      if (read.beds) return 'Call about beds';
      return read.askHours ? 'Call for hours' : 'Check hours';
    case 'appointment': return read.signUp ? 'Sign up first' : 'By appointment';
    case 'phone': return 'By phone';
    case 'holiday': return read.noPhone ? 'Holiday: may be closed' : 'Holiday: call first';
    case 'closed':
      if (read.season) return 'Closed for the season';
      // The phone line is the useful half, so it keeps its place.
      if (read.hotline) return 'Closed now · Hotline 24/7';
      return read.next ? `Closed · ${nextWords(read.next)}` : 'Closed now';
    default: return '';
  }
};

/** The printout's words: the badge's, except where paper needs them to stand alone. */
export const printLabel = (read) => {
  if (read.status === 'check' && !read.beds && !read.askHours) return 'Call to check hours';
  if (read.status === 'closed' && !read.season) return read.hotline ? 'Closed · Hotline 24/7' : 'Closed';
  return statusLabel(read);
};

/** The badge's colour class for a status. */
export const statusTone = (read) => {
  if (read.status === 'always' || read.status === 'open' || read.status === 'hotline') return 'badge-open';
  if (read.status === 'closing') return 'badge-closing';
  if (read.status === 'closed') return 'badge-closed';
  return 'badge-check';
};
