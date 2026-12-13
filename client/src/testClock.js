/**
 * Kansas City wall-clock times for unit tests.
 *
 *   kc('2026-12-14 10:00')   that minute in Kansas City, as a Date
 *   at('Mon 14:00')          the same, in the week of Mon 2026-12-14 to Sun 2026-12-20
 *
 * The Date is found by asking the app's own clock, so a test reads the same
 * under any TZ the test run is given.
 */
import { kcClock } from './hours';

export const kc = (text) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/.exec(text);
  if (!m) throw new Error(`kc(): cannot read "${text}"`);
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  // Kansas City is 6 hours behind UTC in winter and 5 in summer.
  for (const offset of [6, 5]) {
    const date = new Date(Date.UTC(y, mo - 1, d, h + offset, mi));
    const c = kcClock(date);
    if (c.year === y && c.month === mo && c.date === d && c.minutes === h * 60 + mi) return date;
  }
  throw new Error(`kc(): no such Kansas City time "${text}"`);
};

const WEEK = { Mon: 14, Tue: 15, Wed: 16, Thu: 17, Fri: 18, Sat: 19, Sun: 20 };

export const at = (text) => {
  const [day, time] = text.split(' ');
  if (!WEEK[day]) throw new Error(`at(): cannot read "${text}"`);
  return kc(`2026-12-${WEEK[day]} ${time.padStart(5, '0')}`);
};
