import { useEffect, useRef } from 'react';

const STOPS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Keeps the focus inside a dialog that lies over the page (the takeaway, a
 * place's details): Tab and Shift-Tab go round, and focus that lands beneath
 * comes back to `toStart`. App also makes the page beneath `inert`, which older
 * browsers ignore, so this has to hold without it. Escape closes. App puts the
 * focus back where it came from.
 *
 * One dialog at a time: two would pull the focus back and forth for ever.
 */
export const useDialogFocus = (box, toStart, onClose) => {
  const close = useRef(onClose);
  close.current = onClose;
  const start = useRef(toStart);
  start.current = toStart;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        close.current();
        return;
      }
      if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
      const stops = [...box.current.querySelectorAll(STOPS)];
      if (stops.length === 0) return;
      const at = document.activeElement;
      const side = e.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
      // Something left to go to on that side: the browser does it.
      if (box.current.contains(at) && stops.some((stop) => at.compareDocumentPosition(stop) & side)) return;
      e.preventDefault();
      stops[e.shiftKey ? stops.length - 1 : 0].focus();
    };
    // Focus can also arrive from the browser's own bars.
    const onFocus = (e) => {
      if (box.current && !box.current.contains(e.target)) start.current();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocus);
    };
  }, [box]);
};
