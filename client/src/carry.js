/**
 * Carrying the list from a shared computer to the visitor's own phone (the QR
 * follow-up). The computer draws a QR code of a link that holds the places'
 * ids and nothing else: no name, no location, nothing about the visitor.
 *
 *   https://checkpointkc.com/#list=12,45
 *
 * What follows a `#` never leaves the browser, so our server doesn't see it.
 * The computer only draws the link: it never opens it, so the list isn't in
 * its history, and nothing is stored. The phone reads the ids once and takes
 * them out of its address bar.
 */

// Past this the code gets too fine for a phone to read off a library's screen.
export const CARRY_MAX = 40;

const LIST = /^#list=(\d{1,9}(?:,\d{1,9})*)$/;

export const carryLink = (ids, home = window.location.origin) => `${home}/#list=${ids.join(',')}`;

/** The ids in an address's `#` part, or none when it isn't exactly such a link. */
export const carriedIds = (hash) => {
  const found = LIST.exec(hash || '');
  return found ? [...new Set(found[1].split(',').map(Number))].slice(0, CARRY_MAX) : [];
};

/** Takes the list out of the address bar, and leaves any other address alone. */
export const dropCarried = (win = window) => {
  if (!/^#list=/.test(win.location.hash)) return;
  try {
    win.history.replaceState(win.history.state, '', win.location.pathname + win.location.search);
  } catch (e) { /* the address stays as it is */ }
};
