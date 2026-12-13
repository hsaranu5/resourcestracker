/**
 * For unit tests about every place: the list draws 40 cards at a time (C5a)
 * and jsdom has no IntersectionObserver to draw the rest, so this presses
 * "Show N more places" until it is gone. Returns the container.
 */
import { fireEvent } from '@testing-library/react';

export const showAll = (container) => {
  for (let button; (button = container.querySelector('.show-more'));) fireEvent.click(button);
  return container;
};
