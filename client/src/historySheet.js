/**
 * Back for sheets (D1a). A phone's Back button, an Android back gesture and
 * the browser's own arrow should close the thing on top (a place's details,
 * the takeaway page, the Map side of the phone's switch) instead of leaving
 * the site. Each of those layers pushes one history entry when it opens and
 * every way of closing it goes back through that entry.
 *
 * The rules are written out in the plan (D1a, rules 1 to 12). In short:
 *
 *  - An entry's state is only `{ sheet: '<layer>' }`. Never a place, a name or
 *    a category, and the URL never changes: on a shared computer the history
 *    would tell the next person which service was looked up.
 *  - Done, Escape, a scrim click, List, "See the list" and a tab tap all close
 *    with `history.back()`. While one back is on its way, further closes (and
 *    opens) are ignored, so a double tap cannot go back twice and leave.
 *  - A `popstate` closes every open layer above the entry it lands on. One that
 *    lands on a sheet entry whose layer is not open opens nothing.
 *  - A close keeps going back while it lands on a sheet entry that is not an
 *    open layer or is one it is removing, so a Forward that left stale entries
 *    cannot leave a dead Back press behind.
 *  - On load, a sheet entry (a reload with a sheet open) is marked plain, so
 *    the page's first entry is always plain and the loop never leaves the site.
 *
 *  - One layer can hand its entry to another (D3, "Show on map" in a place's
 *    details): the entry's state is replaced, so Back never meets the first
 *    one again.
 *
 * The layers have an order. `card` is the pin preview card on a phone's map
 * (C4a, D1c): Back closes it before the map.
 */
import { useEffect, useRef } from 'react';

export const LAYERS = { map: 1, card: 2, detail: 3, takeaway: 3 };

// A popstate that never comes (a browser that drops it) must not leave the
// close locked and the sheet stuck on screen.
const WATCHDOG_MS = 1500;

const layerOf = (state) => (
  state && typeof state === 'object' && typeof state.sheet === 'string' && LAYERS[state.sheet]
    ? state.sheet
    : null
);

const rankOf = (layer) => (layer ? LAYERS[layer] : 0);

export const createSheetHistory = ({ win = window, closeLayer }) => {
  const history = win.history;
  const canPush = Boolean(history) && typeof history.pushState === 'function'
    && typeof history.replaceState === 'function' && typeof history.back === 'function';

  const open = new Set();      // layers on screen
  const entry = new Set();     // of those, the ones that own a history entry
  let removing = null;         // layers the close in flight takes away
  let after = null;            // what the close in flight does once it ends
  let timer = null;
  let started = false;

  const dropLayer = (layer) => {
    if (!open.has(layer)) return;
    open.delete(layer);
    entry.delete(layer);
    closeLayer(layer);
  };

  // Rule 8: everything above the entry we landed on goes. A layer of the same
  // rank but another name (detail against takeaway) cannot sit on that entry.
  const closeAbove = (landed) => {
    const rank = rankOf(landed);
    Array.from(open).forEach((layer) => {
      if (LAYERS[layer] > rank || (LAYERS[layer] === rank && layer !== landed)) dropLayer(layer);
    });
  };

  const finish = () => {
    clearTimeout(timer);
    timer = null;
    const gone = removing || new Set();
    const next = after;
    removing = null;
    after = null;
    // Layers that never had an entry to go back through close here.
    gone.forEach(dropLayer);
    if (next) next();
  };

  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(finish, WATCHDOG_MS);
  };

  const onPop = () => {
    const landed = layerOf(history.state);
    closeAbove(landed);
    if (!removing) return;                       // a plain Back or Forward
    // Rule 10: still on an entry that is not an open layer, or is one we are
    // taking away: one more step.
    if (landed && (!open.has(landed) || removing.has(landed))) {
      arm();
      history.back();
      return;
    }
    finish();
  };

  const start = () => {
    if (started || !canPush) return;
    started = true;
    // Rule 5: a reload with a sheet open leaves our entry as the current one.
    // Make it plain, and open nothing. (`history.back()` here could reload.)
    if (layerOf(history.state)) {
      try { history.replaceState(null, ''); } catch (e) { /* keep going without it */ }
    }
    win.addEventListener('popstate', onPop);
  };

  const stop = () => {
    if (!started) return;
    started = false;
    clearTimeout(timer);
    timer = null;
    win.removeEventListener('popstate', onPop);
  };

  // Opens a layer: pushes its entry (rule 1), or replaces the current entry
  // when that is a sheet entry whose own layer is not open (rule 9: one left by
  // a reload, or by a Forward, with or without the map open). Returns false
  // when it was not opened (a close is in flight): the caller then opens
  // nothing.
  const openLayer = (layer) => {
    if (!LAYERS[layer] || removing) return false;
    if (open.has(layer)) return true;            // already up: nothing to add
    const here = canPush && started ? layerOf(history.state) : null;
    const stale = here && !open.has(here);
    open.add(layer);
    if (!canPush || !started) return true;
    try {
      if (stale) history.replaceState({ sheet: layer }, '');
      else history.pushState({ sheet: layer }, '');
      entry.add(layer);
    } catch (e) { /* no entry for this one: it closes without a step back */ }
    return true;
  };

  // `from` goes and `to` stands on its entry, with no step through history.
  // False when nothing changed (a close is in flight, `from` is not open or
  // `to` is).
  const swap = (from, to) => {
    if (!LAYERS[to] || removing || !open.has(from) || open.has(to)) return false;
    const owned = entry.has(from);
    dropLayer(from);
    open.add(to);
    if (!owned) return true;
    try {
      history.replaceState({ sheet: to }, '');
      entry.add(to);
    } catch (e) { /* as in openLayer */ }
    return true;
  };

  // Closes the named layers (rules 3, 4, 10, 11) and then runs `then`.
  // Returns false when the call was ignored because a close is in flight.
  const closeLayers = (layers, then) => {
    if (removing) return false;
    const names = (Array.isArray(layers) ? layers : [layers]).filter((l) => open.has(l));
    if (names.length === 0) {
      if (then) then();
      return true;
    }
    if (!names.some((l) => entry.has(l))) {
      names.forEach(dropLayer);
      if (then) then();
      return true;
    }
    removing = new Set(names);
    after = then || null;
    arm();
    history.back();
    return true;
  };

  return {
    start,
    stop,
    open: openLayer,
    swap,
    close: closeLayers,
    isOpen: (layer) => open.has(layer),
    busy: () => Boolean(removing)
  };
};

/**
 * The controller, made once for the page. `closeLayer(name)` is how the page
 * learns that a layer has been closed (by Back, Forward or its own close);
 * it should only turn that layer's state off.
 */
export const useHistorySheet = (closeLayer) => {
  const latest = useRef(closeLayer);
  latest.current = closeLayer;
  const sheets = useRef(null);
  if (!sheets.current) {
    sheets.current = createSheetHistory({ closeLayer: (layer) => latest.current(layer) });
  }
  useEffect(() => {
    const s = sheets.current;
    s.start();
    return () => s.stop();
  }, []);
  return sheets.current;
};
