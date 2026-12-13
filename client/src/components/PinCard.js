import React, { forwardRef, useEffect, useLayoutEffect, useRef } from 'react';
import Icon from '../icons';
import { googleMapsUrl, eligibilityNote, addressesInHours, telHref } from '../lib';
import { track } from '../usage';
import { OpenBadge, VerifiedWarning } from './ResourceList';

/**
 * The place behind a tapped pin, on a phone's map (C4a): a card along the
 * map's bottom edge, or at its right side when the phone lies on its side
 * (App.css). It stands in for Leaflet's popup, which covered the map, and for
 * the flight to zoom 14, which lost the visitor's bearings. `ref` is the card's
 * box, which the map reads to keep the pin clear of it.
 *
 * Its heading takes the focus, so a screen reader says the name. Closing gives
 * it back to the pin (MapView).
 */
const PinCard = forwardRef(({ resource, escapes, onClose, onShowDetail, onShowInList }, ref) => {
  const heading = useRef(null);
  useLayoutEffect(() => { heading.current.focus({ preventScroll: true }); }, [resource.id]);

  // Not while the details lie over the map: Escape is theirs then.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!escapes) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [escapes]);

  const label = String(resource.id);
  const call = telHref(resource.phone);
  const maps = googleMapsUrl(resource);
  // One Directions link would pick one of the two: the details have both.
  const twoAddresses = Boolean(addressesInHours(resource));
  const who = eligibilityNote(resource);

  return (
    <section className="pin-card" aria-labelledby="pin-card-name" ref={ref}>
      <div className="pin-card-top">
        <h2 id="pin-card-name" tabIndex={-1} ref={heading}>{resource.name}</h2>
        <button type="button" className="pin-card-close" aria-label="Close" onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="badge-row">
        <OpenBadge resource={resource} />
        <VerifiedWarning resource={resource} />
      </div>
      {who && (
        <div className="eligibility">
          <Icon name="users" size={12} />
          <span className="visually-hidden">Who it's for or what to bring: </span>
          <span className="eligibility-text">{who}</span>
        </div>
      )}
      <div className="pin-card-actions">
        {call && (
          <a className="pin-card-action" href={call} onClick={() => track('call', { label })}>
            <Icon name="phone" size={13} /> Call
          </a>
        )}
        {maps && !twoAddresses && (
          <a
            className="pin-card-action"
            href={maps}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track('directions', { label })}
          >
            <Icon name="directions" size={13} /> Directions
          </a>
        )}
        <button type="button" className="pin-card-action" onClick={(e) => onShowDetail(resource, e.currentTarget)}>
          <Icon name={twoAddresses ? 'directions' : 'info'} size={13} />
          {twoAddresses ? ' Two addresses: see details' : ' Details'}
        </button>
        <button type="button" className="pin-card-action" onClick={() => onShowInList(resource)}>
          Show in list
        </button>
      </div>
    </section>
  );
});

export default PinCard;
