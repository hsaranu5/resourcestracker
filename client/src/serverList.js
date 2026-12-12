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
 *   - A failure is said, with Retry (ListNotice): never an empty list that
 *     reads as "nothing here".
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

const EMPTY = { rows: null, from: null, at: null, problem: null, loading: true };

/**
 * { rows, from, at, problem, loading, retry }
 *
 *   rows     what to show, or null while there is nothing: not yet loaded, or
 *            the load failed and no copy is saved
 *   from     'server' (answered during this visit) or 'saved' (the copy)
 *   at       when: the answer's time, or the copy's savedAt
 *   problem  'failed' when the last request failed, else null
 *   retry    ask again; also the list's refresh
 *
 * `fetcher()` resolves to the array. It must keep its identity between
 * renders (useCallback), or every render asks again.
 */
export const useServerList = (key, fetcher) => {
  const [state, setState] = useState(EMPTY);
  // Latest request wins: an answer to an older one is dropped.
  const latest = useRef(0);

  const load = useCallback(() => {
    latest.current += 1;
    const id = latest.current;
    setState((s) => ({ ...s, loading: true }));
    return fetcher().then(
      (rows) => {
        if (id !== latest.current) return;
        saveList(key, rows);
        setState({ rows, from: 'server', at: new Date().toISOString(), problem: null, loading: false });
      },
      () => {
        if (id !== latest.current) return;
        setState((s) => {
          // Rows already on screen stay, whichever way they came.
          if (s.rows) return { ...s, problem: 'failed', loading: false };
          const saved = loadSavedList(key);
          if (saved) return { rows: saved.items, from: 'saved', at: saved.savedAt, problem: 'failed', loading: false };
          return { ...EMPTY, problem: 'failed', loading: false };
        });
      }
    );
  }, [key, fetcher]);

  useEffect(() => {
    load();
    // A request still out when the list leaves the screen answers nobody.
    return () => { latest.current += 1; };
  }, [load]);

  return { ...state, retry: load };
};

/**
 * What a list says about itself when its last request failed:
 *
 *   with rows   "Couldn't refresh · saved 2 hours ago"  [Retry]   above them
 *   without     `failed` (the caller's sentence)        [Retry]   in their place
 *
 * Nothing when all is well.
 */
export const ListNotice = ({ list, failed = "Couldn't load this list." }) => {
  // The age is re-read with the shared clock, so "5 min ago" doesn't go stale.
  const age = useClock(() => (list.at ? relativeTime(list.at) : ''));
  if (list.problem !== 'failed') return null;
  if (!list.rows) {
    return (
      <div className="list-error" role="alert">
        <p>{failed}</p>
        <p className="list-error-hint">Check your connection, then try again.</p>
        <button className="location-primary" onClick={list.retry} disabled={list.loading}>
          {list.loading ? 'Trying…' : 'Retry'}
        </button>
      </div>
    );
  }
  return (
    <div className="list-notice" role="status">
      <span>Couldn't refresh · {list.from === 'saved' ? 'saved' : 'loaded'} {age}</span>
      <button className="location-link" onClick={list.retry} disabled={list.loading}>
        {list.loading ? 'Trying…' : 'Retry'}
      </button>
    </div>
  );
};
