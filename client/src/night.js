/**
 * The line at night (B3g): when no place you can walk into reads open, one
 * line says so and opens who to call now.
 *
 * Everything here reads a place through placeStatus() (status.js), the call
 * the badge makes, grouped by openNow.js, so "open" means one thing on the
 * switch, in the order, in B3f's row and in this line. Nothing here looks at
 * the clock itself: App.js hands in a reading and asks only when the filters
 * change, never on a tick. useNightStale is the one reader that follows the
 * clock, and it only says that something has opened since.
 *
 * Which place is a hotline for a bed, which line answers, and every number
 * come from the records; this file holds none.
 */
import { useRef } from 'react';
import { placeStatus } from './status';
import { useClock } from './clock';
import { categoryOf, isFindable } from './lib';
import { openNowGroup, SHOWN } from './openNow';

export const BED_HEAD = 'For a bed tonight, call first';
export const ANSWERING_HEAD = 'Answering now';
export const SEE_WHO = 'See who to call now';
export const OPENED_LEAD = 'Places have opened.';
export const OPENED_ACTION = 'Update the list';

// Under these the line stands aside: Crisis has no walk-in place at all, and
// Shelter has its own row for a bed (B3h). If that row is dropped, take
// 'shelter' out of this list and the line shows there too.
const STANDS_ASIDE = ['crisis', 'shelter'];

const digits = (value) => String(value || '').replace(/\D/g, '');

/** Nowhere to walk in: a phone or text line, or a place that gives its address by phone. */
const phoneOnly = (row) => !isFindable(row);

/** The line for someone with nowhere to sleep: its record says it directs people to beds. */
export const isBedHotline = (row) =>
  row.type === 'crisis' && /hotline for the homeless/i.test(row.name || '');

/**
 * What the line says, naming the filter so it never claims more than was
 * searched. The radius only counts with a location, and the radius ones are
 * written shorter so they stay on one line.
 */
export const nightSentence = ({ category, radius, showDistance }) => {
  const kind = category === 'all' ? 'walk-in' : categoryOf(category).label;
  return showDistance
    ? `No ${kind} place listed open within ${radius} mi.`
    : `No ${kind} place is listed as open now.`;
};

/**
 * The cards the line opens, in two groups: `bed` (the hotline that directs
 * people to beds, and any phone-only shelter that is open overnight, which
 * A1i reads as a night: check with overnight), then `answering` (every other
 * phone-only entry that reads open now, 988 and 211 first, the rest in the
 * list's order).
 */
export const whoToCall = (rows, clock, asked) => {
  const bed = [];
  const answering = [];
  for (const row of rows) {
    if (!phoneOnly(row)) continue;
    const read = placeStatus(row, clock, asked);
    if (isBedHotline(row) || (row.type === 'shelter' && read.status === 'check' && read.overnight)) {
      bed.push(row);
    } else if (openNowGroup(read) === SHOWN) {
      answering.push(row);
    }
  }
  // The hotline first, then the shelters, as a pair.
  bed.sort((a, b) => Number(isBedHotline(b)) - Number(isBedHotline(a)));
  const rank = (row) => {
    const d = digits(row.phone);
    return d === '988' ? 0 : d === '211' ? 1 : 2;
  };
  // Array.sort is stable: the rest keep the list's order.
  answering.sort((a, b) => rank(a) - rank(b));
  return { bed, answering };
};

/**
 * The line for this list, or null. `rows` are the rows the list holds (the
 * found rows, the switch off). It shows when the list holds a walk-in place,
 * none of them reads open, and the filters leave room for it. The result:
 *   sentence   the words
 *   bed, answering   the cards it opens
 *   count      how many cards
 *   walkIn     the walk-in rows it judged, for useNightStale
 */
export const nightLine = ({ rows, category, radius, showDistance, query }, clock, asked) => {
  if (STANDS_ASIDE.includes(category)) return null;
  // Typed words narrow the list in ways the sentence has no words for: it
  // would say "no walk-in place" of a search for "dental".
  if (String(query || '').trim()) return null;
  const walkIn = rows.filter((row) => !phoneOnly(row));
  if (walkIn.length === 0) return null;
  if (walkIn.some((row) => openNowGroup(placeStatus(row, clock, asked)) === SHOWN)) return null;
  const { bed, answering } = whoToCall(rows, clock, asked);
  return {
    sentence: nightSentence({ category, radius, showDistance }),
    bed,
    answering,
    count: bed.length + answering.length,
    walkIn
  };
};

/** Whether the line's own walk-in places include one that reads open at this reading. */
export const somethingOpened = (night, clock, asked) =>
  Boolean(night) && night.walkIn.some((row) => openNowGroup(placeStatus(row, clock, asked)) === SHOWN);

/**
 * True once a place the line was judged on has opened, kept true by the
 * shared clock. The snapshot is a string and the answer is worked out once
 * per minute, not once per render.
 */
export const useNightStale = (night, asked) => {
  const memo = useRef({ night: null, asked: null, clock: null, text: '0' });
  const text = useClock((clock) => {
    if (!night) return '0';
    const last = memo.current;
    if (last.night !== night || last.asked !== asked || last.clock !== clock) {
      memo.current = { night, asked, clock, text: somethingOpened(night, clock, asked) ? '1' : '0' };
    }
    return memo.current.text;
  });
  return text === '1';
};
