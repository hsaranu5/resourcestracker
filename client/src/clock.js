/**
 * One shared clock for everything that depends on the time of day.
 *
 * A status worked out only when a card renders goes stale: a badge would keep
 * saying "Open now" past closing time. So there is one timer for the whole
 * page. It ticks each minute while the page is visible, and re-reads the time
 * when the page comes back into view and just before printing.
 *
 * The clock lives here, not in App state. A `now` in App would re-render every
 * card every minute; through useSyncExternalStore each badge's snapshot is its
 * own words (a string), so a badge re-renders only when its words change, and
 * a tick that flips nothing commits nothing.
 */
import { useSyncExternalStore, createContext, useContext } from 'react';
import { flushSync } from 'react-dom';
import { kcClock, kcZone, statusLabel, statusTone, printLabel } from './hours';
import { placeStatus } from './status';

const MINUTE = 60000;

let clock = kcClock();
let readAt = Date.now();
let timer = null;
const listeners = new Set();

const read = () => {
  readAt = Date.now();
  clock = kcClock(new Date(readAt));
};

/** Kansas City's clock as of the last tick; read afresh while nothing is listening. */
export const currentClock = () => {
  if (listeners.size === 0 && Date.now() - readAt >= 1000) read();
  return clock;
};

const notify = () => { listeners.forEach((listener) => listener()); };

/**
 * Re-read the time and tell every reader. `sync` commits the result before
 * returning: when a click handler calls window.print(), `beforeprint` fires
 * inside that handler, and an ordinary update would land only after the print
 * preview had been built from the old words.
 */
export const refreshClock = (sync = false) => {
  read();
  if (sync) flushSync(notify); else notify();
};

const arm = () => {
  clearTimeout(timer);
  // On the minute, so every badge turns over together and on time.
  timer = setTimeout(() => {
    refreshClock();
    arm();
  }, MINUTE - (Date.now() % MINUTE));
};

const onVisibility = () => {
  if (document.visibilityState === 'hidden') {
    clearTimeout(timer);
    timer = null;
  } else {
    refreshClock();
    arm();
  }
};

const onBeforePrint = () => refreshClock(true);

const subscribe = (listener) => {
  if (listeners.size === 0) {
    read();
    arm();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeprint', onBeforePrint);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearTimeout(timer);
      timer = null;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeprint', onBeforePrint);
    }
  };
};

/** A value that follows the clock. `snapshot(clock)` must return a string or a number, never a new object. */
export const useClock = (snapshot) => useSyncExternalStore(subscribe, () => snapshot(currentClock()));

/**
 * The search that is on, for the badges inside it: { search, text }, or null.
 * The card, the detail sheet and the map's popup then read a searched
 * service's own hours (status.js). The printout and the admin screens have
 * no search around them, and keep the place's own status.
 */
export const SearchContext = createContext(null);

/** A place's badge, kept true as time passes: { words, tone }. */
export const useOpenStatus = (resource) => {
  const asked = useContext(SearchContext);
  const snapshot = useClock((now) => {
    const read_ = placeStatus(resource, now, asked);
    return `${statusTone(read_)}|${statusLabel(read_)}`;
  });
  const cut = snapshot.indexOf('|');
  return { tone: snapshot.slice(0, cut), words: snapshot.slice(cut + 1) };
};

/** A place's status in the printout's words, re-read at the moment of printing. */
export const usePrintStatus = (resource) => useClock((now) => printLabel(placeStatus(resource, now)));

let dateLine = { key: '', text: '' };

/** Today's date in Kansas City, written out: "Monday, December 14, 2026". */
export const useKcDate = () => useClock((now) => {
  const key = `${now.year}-${now.month}-${now.date}`;
  if (dateLine.key !== key) {
    dateLine = {
      key,
      text: new Date(now.ms).toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', ...kcZone
      })
    };
  }
  return dateLine.text;
});
