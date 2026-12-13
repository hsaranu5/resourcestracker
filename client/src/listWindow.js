/**
 * How many of the list's cards are drawn (C5a). A phone that builds all 267
 * cards before anyone can tap is blocked while it does, so the list draws the
 * first 40 and ends with a real button, "Show 40 more places". An
 * IntersectionObserver presses the button while it is still 600 px below what
 * the visitor sees; a browser without one leaves the button to be pressed.
 *
 * The count belongs to a question (`resetKey`: category, radius, search, the
 * switch, the origin). Another question starts at 40 again in the same render,
 * so a long window is never drawn once more with the new answer.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export const STEP = 40;
const AHEAD = 600;

export const moreLabel = (left) => {
  const n = Math.min(STEP, left);
  return `Show ${n} more place${n === 1 ? '' : 's'}`;
};

/**
 * { count, left, buttonRef, grow, reach }
 *
 *   count      how many of `total` to draw
 *   left       how many are not drawn yet
 *   buttonRef  for the button that calls `grow`
 *   reach(i)   grows in steps of 40 until the card at `i` is drawn
 *
 * `scrollerRef` is the box that scrolls: with the page's own root the 600 px
 * would not reach inside a nested scroller, and the button would load only on
 * arrival. `from` is how many the first render draws, when the same list was
 * already longer in the other layout (C2).
 */
export const useListWindow = ({ total, resetKey, scrollerRef, from = STEP }) => {
  const [drawn, setDrawn] = useState({ key: resetKey, count: from });
  // Forgotten at once, not only passed over: Food and back to All is a new
  // question too, and must not bring back All's long window.
  if (drawn.key !== resetKey) setDrawn({ key: resetKey, count: STEP });
  const count = drawn.key === resetKey ? drawn.count : STEP;
  const left = Math.max(0, total - count);

  const atLeast = useCallback((next) => setDrawn((was) => {
    const now = was.key === resetKey ? was.count : STEP;
    const count = next(now);
    return count === now && was.key === resetKey ? was : { key: resetKey, count };
  }), [resetKey]);
  const grow = useCallback(() => atLeast((now) => now + STEP), [atLeast]);
  const reach = useCallback(
    (index) => atLeast((now) => Math.max(now, Math.ceil((index + 1) / STEP) * STEP)),
    [atLeast]
  );

  const buttonRef = useRef(null);
  // Made again after each step: a new observer reports where the button is
  // now, so one that is still within reach is pressed again.
  useEffect(() => {
    const button = buttonRef.current;
    if (!left || !button || typeof window.IntersectionObserver !== 'function') return undefined;
    const observer = new window.IntersectionObserver(
      (entries) => { if (entries.some((e) => e.isIntersecting)) grow(); },
      { root: (scrollerRef && scrollerRef.current) || null, rootMargin: `0px 0px ${AHEAD}px 0px` }
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [left, count, grow, scrollerRef]);

  return { count, left, buttonRef, grow, reach };
};
