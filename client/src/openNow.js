/**
 * The "Open now" switch (B3c): which places it keeps, and in which block.
 *
 * Everything here reads a place through placeStatus() (status.js), the same
 * call the badge on its card makes, with the same search around it, so the
 * filter, its blocks and its count can never disagree with a badge. Nothing
 * here looks at the hours text.
 *
 * A place falls in one of three groups:
 *   shown      it is open, about to close, always open, or its hotline is on
 *   callFirst  we can't tell: unknown or unclear hours, by appointment, by
 *              phone, a holiday, or closed but with a line that answers now
 *   hidden     known to be closed
 * A closed place we hid reads as closed to a visitor, so only what we know
 * is closed is hidden.
 */
import { useRef } from 'react';
import { placeStatus } from './status';
import { useClock } from './clock';

export const SHOWN = 'shown';
export const CALL_FIRST = 'callFirst';
export const HIDDEN = 'hidden';

/** The group of one placeStatus() result. */
export const openNowGroup = (read) => {
  switch (read.status) {
    case 'open':
    case 'closing':
    case 'always':
    case 'hotline':
      return SHOWN;
    case 'closed':
      // Closed, but a 24/7 phone line answers: it stays, after what is open.
      return read.hotline ? CALL_FIRST : HIDDEN;
    default:
      // unknown, check, phone, appointment, holiday, and any status added
      // later: not known to be closed, so not hidden.
      return CALL_FIRST;
  }
};

const groupOf = (resource, clock, asked) => openNowGroup(placeStatus(resource, clock, asked));

/**
 * The rows split into { shown, callFirst, hidden }, each in the rows' own
 * order. `clock` is the shared clock's reading (clock.js currentClock) and
 * `asked` the search around the badges ({ search, text } or null).
 */
export const splitOpenNow = (rows, clock, asked) => {
  const split = { shown: [], callFirst: [], hidden: [] };
  for (const row of rows) split[groupOf(row, clock, asked)].push(row);
  return split;
};

export const NOTHING_OPEN = 'Nothing listed as open right now.';

/** The last button of a filtered list: "Show 84 closed places". */
export const closedLabel = (n) => `Show ${n} closed place${n === 1 ? '' : 's'}`;

/** The rows the switch leaves on screen: the shown ones, then the call-first ones. */
export const keptRows = (split) => [...split.shown, ...split.callFirst];

/** Whether the switch would leave this row on screen at this minute. */
export const keeps = (resource, clock, asked) => groupOf(resource, clock, asked) !== HIDDEN;

/**
 * What the clock says of the groups as they were worked out: how many shown
 * cards still read open, and how many of the hidden ones have opened since.
 */
export const countsAt = (split, clock, asked) => ({
  open: split.shown.filter((row) => groupOf(row, clock, asked) === SHOWN).length,
  more: split.hidden.filter((row) => groupOf(row, clock, asked) === SHOWN).length
});

/**
 * { open, more } kept true by the shared clock. The snapshot is a string, so a
 * minute that changes neither number commits nothing; the numbers are worked
 * out once per minute and group, not once per render.
 */
export const useOpenCounts = (split, asked) => {
  const memo = useRef({ split: null, asked: null, clock: null, text: '0|0' });
  const text = useClock((clock) => {
    if (!split) return '0|0';
    const last = memo.current;
    if (last.split !== split || last.asked !== asked || last.clock !== clock) {
      const { open, more } = countsAt(split, clock, asked);
      memo.current = { split, asked, clock, text: `${open}|${more}` };
    }
    return memo.current.text;
  });
  const cut = text.indexOf('|');
  return { open: Number(text.slice(0, cut)), more: Number(text.slice(cut + 1)) };
};

// The words of the typed text that ask for what is open (search.js decides
// whether a text asks): "open now", "now", "asap", "currently open", "open r".
const ASKING = new RegExp(
  String.raw`\b(?:(?:currently|still) open|open currently|open (?:right )?now|open rn|right now|right away|` +
  String.raw`at (?:the|this) moment|this (?:minute|second)|now|rn|asap|immediately)\b`,
  'gi'
);
const OPEN_TAIL = /(?:^|\s)open(?: (?:n|no|r|ri|rig|righ|right|right n|right no))?\s*$/i;

/**
 * The typed text without the words that ask for what is open: "food open now"
 * is "food". `search` is the page's search (search.openNow is its judge); the
 * result never asks again, whatever words the text held.
 */
export const withoutOpenNow = (text, search) => {
  const tidy = (s) => s.replace(/\s+/g, ' ').trim();
  let out = tidy(String(text).replace(ASKING, ' ').replace(OPEN_TAIL, ' '));
  // Some other way of asking the search knows: drop words from the end.
  while (out && search.openNow(out)) out = tidy(out.split(' ').slice(0, -1).join(' '));
  return out;
};
