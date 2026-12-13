/**
 * Which of the list's cards are drawn (C5a, C5b). A phone that builds all 267
 * cards before anyone can tap is blocked while it does, so the list draws the
 * first 40 and ends with a real button, "Show 40 more places". An
 * IntersectionObserver presses the button while it is still 600 px below what
 * the visitor sees; a browser without one leaves the button to be pressed.
 *
 * A card far down (a pin's, or the one a list in the other layout stood at) is
 * not reached by drawing all before it: the window moves to it, and starts with
 * "Show earlier places".
 *
 * The window belongs to a question (`resetKey`: category, radius, search, the
 * switch, the origin). Another question starts at the first 40 again in the
 * same render, so a long window is never drawn once more with the new answer.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export const STEP = 40;
const BEFORE = 10;
const AHEAD = 600;

export const EARLIER = 'Show earlier places';
export const moreLabel = (left) => {
  const n = Math.min(STEP, left);
  return `Show ${n} more place${n === 1 ? '' : 's'}`;
};

/**
 * A window: the cards `start` to `end` (not drawn itself) of the list, and the
 * number of the card the folded groups stand before. That one stays as the
 * window grows at either end, so the groups never move under a finger.
 */
const windowFrom = (start) => ({ start, end: start + STEP, groupsAt: start + STEP });
const FIRST = windowFrom(0);

/** 40 cards around the one at `index`: 10 before it, or from the first. */
export const windowAt = (index) => (index < STEP - BEFORE ? FIRST : windowFrom(index - BEFORE));

/** The 40 cards before the groups, for a list that stood at a card in one of them. */
export const windowBefore = (groupsAt) => windowFrom(Math.max(0, groupsAt - STEP));

// The list can get shorter under the same question (the clock closes places).
const fit = (win, total) => {
  if (total <= STEP) return FIRST;
  return win.start >= total ? windowAt(total - 1) : win;
};

/**
 * { start, end, groupsAt, left, buttonRef, grow, earlier, jump }
 *
 *   left       how many after the window are not drawn yet
 *   buttonRef  for the button that calls `grow`
 *   grow()     draws 40 more at the end, `earlier()` 40 more at the start
 *   jump(i)    draws the 40 around the card at `i` instead
 *
 * `scrollerRef` is the box that scrolls: with the page's own root the 600 px
 * would not reach inside a nested scroller, and the button would load only on
 * arrival. `from()` gives the window of the first render, when the same list
 * stood somewhere in the other layout (C2).
 */
export const useListWindow = ({ total, resetKey, scrollerRef, from }) => {
  const [drawn, setDrawn] = useState(() => ({ key: resetKey, win: from ? from() : FIRST }));
  // Forgotten at once, not only passed over: Food and back to All is a new
  // question too, and must not bring back All's long window.
  if (drawn.key !== resetKey) setDrawn({ key: resetKey, win: FIRST });
  const { start, end, groupsAt } = fit(drawn.key === resetKey ? drawn.win : FIRST, total);
  const left = Math.max(0, total - end);

  const change = useCallback((next) => setDrawn((was) => (
    { key: resetKey, win: next(fit(was.key === resetKey ? was.win : FIRST, total)) }
  )), [resetKey, total]);
  const grow = useCallback(() => change((win) => ({ ...win, end: win.end + STEP })), [change]);
  const earlier = useCallback(() => change((win) => ({ ...win, start: Math.max(0, win.start - STEP) })), [change]);
  const jump = useCallback((index) => change(() => windowAt(index)), [change]);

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
  }, [left, start, end, grow, scrollerRef]);

  return { start, end, groupsAt, left, buttonRef, grow, earlier, jump };
};
