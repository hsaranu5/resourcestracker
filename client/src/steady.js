import { useCallback, useLayoutEffect, useRef } from 'react';

// The same function for as long as the page stands, that does what the newest
// one does: for the map, which is not drawn again while its props are the same.
export const useSteady = (fn) => {
  const newest = useRef(fn);
  useLayoutEffect(() => { newest.current = fn; });
  return useCallback((...args) => newest.current(...args), []);
};
