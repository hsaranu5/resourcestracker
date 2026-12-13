/**
 * For unit tests about every place: the list draws 40 cards at a time (C5a)
 * and jsdom has no IntersectionObserver to draw the rest, so this presses
 * "Show N more places" until it is gone, and opens the two groups that stand
 * folded after the first 40 (C5c). Returns the container.
 */
import { fireEvent } from '@testing-library/react';

export const showAll = (container) => {
  for (let button; (button = container.querySelector('.show-more'));) fireEvent.click(button);
  container.querySelectorAll('.group-fold[aria-expanded="false"]').forEach((button) => fireEvent.click(button));
  return container;
};

/**
 * The drawn cards of places you can go to, without the phone-only and the
 * call-first groups. With more than 40 such places the groups stand folded
 * between the 40th and the 41st; otherwise the first group's heading ends them.
 */
export const placedCards = (container) => {
  const out = [];
  for (const el of container.querySelector('.resource-list').children) {
    if (el.matches('.resource-item')) out.push(el);
    else if (el.matches('.list-group-head:not(.group-fold-head):not(.more-places)')) break;
  }
  return out;
};

/** The drawn cards of the group whose heading matches: in its own box when it was folded, up to the next heading when not. */
export const groupCards = (container, pattern) => {
  const head = [...container.querySelectorAll('.resource-list > .list-group-head')].find((h) => pattern.test(h.textContent));
  if (!head) return [];
  if (head.matches('.group-fold-head')) {
    const box = container.querySelector(`#${head.querySelector('button').getAttribute('aria-controls')}`);
    return box ? [...box.querySelectorAll('.resource-item')] : [];
  }
  const out = [];
  for (let el = head.nextElementSibling; el && el.matches('.resource-item'); el = el.nextElementSibling) out.push(el);
  return out;
};
