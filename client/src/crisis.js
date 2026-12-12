/**
 * The crisis lines, on the page before anything has loaded.
 *
 * `crisisLines.json` is a copy of the server's crisis records (name, number,
 * hours), taken when it was last rebuilt, plus what only this file knows: the
 * short name that stands under a featured number. The strip is drawn from it
 * at once; the server's records replace it when they arrive, and if they
 * never do, these are the numbers shown. A test and a daily job compare the
 * copy with the server (B1c), so it can't quietly go stale.
 *
 * A server record and its bundled line are matched by name, never by id: ids
 * change when the database is re-seeded.
 */
import bundled from './crisisLines.json';
import { PRIORITY_LINES } from './lib';

const key = (name) => String(name || '').trim().toLowerCase();
const BY_NAME = new Map(bundled.map((line) => [key(line.name), line]));

/** What the bundled file adds to a record of that name: `short`. */
const extras = (name) => {
  const known = BY_NAME.get(key(name));
  return known && known.short ? { short: known.short } : {};
};

/**
 * Every crisis line to show: the server's records once the list holds any,
 * the bundled copy until then.
 */
export const crisisLines = (resources) => {
  const live = (resources || []).filter((r) => r.type === 'crisis');
  const rows = live.length > 0 ? live : bundled;
  return rows.map((r) => ({ ...r, type: 'crisis', ...extras(r.name) }));
};

/**
 * The first `count` lines to put in front of everyone: the three-digit
 * numbers, then the line for someone with nowhere to sleep (PRIORITY_LINES),
 * then whatever comes next when one of those is missing. Only lines with a
 * number to call.
 */
export const featuredLines = (lines, count = 3) => {
  const callable = lines.filter((l) => l.phone);
  const picked = [];
  for (const want of PRIORITY_LINES) {
    const match = callable.find(
      (r) => r.phone.replace(/\D/g, '') === want || r.name.toLowerCase().includes(want.toLowerCase())
    );
    if (match && !picked.includes(match)) picked.push(match);
  }
  for (const line of callable) {
    if (picked.length >= count) break;
    if (!picked.includes(line)) picked.push(line);
  }
  return picked.slice(0, count);
};

/**
 * A featured number's accessible name. It starts with the words on screen,
 * so voice control finds the link by what it shows (WCAG 2.5.3), and ends
 * with the line's full name: "988, Suicide, crisis: 988 Suicide & Crisis Lifeline".
 */
export const crisisLabel = (line) =>
  `${line.phone}${line.short ? `, ${line.short}` : ''}: ${line.name}`;
