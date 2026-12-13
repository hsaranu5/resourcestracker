/**
 * Shared helpers for the map-first UI, mirroring the iOS app's behavior:
 * category colors/icons, distance math, and (from hours.js) the open-now badges.
 */

import { kcDayNumber, kcZone } from './hours';

export const KC_CENTER = { latitude: 39.0997, longitude: -94.5786 };

// Basemap tiles. They live here, not in MapView.js, so the page can read them
// without pulling the map library into the file every visitor downloads (B6).
// CARTO's public endpoint now stamps "API KEY REQUIRED" across every tile, so
// a key is required for the styled light/dark pair. Set
// REACT_APP_MAP_TILES_KEY (Stadia) in .env and both themes get their proper
// style; without one we fall back to plain OpenStreetMap, which needs no key
// but has no dark variant — hence the CSS filter in App.css that darkens it.
const TILE_KEY = process.env.REACT_APP_MAP_TILES_KEY;

const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIB =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Attribution is a licence condition, not decoration. Stadia require all three
// credits on their standard styles — theirs, OpenMapTiles, and OpenStreetMap:
// https://docs.stadiamaps.com/attribution/
const STADIA_ATTRIB =
  '&copy; <a href="https://stadiamaps.com/attribution/">Stadia Maps</a> ' +
  '&copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> ' +
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export const TILES = TILE_KEY
  ? {
      dark: `https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png?api_key=${TILE_KEY}`,
      light: `https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key=${TILE_KEY}`,
      attribution: STADIA_ATTRIB
    }
  : { dark: OSM_URL, light: OSM_URL, attribution: OSM_ATTRIB };

/** True when we're on unstyled OSM and the dark theme needs a CSS assist. */
export const tilesNeedDarkFilter = !TILE_KEY;

export const CATEGORIES = [
  { key: 'food',     label: 'Food',     color: '#E8842C' },
  { key: 'shelter',  label: 'Shelter',  color: '#4A80E8' },
  { key: 'health',   label: 'Health',   color: '#3BA55C' },
  { key: 'hygiene',  label: 'Hygiene',  color: '#2FA8B8' },
  { key: 'crisis',   label: 'Crisis',   color: '#D64545' },
  { key: 'youth',    label: 'Youth',    color: '#8E5FBF' },
  { key: 'veterans', label: 'Veterans', color: '#5B6B8C' },
  { key: 'support',  label: 'Support',  color: '#7B8794' }
];

export const categoryOf = (key) =>
  CATEGORIES.find((c) => c.key === key) || { key: 'pin', label: key, color: '#7B8794' };

/**
 * The organization, for the line under a place's name, or '' when the name
 * already holds it: the same words ("Hope Faith" by "Hope Faith") or the
 * name's own beginning ("Swope Health" under "Swope Health West").
 */
export const organizationLine = (r) => {
  const organization = (r.organization || '').trim();
  if (!organization) return '';
  return (r.name || '').trim().toLowerCase().startsWith(organization.toLowerCase()) ? '' : organization;
};

/** What a place offers, on one line: its services, or its category when none are written down. */
export const offersLine = (r) => {
  const services = (r.services || '').split(';').map((s) => s.trim()).filter(Boolean);
  return services.length > 0 ? services.join(', ') : categoryOf(r.type).label;
};

/** The address on one line, as the takeaway writes it, or '' when the record has none. */
export const addressLine = (r) => (r.address
  ? `${[r.address, r.city, r.state].filter(Boolean).join(', ')}${r.zip_code ? ` ${r.zip_code}` : ''}`
  : '');

/**
 * Who a place serves or what to bring, for the line on its card, or '' when
 * the record says nothing or only that everyone is welcome. No "For:" goes in
 * front of it: the field also holds documents and limits ("Photo ID", "One
 * load per week").
 */
export const eligibilityNote = (resource) => {
  const text = (resource.eligibility || '').trim();
  return /^(?:open to all|anyone|all are welcome)\.?$/i.test(text) ? '' : text;
};

/** A place nobody has confirmed with the provider (a record that doesn't say either way is left alone). */
export const isUnconfirmed = (place) =>
  place.verified !== undefined && place.verified !== null &&
  !(place.verified === true || place.verified === 1 || place.verified === 'TRUE');

/**
 * The words for a place nobody has confirmed with the provider, or null for a
 * confirmed one. Every surface takes them from here: the badge on the card,
 * the sheet and the map popup, the sheet's warning, the printout's line.
 *
 * "Call first" is no advice where we have no number, so without one the badge
 * says only what we know, and the warning names the next best thing: the
 * website when there is one, otherwise the staff of a library or shelter. It
 * never says to just go: the hours are what we couldn't confirm.
 */
export const confirmNote = (place) => {
  if (!isUnconfirmed(place)) return null;
  if ((place.phone || '').trim()) {
    return {
      callable: true,
      badge: 'Call first',
      hint: 'Not confirmed with the provider — call before going',
      lead: 'Call before you travel.',
      // Some visitors have no phone.
      rest: "We haven't been able to confirm this listing's hours or address directly with the provider. " +
        "Can't call? Ask library or shelter staff to call for you.",
      print: 'Not confirmed with the provider — call before going.'
    };
  }
  return {
    callable: false,
    badge: 'Not confirmed',
    hint: 'Not confirmed with the provider',
    lead: 'Not confirmed.',
    rest: `We have no phone number for this place. ${(place.website || '').trim()
      ? 'Check its website before you go.'
      : 'Ask library or shelter staff before you go.'}`,
    print: 'Not confirmed with the provider.'
  };
};

// "407 S Claiborne Road", "2301 Holmes Street, 5th Floor".
const STREET_NUMBER = /^\s*\d+[a-z]?\s+\S/i;
// "Independence Ave & Monroe Ave", "39th and Troost": two names joined, one of
// them a street by its word or its number. "Call for location" is neither.
const JOINED = /[a-z0-9.]\s*(?:&|\band\b|\bat\b)\s*[a-z0-9]/i;
const STREET_WORD = /\b(?:ave(?:nue)?|st(?:reet)?|blvd|boulevard|rd|road|dr(?:ive)?|pkwy|parkway|hwy|highway|ln|lane|ter(?:race)?|pl(?:ace)?|trfy|trafficway|ct|court|\d+(?:st|nd|rd|th))\b/i;

/**
 * Whether a place (or an event) can be found on a map: it has coordinates, or
 * its address starts with a street number, or it names an intersection.
 * "Confidential - call hotline", "Phone only" and a bare city are none of
 * these, and get no Directions link and no pin: such a place is reached by
 * phone.
 */
export const isFindable = (place) => {
  if (place.latitude != null && place.longitude != null) return true;
  const address = place.address || '';
  return STREET_NUMBER.test(address) || (JOINED.test(address) && STREET_WORD.test(address));
};

const mapsTo = (destination, mode) =>
  `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=${mode}`;

/**
 * Google Maps handoff, for a findable place only: coordinates when we have
 * them, the address otherwise. It asks for the bus route, because many of the
 * people this serves have no car; driving and walking stay one tap away
 * inside Google Maps. A place marked `walkable` (App.js: within WALK_MILES of
 * the device's own, precise position) gets the walk instead.
 */
export const googleMapsUrl = (r, mode = r.walkable ? 'walking' : 'transit') => {
  if (!isFindable(r)) return null;
  if (r.latitude != null && r.longitude != null) return mapsTo(`${r.latitude},${r.longitude}`, mode);
  const q = [r.address, r.city, r.state, r.zip_code || r.zipCode].filter(Boolean).join(', ');
  return mapsTo(encodeURIComponent(q), mode);
};

// One mile in a straight line is roughly a 20 to 30 minute walk: about when
// waiting for a bus stops paying.
export const WALK_MILES = 1;
// A device position counts for the walk only when the browser says it is good
// to a mile or better. An iPhone with Precise Location off, or a library
// computer placed by its network, can be miles out.
export const PRECISE_METERS = 1609;

// "(at 1200 Energy Center Dr)": a bracket in the hours that names another street address.
const AT_ADDRESS = /\(\s*at\s+(\d+[a-z]?\s+[^)]+)\)/i;

/**
 * The addresses of a place whose hours name a second one, each with the hours
 * it belongs to and its own Directions link, or null for every other place:
 *
 *   "2nd Thu 1:00pm; 3rd Sat 12:00pm (at 1200 Energy Center Dr)"
 *   -> [{ when: '2nd Thu 1:00pm', address: '555 W Main Street', url },
 *       { when: '3rd Sat 12:00pm', address: '1200 Energy Center Dr', url }]
 *
 * The second link searches for that street address with the record's city and
 * state, never the stored coordinates: those are the first address's.
 */
export const addressesInHours = (resource) => {
  const hours = resource.hours || '';
  if (!AT_ADDRESS.test(hours)) return null;
  return hours.split(/;|\n/).map((s) => s.trim()).filter(Boolean).map((segment) => {
    const found = AT_ADDRESS.exec(segment);
    if (!found) return { when: segment, address: resource.address || '', url: googleMapsUrl(resource) };
    const address = found[1].trim();
    const q = [address, resource.city, resource.state].filter(Boolean).join(', ');
    return { when: segment.replace(AT_ADDRESS, '').trim(), address, url: mapsTo(encodeURIComponent(q), 'transit') };
  });
};

/**
 * The link that dials a number, or null when the text holds none. Every phone
 * link is built here.
 *
 *   "(816) 231-0227 ext. 101"    tel:8162310227,101   the extension after a pause
 *   "(913) 432-4141 (option 2)"  tel:9134324141       a note is shown, not dialled
 *   "988"                        tel:988
 *
 * Stripping every non-digit, as each link used to, dialled a longer, wrong
 * number for the records with an extension or a note.
 */
export const telHref = (phone) => {
  // A bracket with a letter in it is a note; "(816)" is part of the number.
  const text = String(phone || '').replace(/\((?=[^)]*[a-z])[^)]*\)/gi, ' ');
  const extension = /\b(?:ext(?:ension)?|x)\.?\s*(\d+)/i.exec(text);
  const number = (extension ? text.slice(0, extension.index) : text).replace(/[^\d+]/g, '');
  if (!/\d/.test(number)) return null;
  return `tel:${number}${extension ? `,${extension[1]}` : ''}`;
};

/**
 * A record's website as a link we are willing to render, or null: only http:
 * and https: addresses, so a "javascript:" value in the data can never become
 * something to tap. `host` is what the pill shows.
 */
export const websiteLink = (website) => {
  const text = String(website || '').trim();
  if (!/^https?:\/\//i.test(text)) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return { href: url.href, host: url.hostname.replace(/^www\./, '') };
  } catch (e) {
    return null;
  }
};

// Where the fares are. The sheet says it under Directions: someone about to
// open a bus route needs to know first that the bus costs money again.
export const FARES_URL = 'https://ridekc.org/fares';

// ---------------------------------------------------------------------------
// ZIP → approximate centre, derived from the catalogue itself.
//
// Someone on a library terminal usually has no location fix — the browser
// denies it, or the fix is the library's, not theirs. Typing a ZIP is the
// cheapest way to get honest distances. Rather than call a geocoding service
// (a network round trip, on a page whose whole point is working without one),
// we average the coordinates of the resources already in that ZIP. It covers
// exactly the area we have resources for, which is exactly the area that can
// be usefully sorted.
// ---------------------------------------------------------------------------
export const buildZipCentroids = (resources) => {
  const sums = new Map();
  for (const r of resources) {
    const zip = (r.zip_code || '').trim().slice(0, 5);
    if (!zip || r.latitude == null || r.longitude == null) continue;
    const acc = sums.get(zip) || { lat: 0, lng: 0, n: 0 };
    acc.lat += r.latitude;
    acc.lng += r.longitude;
    acc.n += 1;
    sums.set(zip, acc);
  }
  const out = {};
  for (const [zip, acc] of sums) {
    out[zip] = { latitude: acc.lat / acc.n, longitude: acc.lng / acc.n };
  }
  return out;
};

// Hotlines worth surfacing before anyone touches a filter: the two national
// three-digit numbers, then the local line for someone with nowhere to sleep.
// Matched by name so the strip survives re-seeding; anything missing is simply
// skipped and the next crisis entry fills the slot.
export const PRIORITY_LINES = ['988', '211', 'Hotline for the Homeless'];

// Getting there costs money again. This rode in the iOS app's settings screen,
// which the web has no equivalent of — it goes on every printout, and (once
// the Community work lands) pinned to the feed.
export const TRANSIT_NOTICE =
  'KC buses are no longer fare-free as of June 1, 2026. Check ridekc.org/fares for passes before you travel.';

export const POST_CATEGORIES = {
  update:  { label: 'Update',  icon: 'megaphone', color: '#4A80E8' },
  alert:   { label: 'Alert',   icon: 'alert',     color: '#E8842C' },
  closure: { label: 'Closure', icon: 'closure',   color: '#D64545' },
  need:    { label: 'Need',    icon: 'need',      color: '#8E5FBF' }
};

/**
 * "4 days ago" style relative time for post metadata. `now` is the moment to
 * measure to: the shared clock's last reading (clock.js), so a line that shows
 * the age changes its words only when that clock ticks.
 */
export const relativeTime = (dateString, now = Date.now()) => {
  const then = new Date(dateString).getTime();
  if (Number.isNaN(then)) return '';
  const mins = Math.round((now - then) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  const weeks = Math.round(days / 7);
  if (weeks < 5) return `${weeks} week${weeks === 1 ? '' : 's'} ago`;
  return 'last month';
};

export const haversineMiles = (lat1, lon1, lat2, lon2) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

// Open-now detection from the free-text hours lives in hours.js; it is handed
// on from here so the components keep one place to import from.
export {
  openStatus, nextOpening, isHoliday, kcClock, kcDayNumber, parseHours, statusLabel, printLabel, statusTone, asksSignUp
} from './hours';
// What a place reads on screen and on paper: the hours, plus what the rest of
// the record says (status.js). Components read this, never openStatus alone.
export { placeStatus } from './status';
export { learnServices } from './services';

// ---------------------------------------------------------------------------
// Events, in Kansas City time like the hours: a browser set to another zone
// shows the same day headers and the same clock times.
// ---------------------------------------------------------------------------

/**
 * Whether an event is over. With an end time, once that time has passed.
 * Without one, once its start's Kansas City date is before today's: a clinic
 * bus listed only as "starts 10:00" stays up all of its day, and is gone the
 * next.
 */
export const eventOver = (event, now = new Date()) => {
  if (event.endsAt) return new Date(event.endsAt).getTime() <= new Date(now).getTime();
  return kcDayNumber(new Date(event.startsAt)) < kcDayNumber(new Date(now));
};

/** "Today", "Tomorrow", a weekday within the week, else "Saturday, Dec 26": by Kansas City's calendar. */
export const eventDayLabel = (iso, now = new Date()) => {
  const date = new Date(iso);
  const days = kcDayNumber(date) - kcDayNumber(new Date(now));
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days > 1 && days < 7) return date.toLocaleDateString('en-US', { weekday: 'long', ...kcZone });
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', ...kcZone });
};

/** "12:00 PM", or "12:00 PM – 2:00 PM", on Kansas City's clock. */
export const eventTimeRange = (startsAt, endsAt) => {
  const fmt = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', ...kcZone });
  return endsAt ? `${fmt(startsAt)} – ${fmt(endsAt)}` : fmt(startsAt);
};

// What a pin is called: the name a screen reader says for it and the tooltip
// a mouse shows (MapView.js: Leaflet puts a marker's `title` on its icon). Without it a
// pin is a bare drawing with the role of a button. It heads
// the rows of a pin for several too (PinPlaces.js).
export const pinTitle = (members) => {
  if (members.length === 1) return members[0].name || 'A place';
  const streets = members.map((m) => (m.address || '').split(',')[0].trim());
  const street = streets[0];
  // Pins too near each other to part, at the map's closest (C4e).
  if (street && streets.some((s) => s && s !== street)) return `${members.length} places close together`;
  return street ? `${members.length} places at ${street}` : `${members.length} places at one address`;
};

// Where a place lies on the whole world's map at a zoom, in pixels: the Web
// Mercator sum Leaflet does, here so that grouping needs no map.
export const mercator = (zoom) => {
  const size = 256 * 2 ** zoom;
  return ({ lat, lng }) => {
    const sin = Math.sin((lat * Math.PI) / 180);
    return {
      x: size * (lng / 360 + 0.5),
      y: size * (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI))
    };
  };
};

// Pins are 32 px squares, so two need this much between their middles, across
// or down, to be told apart by a finger.
const PIN_GAP = 40;

/**
 * The spots ({ id, lat, lng }, one per address) as the pins to draw (C4e): each goes to the first
 * group whose first spot is nearer than `gap` both across and down, or starts
 * one. Taken in id order, so the same places make the same groups whatever the
 * list's order. Returns arrays of spots; the pin stands on the first, so no two
 * pins overlap.
 */
export const groupPins = (spots, project, gap = PIN_GAP) => {
  const groups = [];
  for (const spot of [...spots].sort((a, b) => a.id - b.id)) {
    const { x, y } = project(spot);
    const near = groups.find((g) => Math.abs(g.x - x) < gap && Math.abs(g.y - y) < gap);
    if (near) near.spots.push(spot); else groups.push({ x, y, spots: [spot] });
  }
  return groups.map((g) => g.spots);
};
