/**
 * The rule for every file the page loads on demand (the ZIP table today; the
 * map and the takeaway later).
 *
 * Such a file can fail to arrive for two different reasons, and the visitor
 * needs different words for each:
 *
 *   - no connection: "Couldn't …" with Retry. A Retry is a fresh import(),
 *     so it really asks again (React.lazy alone would remember the failure).
 *   - the page is older than the site: a tab left open across a release asks
 *     for a file that no longer exists. Asking again can never work, so when
 *     a Retry fails while the browser is online the words become "This page
 *     is out of date." with a Reload button. The page never reloads by
 *     itself: someone may be halfway through a list.
 *
 *   loadChunk(() => import('./thing'))                  the first try
 *   loadChunk(() => import('./thing'), { retry: true }) a Retry
 *
 * It resolves to the module. When it rejects, the error's `stale` says which
 * of the two it was.
 *
 * Two changes outside this file make the rule hold: the host answers 404, not
 * the page, for a missing file under /static/ (vercel.json), and the service
 * worker never stores a page as a script (public/sw.js).
 */
export const loadChunk = (importer, { retry = false } = {}) =>
  new Promise((resolve) => resolve(importer())).catch((cause) => {
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    const error = new Error('A file the page needs could not be loaded.');
    error.cause = cause;
    error.stale = retry && online;
    throw error;
  });
