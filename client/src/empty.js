/**
 * What the list says when the radius leaves nothing to walk to (B3a).
 *
 * The rules live here, in plain functions, so a unit test can call them; App.js
 * only passes its state in and draws what comes back.
 *
 * A "place" below is a record that can be walked into and has a distance from
 * the origin: mapped (`distanceMiles`) or known only by its ZIP (`zipMiles`),
 * as App.js `withDistance` works them out. Phone and text lines have neither:
 * they pass every radius, so "nothing within the radius" is judged on the
 * places alone.
 */

export const RADII = [1, 3, 5, 10, 25];
export const DEFAULT_RADIUS = 10;
// How far past the radius a place known only by its ZIP may be and still show.
export const ZIP_SLACK_MI = 3;
// A mapped place within this many miles of the origin means the directory
// covers where the visitor is; the widest radius is the same distance.
export const AREA_MILES = 25;

/** A record the radius can be held against: it has a distance of some kind. */
export const isPlace = (r) => r.distanceMiles != null || r.zipMiles != null;

/**
 * The records the category and radius leave, unsorted. With no origin there is
 * no honest radius, so everything stays rather than trimming against a point
 * the visitor never chose.
 */
export const within = (places, { category, radius, showDistance }) =>
  places.filter((r) => {
    if (category !== 'all' && r.type !== category) return false;
    if (showDistance && r.distanceMiles != null && r.distanceMiles > radius) return false;
    // No coordinates, only a ZIP: drop it when it is clearly out of reach, and
    // never call it near. 99 % of mapped places lie within 3.3 miles of their
    // ZIP's centre, so the ZIP gets the radius plus this much.
    if (showDistance && r.zipMiles != null && r.zipMiles > radius + ZIP_SLACK_MI) return false;
    return true;
  });

/**
 * True when the origin is somewhere the directory does not cover: places are
 * mapped, and none of them is within AREA_MILES. A wider radius can't help
 * there. Judged on every mapped place whatever its category.
 */
export const outsideArea = (places) => {
  let mapped = false;
  for (const r of places) {
    if (r.distanceMiles == null) continue;
    mapped = true;
    if (r.distanceMiles <= AREA_MILES) return false;
  }
  return mapped;
};

/**
 * The smallest radius above the current one that has a full match among the
 * places, and how many it has: { radius, count } or null. `rowsAt(mi)` is the
 * search's own answer at that radius ({ rows, closest }); a closest match is
 * not what was asked for, so it never counts.
 */
export const widerOffer = (radius, rowsAt) => {
  for (const mi of RADII) {
    if (mi <= radius) continue;
    const answer = rowsAt(mi);
    if (answer.closest) continue;
    const count = answer.rows.filter(isPlace).length;
    if (count) return { radius: mi, count };
  }
  return null;
};

export const offerLabel = (offer) => `Show ${offer.count} within ${offer.radius} mi`;

// "No <what> listed within 10 mi.", each kind of place written whole.
const NOUN = {
  all: 'place',
  food: 'food place',
  shelter: 'shelter',
  health: 'health place',
  hygiene: 'hygiene place',
  crisis: 'crisis place',
  youth: 'youth place',
  veterans: 'place for veterans',
  support: 'support place'
};

/** "No shelter listed within 10 mi." */
export const noneWithin = (category, radius) => `No ${NOUN[category] || 'place'} listed within ${radius} mi.`;

/** With words typed, the radius is not the only reason: "No shelter matches within 10 mi." */
export const noMatchWithin = (category, radius) => {
  const what = NOUN[category] || 'place';
  return `No ${what} matches within ${radius} mi.`;
};

export const OUTSIDE = 'That location is outside the Kansas City area.';

/**
 * What stands above the list, or null:
 *   { kind: 'outside' }                      no place within AREA_MILES of the origin
 *   { kind: 'none', sentence, offer }        nothing to walk to under the filters: the list
 *                                            is empty, or a wider radius has a place
 *   { kind: 'offer', offer }                 closest matches only, a wider radius has a full one
 * `empty` says the list holds no row at all (the phone lines are gone too).
 */
export const leadFor = ({ showDistance, outside, category, radius, query, rows, closest, offer }) => {
  const empty = rows.length === 0;
  if (showDistance && outside) return { kind: 'outside', empty };
  if (!showDistance) {
    return empty ? { kind: 'none', empty, sentence: 'No resources match', offer: null } : null;
  }
  const placed = rows.some(isPlace);
  if (!placed && !closest) {
    // Phone lines are left and no wider radius has a place: they are the
    // answer, and a sentence over them would only be in the way. Every
    // crisis line is one, so the Crisis list never starts with "No crisis
    // place listed within 10 mi.".
    if (!empty && !offer) return null;
    return {
      kind: 'none',
      empty,
      sentence: query.trim() ? noMatchWithin(category, radius) : noneWithin(category, radius),
      offer
    };
  }
  if (closest && offer) return { kind: 'offer', empty, offer };
  return null;
};
