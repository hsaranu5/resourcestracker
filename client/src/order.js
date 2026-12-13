/**
 * The order of the list when it has no location to go by (B3f), and the row
 * that says the three closest places are closed.
 *
 * Both read a place through placeStatus() (status.js) with the search around
 * it, the call the badge makes and openNow.js groups by, so the order can't
 * hold a different idea of "open" than the card under it. Neither looks at
 * the clock: the caller hands in a reading, and App.js asks only when the
 * filters change, so a minute ticking moves no card.
 */
import { placeStatus } from './status';
import { isUnconfirmed, isFindable } from './lib';
import { openNowGroup, SHOWN, CALL_FIRST } from './openNow';

const RANK = { [SHOWN]: 0, [CALL_FIRST]: 1 };
const DAY = 1440;
// A closed place with no opening to promise (by appointment, by phone, shut
// for the season, nights, no days) stands after every one that has a time.
const NEVER = Infinity;

/** Minutes from `clock` to a nextOpening() answer; NEVER when it holds no time. */
const minutesUntil = (next, clock) => {
  if (!next || typeof next.minutes !== 'number') return NEVER;
  if (next.today) return next.minutes - clock.minutes;
  // The same weekday again is a week off (nextOpening looks 7 days ahead).
  const days = (next.day - clock.day + 7) % 7 || 7;
  return days * DAY + next.minutes - clock.minutes;
};

/**
 * The rows, in the order of a list with no location: shown first, then
 * call-first, then closed. Inside the first two, confirmed places before the
 * unconfirmed ones, then by name. The closed ones go by when they open next,
 * soonest first, then confirmed, then name, so at night what opens first in
 * the morning stands first.
 */
export const orderByOpen = (rows, clock, asked) => {
  const keyed = rows.map((row) => {
    const read = placeStatus(row, clock, asked);
    const group = openNowGroup(read);
    const rank = RANK[group] === undefined ? 2 : RANK[group];
    return {
      row,
      rank,
      wait: rank === 2 ? minutesUntil(read.next, clock) : 0,
      unconfirmed: isUnconfirmed(row) ? 1 : 0
    };
  });
  keyed.sort((a, b) =>
    a.rank - b.rank ||
    (a.wait === b.wait ? 0 : a.wait < b.wait ? -1 : 1) ||
    a.unconfirmed - b.unconfirmed ||
    a.row.name.localeCompare(b.row.name)
  );
  return keyed.map((k) => k.row);
};

/**
 * Whether the first three places you can walk to, in the rows' order (closest
 * first), all read closed while another place further down reads open: the
 * moment for "The 3 closest are closed." A place with a phone line that
 * answers now still reads closed on its badge, so it counts as closed here;
 * what makes a place "open" is the same group the switch shows.
 */
export const closestAreClosed = (rows, clock, asked) => {
  const near = [];
  let open = false;
  for (const row of rows) {
    // A phone line is not a place to walk to, and a place known only by its
    // ZIP has no distance to be one of the closest.
    if (!isFindable(row)) continue;
    if (near.length < 3 && row.distanceMiles == null) continue;
    const read = placeStatus(row, clock, asked);
    if (near.length < 3) {
      if (read.status !== 'closed') return false;
      near.push(row);
    } else if (openNowGroup(read) === SHOWN) {
      open = true;
      break;
    }
  }
  return near.length === 3 && open;
};
