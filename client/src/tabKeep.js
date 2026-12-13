/**
 * What the Find tab remembers for as long as the browser tab lives (D1b): the
 * ZIP, the category, the radius and the "Open now" switch; on phones the ticked
 * places too, because a phone often drops the tab while its owner is in the
 * dialer or in Maps. `sessionStorage`, never `localStorage`: it goes with the
 * tab, and "Start over" clears it.
 *
 * Never kept: the search words, a device's position (a ZIP is coarse, a fix is
 * not), and ticks on a computer or tablet, so a library's reopened tab never
 * lists the last person's shelters.
 *
 * Whatever is read back is checked field by field: one that isn't what this
 * file writes is dropped, and the page starts as if it had never been there.
 */
import { CATEGORIES } from './lib';
import { RADII, DEFAULT_RADIUS } from './empty';
import { isPhone } from './device';

export const FIND_KEY = 'kc_find';
export const TICKS_KEY = 'kc_ticks';

const read = (key) => {
  try { return JSON.parse(window.sessionStorage.getItem(key)); } catch (e) { return null; }
};

// `value` null takes the key away, so a tab with nothing chosen holds nothing.
const write = (key, value) => {
  try {
    if (value == null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch (e) { /* storage unavailable or full: nothing is remembered */ }
};

const zipOrigin = (o) => (
  o && o.kind === 'zip' && /^\d{5}$/.test(o.zip) && Number.isFinite(o.lat) && Number.isFinite(o.lng) ? o : null
);

/** { category, radius, openNow, zip, at }, each as the page starts unless it was kept. */
export const keptFind = () => {
  const kept = read(FIND_KEY) || {};
  // With its coordinates: the ZIPs' centres come with the list, later.
  const origin = zipOrigin(kept.origin);
  return {
    category: CATEGORIES.some((c) => c.key === kept.category) ? kept.category : 'all',
    radius: RADII.includes(kept.radius) ? kept.radius : DEFAULT_RADIUS,
    openNow: kept.openNow === true,
    zip: origin ? origin.zip : null,
    at: origin ? { latitude: origin.lat, longitude: origin.lng } : null
  };
};

export const keepFind = ({ category, radius, openNow, origin, at }) => {
  const kept = {};
  if (category !== 'all') kept.category = category;
  if (radius !== DEFAULT_RADIUS) kept.radius = radius;
  if (openNow) kept.openNow = true;
  if (origin.kind === 'zip') kept.origin = { kind: 'zip', zip: origin.zip, lat: at.latitude, lng: at.longitude };
  write(FIND_KEY, Object.keys(kept).length > 0 ? kept : null);
};

/** The ids ticked in this tab; always none off a phone. */
export const keptTicks = () => {
  const ids = isPhone() ? read(TICKS_KEY) : null;
  return Array.isArray(ids) ? ids.filter((id) => typeof id === 'number' || typeof id === 'string') : [];
};

export const keepTicks = (ticks) => {
  if (isPhone()) write(TICKS_KEY, ticks.size > 0 ? [...ticks] : null);
};
