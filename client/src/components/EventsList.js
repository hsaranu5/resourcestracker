import React, { memo, useState, useMemo, useImperativeHandle, forwardRef } from 'react';
import axios from 'axios';
import Icon from '../icons';
import {
  CATEGORIES, categoryOf, googleMapsUrl, haversineMiles,
  eventOver, eventDayLabel, eventTimeRange, telHref, WALK_MILES
} from '../lib';
import { track } from '../usage';
import { useClock, currentClock } from '../clock';
import { useServerList, ListNotice } from '../serverList';
import SkeletonList from './Skeleton';

const API_URL = process.env.REACT_APP_API_URL || '/api';

/**
 * Community events from verified orgs, grouped by day — pop-up pantries,
 * clinic buses, resource fairs. Reads /community/events (which the server
 * keeps mirrored in data/events.json and archives a week after they end).
 */
const NONE = [];

const fetchEvents = (signal) => {
  const to = new Date(Date.now() + 21 * 86400000).toISOString();
  return axios.get(`${API_URL}/community/events`, { params: { to }, signal }).then((res) => res.data.events || []);
};

// `shown`: whether it is on screen. It stays mounted while it isn't (C1) and
// asks again each time it is. `memo`, so typing on Find doesn't redraw it.
const EventsList = memo(forwardRef(({ userLocation, showDistance = false, canWalk = false, shown = true }, ref) => {
  const [category, setCategory] = useState('all');

  // The server keeps a start-only event for 48 hours; its Kansas City day
  // decides here (lib.js eventOver), each time the list is worked out, so a
  // saved copy or rows a failed refresh left on screen drop what has ended.
  const list = useServerList('events', fetchEvents, shown);
  const events = list.rows || NONE;
  useImperativeHandle(ref, () => ({ refresh: list.retry }));

  // The shared clock (clock.js), read as Kansas City's date plus how many of
  // the loaded events are over: the list is worked out again only when an
  // event ends or the day turns, so one left on screen past midnight drops
  // yesterday's start-only event and renames "Tomorrow".
  const turn = useClock((now) =>
    `${now.year}-${now.month}-${now.date}|${events.filter((e) => eventOver(e, now.ms)).length}`);

  // The chips filter what is loaded: with nothing upcoming loaded they have
  // nothing to filter, and a chosen category with no match keeps them (the
  // events are still there to come back to).
  const hasUpcoming = useMemo(() => {
    const now = currentClock().ms;
    return events.some((e) => !eventOver(e, now));
    // `turn` is the reason to work it out again, not a value used inside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, turn]);

  const groups = useMemo(() => {
    const now = currentClock().ms;
    const filtered = events.filter((e) => (category === 'all' || e.category === category) && !eventOver(e, now));
    const byDay = new Map();
    for (const event of filtered) {
      const label = eventDayLabel(event.startsAt, now);
      if (!byDay.has(label)) byDay.set(label, []);
      byDay.get(label).push(event);
    }
    return [...byDay.entries()];
    // `turn` is the reason to work it out again, not a value used inside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, category, turn]);

  if (!list.rows) {
    // Nothing to show yet: still asking, or the load failed and no copy is
    // saved. Never "No upcoming events": we don't know that.
    return list.problem === 'failed'
      ? <ListNotice list={list} failed="Couldn't load events." />
      : (
        <>
          <ListNotice list={list} />
          <div className="events-wrap"><SkeletonList kind="event" rows={4} label="Loading events..." /></div>
        </>
      );
  }

  return (
    <div className="events-wrap">
      <ListNotice list={list} />
      {hasUpcoming && (
        <div className="chip-row">
          <button
            className={`chip ${category === 'all' ? 'chip-active' : ''}`}
            onClick={() => setCategory('all')}
          >
            <Icon name="grid" size={13} /> All
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              className={`chip ${category === c.key ? 'chip-active' : ''}`}
              style={category === c.key ? { background: c.color, borderColor: c.color, color: '#fff' } : undefined}
              onClick={() => setCategory(category === c.key ? 'all' : c.key)}
            >
              <Icon name={c.key} size={13} /> {c.label}
            </button>
          ))}
        </div>
      )}

      {groups.length === 0 && (
        <div className="empty-state">
          <p>No upcoming events</p>
          <p style={{ fontSize: '12px' }}>Verified organizations post pop-up events here.</p>
        </div>
      )}

      {groups.map(([label, dayEvents]) => (
        <div key={label} className="event-day">
          <h4 className="event-day-label">{label}</h4>
          {dayEvents.map((event) => {
            const cat = categoryOf(event.category);
            const cancelled = event.status === 'cancelled';
            // Miles only from a real origin (App.js showDistance), and the walk
            // only from the device's own precise position, as for places.
            const distance =
              showDistance && event.latitude != null && event.longitude != null && userLocation
                ? haversineMiles(userLocation.latitude, userLocation.longitude, event.latitude, event.longitude)
                : null;
            const walkable = canWalk && distance != null && distance <= WALK_MILES;
            const maps = googleMapsUrl(event, walkable ? 'walking' : 'transit');
            return (
              <div key={event.id} className={`event-card ${cancelled ? 'event-cancelled' : ''}`}>
                <div className="resource-top">
                  <span className="resource-icon" style={{ background: cat.color }}>
                    <Icon name={cat.key} size={17} />
                  </span>
                  <div className="resource-titles">
                    <h3>{event.title}</h3>
                    <div className="organization">{event.organization}</div>
                  </div>
                  {distance != null && <span className="distance">{distance.toFixed(1)} mi</span>}
                </div>

                {cancelled && (
                  <div className="cancel-banner">
                    <Icon name="alert" size={13} /> Cancelled
                    {event.cancellationNote ? ` — ${event.cancellationNote}` : ''}
                  </div>
                )}

                <div className="address"><Icon name="clock" size={12} /> {eventTimeRange(event.startsAt, event.endsAt)}</div>
                {(event.locationName || event.address) && (
                  <div className="address"><Icon name="pin" size={12} /> {event.locationName || event.address}</div>
                )}
                {event.description && <p className="event-desc">{event.description}</p>}

                <div className="card-actions">
                  {maps && !cancelled && (
                    <a
                      className="action-primary action-green"
                      href={maps}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => track('event_directions', { label: event.title })}
                    >
                      <Icon name="directions" size={14} /> Directions
                    </a>
                  )}
                  {telHref(event.contactPhone) && (
                    <a
                      className="action-primary action-neutral"
                      href={telHref(event.contactPhone)}
                      onClick={() => track('event_call', { label: event.title })}
                    >
                      <Icon name="phone" size={14} /> Call
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}));

export default EventsList;
