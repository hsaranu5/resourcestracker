/**
 * Whether the visitor has asked their device for less motion. Read at each
 * move, so a change takes hold at once. App.css has the same question for its
 * own transitions; this one is for what script moves (E1).
 */
export const calm = () => Boolean(
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)')?.matches
);
