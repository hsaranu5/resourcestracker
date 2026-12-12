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

/**
 * What the bundled file adds to a record of that name:
 *   short   the name under a featured number
 *   group   the heading it stands under in the opened list
 *   text    how to reach the line by text message: { to, body, label, how }.
 *           `label` is what a link says, `how` the provider's own sentence.
 *   chat    the provider's page for chatting online
 *
 * Text and chat come from each provider's own page (988lifeline.org/get-help,
 * thetrevorproject.org/get-help, humantraffickinghotline.org/en/contact,
 * 1800runaway.org/youth-teens/get-help, nationalsafeplace.org/txt-4-help;
 * read 2026-12-12). The server's records have no such fields.
 */
const extras = (name) => {
  const known = BY_NAME.get(key(name));
  if (!known) return {};
  const more = {};
  if (known.short) more.short = known.short;
  if (known.group) more.group = known.group;
  if (known.text) more.text = known.text;
  if (known.chat) more.chat = known.chat;
  return more;
};

/**
 * The link that opens a text message to a line, with the first word already
 * written when the line asks for one: "sms:44357?&body=SAFE%20". The `?&`
 * form is the one both iPhones and Android phones are meant to read; the
 * link's own words always say what to send, in case one opens it empty.
 */
export const smsHref = (text) =>
  (text && text.to ? `sms:${text.to}${text.body ? `?&body=${encodeURIComponent(text.body)}` : ''}` : null);

/**
 * How to text a place, for a crisis record the bundled file knows a text
 * number for: { href, label, how }, or null. Safe Place has no number to
 * call at all, so this is its one way in.
 */
export const textAction = (resource) => {
  if (!resource || resource.type !== 'crisis') return null;
  const { text } = extras(resource.name);
  return text ? { href: smsHref(text), label: text.label, how: text.how } : null;
};

/** The provider's chat page for a crisis record, or null. */
export const chatLink = (resource) => {
  if (!resource || resource.type !== 'crisis') return null;
  return extras(resource.name).chat || null;
};

/** One number for calls and texts (988): the printout says "call or text". */
export const callOrText = (line) => {
  const digits = (value) => String(value || '').replace(/\D/g, '');
  return Boolean(line.phone && line.text && digits(line.phone) === digits(line.text.to));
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

// The opened list's headings, in the order they stand. The lines under each
// keep the bundled file's order; a line the file doesn't know (added on the
// server since the last rebuild) goes last, under OTHER_GROUP.
export const GROUPS = [
  'Violence and abuse', 'Mental health', 'Young people', 'LGBTQ+',
  'Alcohol and drugs', 'A place to sleep', 'Food help'
];
export const OTHER_GROUP = 'More lines';
const FILE_ORDER = new Map(bundled.map((line, i) => [key(line.name), i]));

/**
 * The lines that aren't featured, under their headings:
 * [{ heading, lines }], empty groups left out.
 */
export const groupedLines = (lines, featured = []) => {
  const rest = lines.filter((l) => !featured.includes(l));
  const place = (l) => (FILE_ORDER.has(key(l.name)) ? FILE_ORDER.get(key(l.name)) : Infinity);
  const groups = [...GROUPS, OTHER_GROUP].map((heading) => ({
    heading,
    lines: rest
      .filter((l) => (GROUPS.includes(l.group) ? l.group : OTHER_GROUP) === heading)
      .sort((a, b) => place(a) - place(b))
  }));
  return groups.filter((g) => g.lines.length > 0);
};

/**
 * The six lines printed at the foot of every takeaway, chosen by name: the
 * three featured ones, a domestic-violence line, the one that takes texts
 * from young people, and street outreach for people sleeping outside. One
 * that is missing from the list gives its place to the next line in it.
 */
export const PRINTED_LINES = [
  '988', '211', 'Hotline for the Homeless',
  'Domestic Violence Hotline (KC)', 'Safe Place', 'Johnson County Street Outreach'
];

export const printedLines = (lines, count = PRINTED_LINES.length) => {
  const reachable = lines.filter((l) => l.phone || l.text);
  const picked = [];
  for (const want of PRINTED_LINES) {
    const match = reachable.find(
      (r) => (r.phone || '').replace(/\D/g, '') === want || r.name.toLowerCase().includes(want.toLowerCase())
    );
    if (match && !picked.includes(match)) picked.push(match);
  }
  for (const line of reachable) {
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
