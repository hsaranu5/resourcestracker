/**
 * Open-now detection from the free-text hours the records carry:
 *
 *   "Mon-Fri 8:30am-12:00pm & 1:00pm-4:00pm"
 *   "Mon-Fri 9:30am-2:30pm or Sat 9:30am-11:00am"
 *   "Mon-Thu 9:00am-3:30pm (closed 12:00pm-1:00pm)"
 *   "Intake daily 9:00am-3:00pm; check in 3:30pm-5:00pm"
 *   "Dec 1-Mar 31, nightly 6:00pm-8:00am"
 *   "Dinner Mon & Fri 7:30pm"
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

// Tried in this order at each position of a segment; the first that fits wins.
// All sticky, so each is anchored where the scan stands.
const MATCHERS = [
  ['range', new RegExp(`${CLOCK}${DASH}(\\d{1,2})(?::(\\d{2}))?\\s*([ap])\\.?m\\b\\.?`, 'iy')],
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
      tokens.push(hit);
      i += hit.m[0].length;
    } else {
      i += 1;
    }
  }
  return tokens;
};

const newPair = () => ({ days: new Map(), ranges: [], starts: [] });

const addDays = (pair, from, to = from) => {
  let d = from;
  pair.days.set(d, null);
  while (d !== to) {
    d = (d + 1) % 7;
    pair.days.set(d, null);
  }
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

// Week-of-month and every-other-week markers. "2nd & 4th Tue" read naively
// looks like every Tuesday, which would badge a clinic "Open now" on a 1st
// Tuesday when it's shut, so until the marker is read where it stands the
// whole text is "check".
const CONDITIONAL = /\b(1st|2nd|3rd|4th|first|second|third|fourth|every other|bi-?weekly|of (?:each|the) month|monthly)\b/i;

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
  const exclusions = [];
  for (const inside of brackets) {
    const tokens = scan(inside);
    const ranges = tokens.filter((t) => t.type === 'range').map((t) => readRange(t.m));
    const starts = tokens.filter((t) => t.type === 'time').map((t) => toMinutes(t.m[1], t.m[2], t.m[3]));
    if (/^\s*closed\b/i.test(inside)) {
      // "closed 12:00pm-1:00pm", "closed for lunch 12:30pm-1:00pm"
      exclusions.push(...ranges);
    } else if ((ranges.length > 0 || starts.length > 0) && !pairs.some((p) => p.ranges.length > 0 || p.starts.length > 0)) {
      // The only times stand in the bracket: "(doors 6:30pm-7:00am when open)",
      // "Food pantry Wed (sign-up 1:00pm, distribution 3:00pm)".
      const pair = pairs[pairs.length - 1] || newPair();
      if (!pairs.includes(pair)) pairs.push(pair);
      pair.ranges.push(...ranges);
      pair.starts.push(...starts);
    }
  }
  for (const pair of pairs) {
    pair.season = season;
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

/** The whole hours text, read once: { always, conditional, pairs }. */
export const parseHours = (hours) => {
  const cached = parseCache.get(hours);
  if (cached) return cached;

  const parsed = { always: ALWAYS.test(hours), conditional: CONDITIONAL.test(hours), pairs: [] };
  let lastDays = null;
  for (const segment of hours.split(/;|\n/)) {
    for (const pair of parseSegment(segment)) {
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
      // A segment with no time at all ("Laundry Tue-Thu") says nothing about now.
      if (pair.ranges.length > 0 || pair.nights.length > 0 || pair.starts.length > 0) parsed.pairs.push(pair);
    }
  }
  parseCache.set(hours, parsed);
  return parsed;
};

// How close to closing time we start warning, in minutes.
const CLOSING_SOON_MIN = 60;

// A start time with no end ("Dinner Mon & Fri 7:30pm") is "check" for this
// long from that start: long enough for a meal line or a sign-up. Our choice.
const START_ONLY_MIN = 120;

/** The calendar day before a clock's, as { day, year, month, date }. */
const dayBefore = (clock) => {
  const d = new Date(Date.UTC(clock.year, clock.month - 1, clock.date - 1));
  return { day: d.getUTCDay(), year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, date: d.getUTCDate() };
};

/** Whether a date falls in a season, which may wrap the new year (Dec 1 to Mar 31). */
const inSeason = (season, when) => {
  if (!season) return true;
  const md = when.month * 100 + when.date;
  return season.from <= season.to ? md >= season.from && md <= season.to : md >= season.from || md <= season.to;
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
 * What the hours say about this minute: { status, overnight, season }.
 *
 *   always   24/7
 *   open     open right now
 *   closing  open, and within CLOSING_SOON_MIN of closing
 *   closed   readable hours, and this minute is outside them
 *            (season: true when the place is shut until its season starts)
 *   check    can't be read for certain: a week of the month, times with no
 *            days, a start with no end, no times at all, or a range that runs
 *            past midnight (overnight: true), which is never called open or
 *            closed
 *   unknown  no hours text
 *
 * When segments disagree at one moment, open wins over check, and check over
 * closed. `clock` is a kcClock() result or a Date; left out, it is now.
 */
export const openStatus = (hours, clock) => {
  if (!hours || !hours.trim()) return { status: 'unknown' };
  const parsed = parseHours(hours);
  if (parsed.always) return { status: 'always' };
  if (parsed.conditional) return { status: 'check' };
  if (parsed.pairs.length === 0) return { status: 'check' };

  const today = asClock(clock);
  const now = today.minutes;
  const openToday = [];
  let check = false;
  let overnight = false;
  let outOfSeason = 0;
  for (const pair of parsed.pairs) {
    const within = (r) => now >= r.start && now < r.end;

    if (pair.nights.length > 0) {
      // A night belongs to the date it starts on: before the range's end, the
      // weekday and the season are the day before's.
      const night = pair.nights.some((r) => now < r.end) ? dayBefore(today) : today;
      if (!inSeason(pair.season, night)) {
        outOfSeason += 1;
      } else if (pair.noDays || pair.days.has(night.day)) {
        check = true;
        overnight = true;
      }
      continue;
    }
    if (!inSeason(pair.season, today)) {
      outOfSeason += 1;
      continue;
    }
    if (pair.noDays) {
      if (pair.ranges.some(within)) check = true;
    } else if (pair.days.has(today.day)) {
      openToday.push(...pair.ranges);
    }
    if ((pair.noDays || pair.days.has(today.day)) && pair.starts.some((s) => now >= s && now < s + START_ONLY_MIN)) {
      check = true;
    }
  }

  const end = openUntil(openToday, now);
  if (end >= 0) return { status: end - now <= CLOSING_SOON_MIN ? 'closing' : 'open' };
  if (check) return overnight ? { status: 'check', overnight: true } : { status: 'check' };
  // Shut until the season starts, when no part of the place is in season.
  if (outOfSeason === parsed.pairs.length) return { status: 'closed', season: true };
  return { status: 'closed' };
};
