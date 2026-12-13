import React, { forwardRef, useEffect, useLayoutEffect, useRef } from 'react';
import { pinTitle } from '../lib';
import { OpenBadge } from './ResourceList';

/**
 * The services behind a tapped pin that stands for several (C4d), on a phone's
 * map: a row each, name and status, in the box PinCard then fills with the one
 * chosen. No place has been picked yet, so nothing is recorded until a row is.
 *
 * The heading stays put and the rows scroll under it. Focus, Escape and `ref`
 * are as PinCard has them.
 */
const PinPlaces = forwardRef(({ places, onClose, onPick }, ref) => {
  const heading = useRef(null);
  const key = places.map((p) => p.id).join('|');
  useLayoutEffect(() => { heading.current.focus({ preventScroll: true }); }, [key]);

  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <section className="pin-card pin-places" aria-labelledby="pin-card-name" ref={ref}>
      <div className="pin-card-top">
        <h2 id="pin-card-name" tabIndex={-1} ref={heading}>{pinTitle(places)}</h2>
        <button type="button" className="pin-card-close" aria-label="Close" onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <ul className="pin-places-list">
        {places.map((place) => (
          <li key={place.id}>
            <button type="button" className="pin-place" onClick={() => onPick(place)}>
              <span className="pin-place-name">{place.name}</span>
              <OpenBadge resource={place} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
});

export default PinPlaces;
