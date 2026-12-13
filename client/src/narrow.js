/**
 * Whether the page is laid out for a phone: the same 900 px line App.css
 * stacks the map above the list at. Decided by width, never by `isPhone()`:
 * a narrow desktop window and a tablet held upright get the phone's layout
 * too, and a tablet turned across the line gets the other one.
 *
 * Read once when the page starts, so a phone never mounts the map for a
 * moment before it is taken away (that would ask for tiles), and kept true
 * by the browser's own word when the width crosses the line. A browser with
 * no `matchMedia` (jsdom, a very old one) is read as wide.
 */
import { useState, useEffect } from 'react';

export const NARROW_QUERY = '(max-width: 900px)';

const query = () => (
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(NARROW_QUERY)
    : null
);

export const useNarrow = () => {
  const [narrow, setNarrow] = useState(() => {
    const q = query();
    return q ? q.matches : false;
  });
  useEffect(() => {
    const q = query();
    if (!q) return undefined;
    const sync = () => setNarrow(q.matches);
    sync();
    // Safari before 14 knows only the old pair of names.
    if (q.addEventListener) q.addEventListener('change', sync); else q.addListener(sync);
    return () => {
      if (q.removeEventListener) q.removeEventListener('change', sync); else q.removeListener(sync);
    };
  }, []);
  return narrow;
};
