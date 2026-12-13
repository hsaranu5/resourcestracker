import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../icons';
import {
  categoryOf, googleMapsUrl, organizationLine, eligibilityNote, confirmNote, isFindable, addressesInHours, telHref
} from '../lib';
import { useOpenStatus } from '../clock';
import { textAction } from '../crisis';
import { isPhone } from '../device';
import { calm } from '../motion';
import { track } from '../usage';
import { OUTSIDE, offerLabel } from '../empty';
import { NOTHING_OPEN, closedLabel } from '../openNow';
import { EARLIER, STEP, moreLabel, useListWindow, windowAt, windowBefore } from '../listWindow';
import { BED_HEAD, ANSWERING_HEAD, SEE_WHO, OPENED_LEAD, OPENED_ACTION } from '../night';

// "Closed · opens Mon 8:30 am", or with a search on "Dental: opens Wed 11 am".
const OPENS = /(?:· |: )opens /;

// Brings a card into view in the box that scrolls it, clear of the head that
// stays at the box's top on a computer. The head's height depends on its width
// and on what it says, so it is read at the time. Only a near card glides: one
// more than a screen away is simply there (C5b), and so is any for a visitor
// who wants less motion.
const bringIntoView = (el, box, atOnce) => {
  const head = box && box.querySelector('.find-head');
  const sticks = head && window.getComputedStyle(head).position === 'sticky';
  el.style.scrollMarginTop = sticks ? `${head.offsetHeight}px` : '';
  let far = atOnce || calm();
  if (box && !far) {
    const card = el.getBoundingClientRect();
    const view = box.getBoundingClientRect();
    far = Math.max(view.top - card.bottom, card.top - view.bottom) > view.height;
  }
  el.scrollIntoView({ behavior: far ? 'auto' : 'smooth', block: 'nearest' });
};

// A tick's name starts with the word under its box (D2b).
const tickName = (name, ticked) => (ticked ? `Added: ${name}, on the printed list` : `Add ${name} to the printed list`);

const zipOf = (r) => (r.zip_code || '').trim().slice(0, 5);

/**
 * The status badge of a place: what placeStatus() says, in the words of
 * statusLabel(), kept true by the shared clock (clock.js). It re-renders only
 * when its own words change.
 */
export const OpenBadge = ({ resource }) => {
  const { words, tone } = useOpenStatus(resource);
  if (!words) return null;
  // "Closed · opens Mon 8:30 am": on the narrowest phones the word "opens" is
  // hidden from the eye (App.css) so the badge keeps to its row; a screen
  // reader still says it.
  const found = OPENS.exec(words);
  if (!found) return <span className={`badge ${tone}`}>{words}</span>;
  const cut = found.index + found[0].length - 'opens '.length;
  return (
    <span className={`badge ${tone}`}>
      {words.slice(0, cut)}<span className="badge-opens">opens </span>{words.slice(cut + 'opens '.length)}
    </span>
  );
};

// Shown on places nobody has confirmed with the provider, so an unconfirmed
// listing doesn't look as trustworthy as a confirmed one. It takes the whole
// record: the words depend on whether there is a number to call (confirmNote).
export const VerifiedWarning = ({ resource, className = 'badge badge-warn' }) => {
  const note = confirmNote(resource);
  if (!note) return null;
  return (
    <span className={note.callable ? className : `${className} badge-no-number`} title={note.hint}>
      <Icon name="alert" size={11} /> {note.badge}
    </span>
  );
};

/** Nowhere to walk in: a phone or text line, useful from anywhere, or a place that gives its address by phone. */
export const isPhoneOnly = (r) => !isFindable(r);

/**
 * Under Shelter (B3h): one row of two phone links above everything, the
 * hotline that finds a bed and 211 for when it doesn't answer (bed.js). The
 * numbers are text, so a library computer can read them off.
 */
export const BedRow = ({ links }) => {
  if (!links || links.length === 0) return null;
  return (
    <div className="bed-row" role="group" aria-label="Call for a shelter bed">
      {links.map((link) => (
        <a
          key={link.key}
          className={`bed-link bed-${link.key}`}
          href={link.href}
          onClick={() => track('call', { label: String(link.id) })}
        >
          <span className="bed-label">
            {link.prefix && <span className="bed-prefix">{link.prefix}</span>}
            {link.label}
          </span>{' '}
          <span className="bed-number">{link.number}</span>
        </a>
      ))}
    </div>
  );
};

/**
 * What stands at the top of the list when the filters leave nothing to walk
 * to (empty.js leadFor): the sentence, the wider radius that has a match, and
 * Clear filters; or, outside the area, "Show all places" and "Enter a ZIP".
 * Phone lines follow it, because they answer from anywhere. With nothing at
 * all left it is the empty state.
 */
export const ListLead = ({ lead, onOffer, onClear, onShowAll, onEnterZip }) => {
  if (!lead) return null;
  return (
    <div className={`list-lead ${lead.empty ? 'empty-state' : ''}`}>
      {lead.kind === 'outside' && <p className="list-lead-text">{OUTSIDE}</p>}
      {lead.kind === 'none' && <p className="list-lead-text">{lead.sentence}</p>}
      <div className="list-lead-buttons">
        {lead.kind === 'outside' ? (
          <>
            <button className="list-lead-button list-lead-primary" onClick={onShowAll}>Show all places</button>
            <button className="list-lead-button" onClick={onEnterZip}>Enter a ZIP</button>
          </>
        ) : (
          <>
            {lead.offer && (
              <button className="list-lead-button list-lead-primary" onClick={onOffer}>{offerLabel(lead.offer)}</button>
            )}
            {lead.kind === 'none' && <button className="list-lead-button" onClick={onClear}>Clear filters</button>}
          </>
        )}
      </div>
    </div>
  );
};

const ResourceList = ({
  resources,
  onSelectResource,
  selectedResource,
  onShowDetail,
  showDistance = true,
  selectedForPrint,
  onTogglePrint,
  askCost,
  // With "Open now" on (B3c): `resources` are the shown places; these are the
  // call-first ones (null with the switch off), how many closed ones are
  // hidden, and what the first sentence and the last button do.
  callFirst = null,
  closedCount = 0,
  nothingOpen = false,
  // With a location set and the three closest places closed (B3f): the row
  // above the cards, and what its button does.
  closestClosed = false,
  // With no walk-in place open (B3g): the line, its cards, whether a place has
  // opened since it was worked out, and what the tap on that does.
  night = null,
  nightStale = false,
  onNightUpdate,
  onShowOpen,
  onShowClosed,
  listRef,
  // The cards are drawn 40 at a time (C5a, listWindow.js): the question they
  // answer (another one starts at 40 again) and the box that scrolls them.
  resetKey = '',
  scrollerRef = null,
  // What this list has drawn and opened, kept for the list that takes its
  // place when the map is expanded or put back (C2). App sets `moving` as it
  // switches, and `first`, the id of the card that stood first in view; the new
  // list then starts with the cards around that one (C5b).
  keptRef = null,
  // The id a phone's "Show in list" asked for (C4a): its card is shown at once
  // and its Details button takes the focus, as the pressed one has gone.
  askedRef = null
}) => {
  const itemRefs = useRef({});
  const [taken] = useState(() => {
    const kept = keptRef && keptRef.current;
    return kept && kept.moving && kept.key === resetKey ? kept : null;
  });
  const [nightOpen, setNightOpen] = useState(taken ? taken.nightOpen : false);

  // Phone and text lines have no distance, so a distance-sorted list dumps
  // them at the bottom looking like the least relevant results. They are not —
  // they work from anywhere. Give them their own labelled block instead.
  // A walk-in place whose coordinates we lack is not one of them: it stays in
  // the main list, after the places with a distance (App.js sorts it there).
  const placed = resources.filter((r) => !isPhoneOnly(r));
  const { start, end, groupsAt, left, buttonRef, grow, earlier, jump } = useListWindow({
    total: placed.length,
    resetKey,
    scrollerRef,
    from: taken && taken.first != null
      ? () => {
        const index = placed.findIndex((r) => String(r.id) === taken.first);
        return index < 0 ? windowBefore(taken.groupsAt) : windowAt(index);
      }
      : undefined
  });
  const later = callFirst || [];
  // The call-first group holds both kinds, places you can go to first.
  const laterPlaced = later.filter((r) => !isPhoneOnly(r));
  const laterPhone = later.filter(isPhoneOnly);

  // With more places than the first 40, the two groups stand right after those
  // 40 (or the 40 a jump drew) as buttons that open them in place (C5c): after
  // the whole list they would move away with every 40 cards that load. With
  // fewer they are drawn open, as there a closed one could hide every match.
  // Another question closes them again.
  const folded = placed.length > STEP;
  const [unfolded, setUnfolded] = useState(taken ? taken.unfolded : { key: resetKey });
  if (unfolded.key !== resetKey) setUnfolded({ key: resetKey });
  const isUnfolded = (group) => unfolded.key === resetKey && Boolean(unfolded[group]);
  const toggleGroup = (group) => setUnfolded((was) => ({ ...was, [group]: !was[group] }));

  // Tapping a pin on the map brings its card into view here — the mirror of
  // a list click flying the map to the pin. A card outside the drawn ones, or
  // in a folded group (the small map draws the call-first places too), is drawn
  // first, and scrolled to once it is there.
  const wanted = useRef(null);
  const jumped = useRef(false);
  useEffect(() => {
    // Not as the layout switches: the list keeps its place, and the picked
    // card may be far from it.
    const moving = keptRef && keptRef.current.moving;
    wanted.current = moving ? null : selectedResource?.id ?? null;
    if (moving) keptRef.current.moving = false;
  }, [selectedResource, keptRef]);
  useEffect(() => {
    const id = wanted.current;
    if (id == null) return;
    const el = itemRefs.current[id];
    const index = el ? -1 : placed.findIndex((r) => r.id === id);
    if (index >= 0 && (index < start || index >= end)) { jumped.current = true; jump(index); return; }
    if (!el && folded && !isUnfolded('later') && later.some((r) => r.id === id)) { toggleGroup('later'); return; }
    wanted.current = null;
    const atOnce = jumped.current;
    jumped.current = false;
    if (askedRef && askedRef.current === id) {
      askedRef.current = null;
      if (!el) return;
      // In the middle, clear of the bar at the bottom of the screen.
      el.scrollIntoView({ block: 'center' });
      const details = el.querySelector('.card-actions > :last-child');
      if (details) details.focus({ preventScroll: true });
      return;
    }
    if (el) bringIntoView(el, scrollerRef && scrollerRef.current, atOnce);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the rows are only looked through, at a tap or a step
  }, [selectedResource, start, end, unfolded]);

  useEffect(() => {
    if (keptRef) keptRef.current = { key: resetKey, groupsAt, unfolded, nightOpen };
  }, [keptRef, resetKey, groupsAt, unfolded, nightOpen]);

  // The button's press draws cards where the button was, so a keyboard goes on
  // from the first of them. "Show earlier places" draws them above what is on
  // screen, which is held where it was by hand: Safari has had scroll anchoring
  // only since version 27. A keyboard goes on from the card the button stood
  // over.
  const goOn = useRef(null);
  const showMore = () => {
    goOn.current = placed[end] ? { id: placed[end].id } : null;
    grow();
  };
  const showEarlier = () => {
    const { id } = placed[start];
    goOn.current = { id, top: itemRefs.current[id].getBoundingClientRect().top };
    earlier();
  };
  useLayoutEffect(() => {
    const next = goOn.current;
    goOn.current = null;
    const el = next && itemRefs.current[next.id];
    if (!el) return;
    const box = scrollerRef && scrollerRef.current;
    if (next.top != null && box) box.scrollTop += el.getBoundingClientRect().top - next.top;
    const control = el.querySelector('input, a, button');
    if (control) control.focus({ preventScroll: true });
  }, [start, end, scrollerRef]);

  // The line leaves with its filters; when it comes back it starts closed.
  useEffect(() => { if (!night) setNightOpen(false); }, [night]);

  // Nothing at all: the lead above the list (ListLead) says why and what to do.
  if (resources.length === 0 && later.length === 0 && closedCount === 0) return null;

  // The cards the night line has opened move up under it, they are not shown
  // twice: the phone-only block below leaves them out.
  const moved = night && nightOpen
    ? new Set([...night.bed, ...night.answering].map((r) => r.id))
    : null;
  const phoneOnly = resources.filter((r) => isPhoneOnly(r) && !(moved && moved.has(r.id)));

  const card = (resource) => {
    const cat = categoryOf(resource.type);
    const maps = googleMapsUrl(resource);
    // Hours that name a second address: one Directions link would send some
    // visitors to the wrong one. The sheet has a link for each.
    const twoAddresses = Boolean(addressesInHours(resource));
    const ticked = Boolean(selectedForPrint?.has(resource.id));
    const tel = telHref(resource.phone);
    // A crisis line that takes texts. Safe Place has no number to call: its
    // link says what to send, so the record's own "Text 4HELP" line goes. The
    // four that take calls too get the link on a phone only, where Directions
    // would stand (they have none); a library computer can't send a text.
    const textOnly = tel ? null : textAction(resource);
    const text = textOnly || (isPhone() ? textAction(resource) : null);
    return (
      <div
        key={resource.id}
        data-id={resource.id}
        ref={(el) => { itemRefs.current[resource.id] = el; }}
        className={`resource-item ${selectedResource?.id === resource.id ? 'selected' : ''}`}
        // With its Details button, the last one: if the tap opens the place,
        // that is where the focus goes when it closes.
        onClick={(e) => onSelectResource(resource, e.currentTarget.querySelector('.card-actions > :last-child'))}
      >
        <div className="resource-top">
          {/* The box with its word under it. A tap anywhere on the 44 px label
              ticks the place and leaves the card alone (D2b). */}
          {onTogglePrint && (
            <label className="card-tick" onClick={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                className="print-check"
                checked={ticked}
                onChange={() => onTogglePrint(resource.id)}
                aria-label={tickName(resource.name, ticked)}
              />
              <span className="card-tick-word" aria-hidden="true">{ticked ? 'Added' : 'Add'}</span>
            </label>
          )}
          <span className="resource-icon" style={{ background: cat.color }}>
            <Icon name={cat.key} size={17} />
          </span>
          <div className="resource-titles">
            <h3>{resource.name}</h3>
            {organizationLine(resource) && <div className="organization">{organizationLine(resource)}</div>}
          </div>
          {showDistance && resource.distanceMiles != null && (
            <span className="distance">
              {resource.distanceMiles < 0.1 ? '< 0.1' : resource.distanceMiles.toFixed(1)} mi
            </span>
          )}
          {/* A walk-in place we have no coordinates for: say so, don't guess. */}
          {showDistance && resource.distanceMiles == null && !isPhoneOnly(resource) && (
            <span className="distance distance-unknown">
              {zipOf(resource) ? `In ${zipOf(resource)} · ` : ''}distance not known
            </span>
          )}
        </div>

        <div className="badge-row">
          <OpenBadge resource={resource} />
          <VerifiedWarning resource={resource} />
          {isPhoneOnly(resource) && <span className="badge badge-phone">Phone only</span>}
        </div>

        {/* With "free" searched: the record doesn't say that this is free. */}
        {askCost && askCost.has(resource.id) && <div className="ask-cost">Ask what it costs</div>}

        {/* Under the badge row, so it can't push the badge down. */}
        {eligibilityNote(resource) && (
          <div className="eligibility">
            <Icon name="users" size={12} />
            <span className="visually-hidden">Who it's for or what to bring: </span>
            <span className="eligibility-text">{eligibilityNote(resource)}</span>
          </div>
        )}

        {resource.address && !textOnly && (
          <div className="address">
            <Icon name="pin" size={12} /> {resource.address}
            {resource.city ? `, ${resource.city}` : ''}
            {resource.state ? `, ${resource.state}` : ''}
            {resource.zip_code ? `, ${resource.zip_code}` : ''}
          </div>
        )}
        {resource.hours && (
          <div className="hours"><Icon name="clock" size={12} /> {resource.hours}</div>
        )}

        {/* Three peers, not one filled button and two afterthoughts. Whether a
            place is open and who it serves matters more than routing to it,
            and a full-width Directions on every card ranked nothing. */}
        <div className="card-actions">
          {tel && (
            <a
              className="action"
              href={tel}
              onClick={(e) => { e.stopPropagation(); track('call', { label: String(resource.id) }); }}
            >
              <Icon name="phone" size={13} /> {resource.phone}
            </a>
          )}
          {text && (
            <a
              className="action action-text"
              href={text.href}
              onClick={(e) => { e.stopPropagation(); track('call', { label: String(resource.id) }); }}
            >
              <Icon name="phone" size={13} /> {text.label}
            </a>
          )}
          {twoAddresses && (
            <button
              className="action"
              onClick={(e) => { e.stopPropagation(); onShowDetail(resource, e.currentTarget); }}
            >
              <Icon name="directions" size={13} /> Two addresses: see details
            </button>
          )}
          {maps && !twoAddresses && (
            <a
              className="action"
              href={maps}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => { e.stopPropagation(); track('directions', { label: String(resource.id) }); }}
            >
              <Icon name="directions" size={13} /> Directions
            </a>
          )}
          <button
            className="action"
            onClick={(e) => { e.stopPropagation(); onShowDetail(resource, e.currentTarget); }}
          >
            <Icon name="info" size={13} /> Details
          </button>
        </div>
      </div>
    );
  };

  // A group's heading over its cards, or (folded) the heading as a button.
  const group = (name, title, rows) => {
    if (rows.length === 0) return null;
    const words = `${title} (${rows.length})`;
    if (!folded) return <><h2 className="list-group-head">{words}</h2>{rows.map(card)}</>;
    const open = isUnfolded(name);
    return (
      <>
        <h2 className="list-group-head group-fold-head">
          <button
            type="button"
            className="group-fold"
            aria-expanded={open}
            aria-controls={`group-${name}`}
            onClick={() => toggleGroup(name)}
          >
            {words}
            <span className="group-chevron" aria-hidden="true" />
          </button>
        </h2>
        {open && <div id={`group-${name}`}>{rows.map(card)}</div>}
      </>
    );
  };

  return (
    <div className="resource-list" ref={listRef} tabIndex={listRef ? -1 : undefined}>
      {night && (
        <>
          {nightStale ? (
            <button type="button" className="night-line" onClick={onNightUpdate}>
              <span className="night-sentence">{OPENED_LEAD}</span>{' '}
              <strong className="night-action">{OPENED_ACTION}</strong>
            </button>
          ) : night.count > 0 ? (
            <button
              type="button"
              className="night-line"
              aria-expanded={nightOpen}
              aria-controls="night-cards"
              onClick={() => setNightOpen((open) => !open)}
            >
              <span className="night-sentence">{night.sentence}</span>{' '}
              <strong className="night-action">
                {SEE_WHO} ({night.count})
                <span className="night-chevron" aria-hidden="true" />
              </strong>
            </button>
          ) : (
            <p className="night-line night-line-plain">{night.sentence}</p>
          )}
          {nightOpen && night.count > 0 && (
            <div id="night-cards">
              {night.bed.length > 0 && <h2 className="list-group-head night-head">{BED_HEAD}</h2>}
              {night.bed.map(card)}
              {night.answering.length > 0 && <h2 className="list-group-head night-head">{ANSWERING_HEAD}</h2>}
              {night.answering.map(card)}
            </div>
          )}
        </>
      )}
      {closestClosed && (
        <div className="closest-closed">
          <p className="closest-closed-text">The 3 closest are closed.</p>
          <button type="button" className="list-lead-button" onClick={onShowOpen}>Show open now</button>
        </div>
      )}
      {nothingOpen && <p className="list-lead-text open-none">{NOTHING_OPEN}</p>}
      {start > 0 && (
        <button className="list-lead-button show-earlier" type="button" onClick={showEarlier}>{EARLIER}</button>
      )}
      {placed.slice(start, Math.min(end, groupsAt)).map(card)}
      {group('phone', 'Call or text — no walk-in location', phoneOnly)}
      {group('later', 'Check first: may be open, or by appointment', [...laterPlaced, ...laterPhone])}
      {folded && end > groupsAt && placed.length > groupsAt && (
        <>
          {(phoneOnly.length > 0 || later.length > 0) && <h2 className="list-group-head more-places">More places</h2>}
          {placed.slice(groupsAt, end).map(card)}
        </>
      )}
      {left > 0 && (
        <button className="list-lead-button show-more" type="button" ref={buttonRef} onClick={showMore}>
          {moreLabel(left)}
        </button>
      )}

      {closedCount > 0 && (
        <button className="list-lead-button show-closed" type="button" onClick={onShowClosed}>
          {closedLabel(closedCount)}
        </button>
      )}
    </div>
  );
};

export default ResourceList;
