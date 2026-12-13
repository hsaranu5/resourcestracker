import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../icons';
import BottomNav from './BottomNav';

// A browser without one never shows the bar and keeps the nav: nothing is lost.
const canWatch = () => typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function';

// Focus a keyboard put there. A tap leaves focus on its button too, and that
// must not hold the nav. A browser that doesn't know the selector throws.
const holdsKeyboardFocus = (box) => {
  try { return Boolean(box && box.querySelector(':focus-visible')); } catch (e) { return false; }
};

/**
 * The foot of a narrow screen (C4c). Search, chips and the List | Map switch
 * scroll away with the list, so once all of the head is out of view a bar
 * takes the bottom nav's place: back to the filters, over to the map and, with
 * a tick, the takeaway. The nav comes back with the head. It is never swapped
 * out from under a keyboard that stands in it.
 *
 * The state lives here, not in App, so the swap doesn't draw the list again in
 * the middle of a scroll.
 *
 *   ref.look()       measure now; for App, right after it puts a scroll back,
 *                    so the nav doesn't flash first
 *   ref.focusTake()  focus "Take N"; false when it isn't on screen
 *   shown            the list is what is on screen, on a narrow one
 *   still            the takeaway lies over it: nothing is measured, because
 *                    printing hides the list and it would measure as 0
 *   onFocusLost      the bar is leaving with the focus in it
 */
const ListBar = ({ ref, columnRef, shown, still, ticked, onFilters, onMap, onTake, onFocusLost, activeTab, onTabChange }) => {
  const [up, setUp] = useState(false);
  const barRef = useRef(null);
  const navRef = useRef(null);
  const takeRef = useRef(null);
  const lost = useRef(onFocusLost);
  useLayoutEffect(() => { lost.current = onFocusLost; });

  const look = useCallback(() => {
    const column = columnRef.current;
    const head = column && column.querySelector('.find-head');
    if (!head || !canWatch()) return;
    const away = head.getBoundingClientRect().bottom <= column.getBoundingClientRect().top;
    if (!away && barRef.current && barRef.current.contains(document.activeElement)) lost.current();
    setUp(away && !holdsKeyboardFocus(navRef.current));
  }, [columnRef]);

  useImperativeHandle(ref, () => ({
    look,
    focusTake: () => {
      if (!takeRef.current) return false;
      takeRef.current.focus({ preventScroll: true });
      return true;
    }
  }), [look]);

  useEffect(() => {
    const column = columnRef.current;
    const head = column && column.querySelector('.find-head');
    if (!shown || still || !head || !canWatch()) return undefined;
    const observer = new window.IntersectionObserver(look, { root: column });
    observer.observe(head);
    return () => observer.disconnect();
  }, [shown, still, look, columnRef]);

  const on = shown && up;
  return (
    <>
      {on && (
        <div className="list-bar" role="group" aria-label="List controls" ref={barRef}>
          <button type="button" onClick={() => { onFilters(); look(); }}>
            <Icon name="search" size={14} /> <span>Search &amp; filters</span>
          </button>
          <button type="button" onClick={onMap}>
            <Icon name="pin" size={14} /> <span>Map</span>
          </button>
          {ticked > 0 && (
            <button type="button" ref={takeRef} aria-label={`Take ${ticked} with me`} onClick={onTake}>
              <Icon name="list" size={14} /> <span>Take {ticked}</span>
            </button>
          )}
        </div>
      )}
      {/* By the time this runs the focus has left the old button but has not
          reached the next one, so it looks a moment later. */}
      <BottomNav
        ref={navRef}
        away={on}
        activeTab={activeTab}
        onTabChange={onTabChange}
        onBlur={() => setTimeout(() => { if (shown && !still) look(); }, 0)}
      />
    </>
  );
};

export default ListBar;
