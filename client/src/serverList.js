/**
 * A list that comes from the server, with a saved copy on the device: the
 * places, the events, the posts. One set of rules for all three, because a
 * visitor on a bad connection meets them all:
 *
 *   - A saved copy is written only when the server answers, never because a
 *     saved copy was put on screen. Its `savedAt` always means "the server
 *     said so then". It is the whole list: what is near the visitor today
 *     says nothing about where they open the page tomorrow.
 *   - The saved copy is only for a list with nothing on screen. A refresh
 *     that fails never replaces rows the server gave during this visit.
 *   - A failure is said, with Retry (ListNotice, and for the places the line in
 *     the count's slot, `useListLine`): never an empty list that reads as
 *     "nothing here".
 *   - A request that hangs is not left to hang: after 4 s the saved copy
 *     shows under "Still loading", after 8 s with nothing to show the page
 *     says it is taking long, after 60 s the request counts as failed. The
 *     request keeps running behind the saved copy, and its answer never
 *     moves a list the visitor has started to use.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { relativeTime } from './lib';
import { useClock } from './clock';

// The old keys ("offline:…") held only what lay within 15 miles of the
// visitor's last location. Those copies are never shown as the whole list.
const storageKey = (key) => `saved:${key}`;

export const saveList = (key, items) => {
  try {
    localStorage.setItem(storageKey(key), JSON.stringify({ savedAt: new Date().toISOString(), items }));
    localStorage.removeItem(`offline:${key}`);
  } catch (e) {
    // Storage full or blocked (private browsing): the page works without it.
  }
};

export const loadSavedList = (key) => {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(key)));
    return saved && Array.isArray(saved.items) ? saved : null;
  } catch (e) {
    return null;
  }
};

// A request on a weak signal mostly hangs; it doesn't fail. So time counts too.
export const SLOW_MS = 4000;      // show the saved copy, or say "Still loading"
export const LONG_MS = 8000;      // nothing to show at all: "This is taking long."
export const GIVE_UP_MS = 60000;  // drop the request; it counts as failed

// Whether the visitor has scrolled, tapped or typed, counted, not timed (a
// test may hold the clock still). A list that changes under a finger or in
// the middle of a sentence being read is worse than one that is a little old.
let touches = 0;
let listening = false;
const listen = () => {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  const mark = () => { touches += 1; };
  for (const type of ['scroll', 'wheel', 'pointerdown', 'touchstart', 'keydown']) {
    document.addEventListener(type, mark, { capture: true, passive: true });
  }
};

/** How often the visitor has touched the page so far: two readings that differ mean they did in between. */
export const visitorTouches = () => touches;

const EMPTY = { rows: null, from: null, at: null, problem: null, loading: true, update: null };

/**
 * { rows, from, at, problem, loading, update, retry, showUpdate }
 *
 *   rows        what to show, or null while there is nothing: not yet loaded,
 *               or the load failed and no copy is saved
 *   from        'server' (answered during this visit) or 'saved' (the copy)
 *   at          when: the answer's time, or the copy's savedAt
 *   problem     'failed'  the last request failed, or went 60 s unanswered
 *               'slow'    4 s without an answer, with rows on screen: the
 *                         saved copy put there now, or the rows a quiet
 *                         refresh is trying to replace
 *               'long'    8 s without an answer and nothing to show
 *               null      all is well
 *   update      true when the server's answer has arrived but is held back,
 *               because the visitor has scrolled, tapped or typed since the
 *               saved copy appeared: nothing moves until they ask
 *   retry       drop the request that is out and ask again; also the refresh
 *   showUpdate  put the held answer on screen
 *
 * `fetcher(signal)` resolves to the array. It must keep its identity between
 * renders (useCallback or module scope), or every render asks again.
 *
 * `shown` is false while the list is mounted but hidden (C1). It asks nothing
 * then, and asks again, quietly, each time it comes on screen: what was loaded
 * shows at once, and stays if that request fails or hangs.
 */
export const useServerList = (key, fetcher, shown = true) => {
  const [state, setState] = useState(EMPTY);
  const now = useRef(state);
  now.current = state;
  // Latest request wins: an answer to an older one is dropped.
  const latest = useRef(0);
  const out = useRef({ timers: [], controller: null });
  const shownAt = useRef(0);       // `touches` when the saved copy appeared
  const held = useRef(null);       // the answer kept back: { rows, at }

  const set = (next) => { now.current = next; setState(next); };

  const drop = useCallback(() => {
    latest.current += 1;
    out.current.timers.forEach(clearTimeout);
    if (out.current.controller) out.current.controller.abort();
    out.current = { timers: [], controller: null };
  }, []);

  const showSaved = useCallback((problem) => {
    const saved = loadSavedList(key);
    if (!saved) return false;
    shownAt.current = touches;
    set({ ...now.current, rows: saved.items, from: 'saved', at: saved.savedAt, problem, update: null });
    return true;
  }, [key]);

  // `asked`: the visitor pressed Retry, so the answer is theirs to see at once.
  const load = useCallback((asked = false) => {
    drop();
    listen();
    const id = latest.current;
    const controller = typeof AbortController === 'undefined' ? null : new AbortController();
    const finish = () => {
      out.current.timers.forEach(clearTimeout);
      out.current = { timers: [], controller: null };
    };
    const failed = () => {
      finish();
      // Rows already on screen stay, whichever way they came.
      if (now.current.rows) set({ ...now.current, problem: 'failed', loading: false });
      else if (!showSaved('failed')) set({ ...EMPTY, problem: 'failed', loading: false });
      else set({ ...now.current, loading: false });
    };
    out.current = {
      controller,
      timers: [
        setTimeout(() => {
          if (id !== latest.current) return;
          if (now.current.rows) {
            // A quiet refresh that hangs: the rows stay, and say so. An
            // earlier "Couldn't refresh" stays as it is.
            if (!now.current.problem) set({ ...now.current, problem: 'slow' });
          } else {
            showSaved('slow');
          }
        }, SLOW_MS),
        setTimeout(() => {
          if (id === latest.current && !now.current.rows) set({ ...now.current, problem: 'long' });
        }, LONG_MS),
        setTimeout(() => {
          if (id !== latest.current) return;
          drop();
          failed();
        }, GIVE_UP_MS)
      ]
    };
    set({ ...now.current, loading: true });
    return Promise.resolve().then(() => fetcher(controller ? controller.signal : undefined)).then(
      (rows) => {
        if (id !== latest.current) return;
        finish();
        // Written only here: `savedAt` means "the server said so then".
        saveList(key, rows);
        const at = new Date().toISOString();
        const s = now.current;
        if (!asked && s.rows && s.from === 'saved' && touches !== shownAt.current) {
          // The visitor is using the saved copy. Nothing moves; the line
          // becomes a button.
          held.current = { rows, at };
          set({ ...s, problem: null, loading: false, update: true });
        } else {
          held.current = null;
          set({ rows, from: 'server', at, problem: null, loading: false, update: null });
        }
      },
      () => {
        if (id === latest.current) failed();
      }
    );
  }, [key, fetcher, drop, showSaved]);

  const retry = useCallback(() => load(true), [load]);
  const showUpdate = useCallback(() => {
    if (!held.current) return;
    const { rows, at } = held.current;
    held.current = null;
    set({ rows, from: 'server', at, problem: null, loading: false, update: null });
  }, []);

  useEffect(() => {
    if (!shown) return undefined;
    // Nobody is reading it yet, so only what they touch from here on holds an
    // answer back.
    shownAt.current = touches;
    load();
    return () => {
      // A request still out when the list leaves the screen answers nobody,
      // and its "Still loading" goes with it. An answer held back goes in now:
      // nothing moves in front of anyone.
      drop();
      showUpdate();
      const { problem } = now.current;
      if (problem === 'slow' || problem === 'long') set({ ...now.current, problem: null });
    };
  }, [load, drop, showUpdate, shown]);

  return { ...state, retry, showUpdate };
};

/**
 * The one line the places' list keeps in the count's slot (App.js) while it
 * can't be reached or is slow, or '' when all is well:
 *
 *   "Offline · list loaded 2 hours ago"    the browser is offline, or the
 *                                          request failed, and the rows came
 *                                          from the server during this visit
 *   "Offline · saved 2 hours ago"          the same, with the saved copy up
 *   "Still loading · saved 2 hours ago"    4 s without an answer (A4d)
 *
 * A held answer ("Show the updated list") has no age to tell, so it is no
 * line: App shows it as a button in the same slot.
 */
export const listLine = (list, offline, now) => {
  if (!list.rows) return '';
  const age = list.at ? relativeTime(list.at, now) : '';
  if (offline || list.problem === 'failed') {
    return `Offline · ${list.from === 'saved' ? 'saved' : 'list loaded'} ${age}`.trim();
  }
  if (list.problem === 'slow') {
    return `Still loading · ${list.from === 'saved' ? 'saved' : 'loaded'} ${age}`.trim();
  }
  return '';
};

/**
 * `listLine`, kept true as time passes. The snapshot is the phrase itself, so
 * the line re-renders when its words change ("just now" to "1 min ago"), and a
 * tick that changes nothing commits nothing; an offline page left alone for
 * hours reads "3 hours ago" with no input.
 */
export const useListLine = (list, offline) => useClock((clock) => listLine(list, offline, clock.ms));

/**
 * What a list says about itself when its request failed or is taking long. The
 * places say it in the count's slot instead (`useListLine`), so nothing moves
 * when it appears; the events and the posts, which have no slot, say it here:
 *
 *   with rows   "Couldn't refresh · saved 2 hours ago"   [Retry]
 *               "Still loading · saved 2 hours ago"      [Retry]
 *               [Show the updated list]                  the answer is held back
 *   without     `failed` (the caller's sentence)         [Retry]   in the rows' place
 *               "This is taking long."                   [Retry]   under the loading state
 *
 * Nothing when all is well.
 */
export const ListNotice = ({ list, failed = "Couldn't load this list." }) => {
  // The age is re-read with the shared clock, so "5 min ago" doesn't go stale.
  const age = useClock((clock) => (list.at ? relativeTime(list.at, clock.ms) : ''));
  const retry = (
    <button className="location-link" type="button" onClick={list.retry} disabled={list.loading && list.problem === 'failed'}>
      {list.loading && list.problem === 'failed' ? 'Trying…' : 'Retry'}
    </button>
  );
  if (!list.rows) {
    if (list.problem === 'long') {
      return <div className="list-notice list-notice-alone" role="status"><span>This is taking long.</span>{retry}</div>;
    }
    if (list.problem !== 'failed') return null;
    return (
      <div className="list-error" role="alert">
        <p>{failed}</p>
        <p className="list-error-hint">Check your connection, then try again.</p>
        <button className="location-primary" type="button" onClick={list.retry} disabled={list.loading}>
          {list.loading ? 'Trying…' : 'Retry'}
        </button>
      </div>
    );
  }
  if (list.update) {
    return (
      <div className="list-notice" role="status">
        <button className="location-link" type="button" onClick={list.showUpdate}>Show the updated list</button>
      </div>
    );
  }
  if (list.problem !== 'failed' && list.problem !== 'slow') return null;
  return (
    <div className="list-notice" role="status">
      <span>
        {list.problem === 'slow' ? 'Still loading' : "Couldn't refresh"} · {list.from === 'saved' ? 'saved' : 'loaded'} {age}
      </span>
      {retry}
    </div>
  );
};
