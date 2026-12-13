import React, { memo, useCallback, useEffect, useLayoutEffect, useRef, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import Icon, { iconSvgString } from '../icons';
import { categoryOf, googleMapsUrl, organizationLine, addressesInHours, groupPins, mercator, pinTitle, telHref, TILES } from '../lib';
import { useSteady } from '../steady';
import { calm } from '../motion';
import { track } from '../usage';
import { OpenBadge, VerifiedWarning } from './ResourceList';

// How close a map with no kept view opens.
const START_ZOOM = 12;
// And how close any map goes: past it there is nothing left to zoom into.
const CLOSEST_ZOOM = 18;

// Every move the page makes goes through here, with its options last: for a
// visitor who wants less motion the map is there at once (E1).
const moveMap = (map, method, ...args) => {
  const options = args.pop();
  return map[method](...args, calm() ? { ...options, animate: false } : options);
};

// Leaflet's own moves then don't glide either: an open popup's and the arrow
// keys' (`panBy`) and a focused pin's (`panInside`). None has an option for it.
const StandStill = () => {
  const map = useMap();
  useLayoutEffect(() => {
    if (!calm()) return undefined;
    const own = ['panBy', 'panInside'];
    own.forEach((way) => {
      map[way] = (to, options) => L.Map.prototype[way].call(map, to, { ...options, animate: false });
    });
    return () => own.forEach((way) => { delete map[way]; });
  }, [map]);
  return null;
};

// Category markers in the iOS style: colored circle, white ring, SVG glyph. A
// pin for several of one category keeps its colour and gets a count badge; a pin
// for several kinds has its number in place of the picture (C4e).
const iconCache = {};
const getIcon = (members) => {
  const count = members.length;
  const cat = categoryOf(members[0].type);
  const mixed = members.some((m) => categoryOf(m.type).key !== cat.key);
  const key = `${mixed ? 'mixed' : cat.key}:${count}`;
  if (!iconCache[key]) {
    const badge = count > 1 ? `<span class="marker-count">${count}</span>` : '';
    iconCache[key] = L.divIcon({
      className: 'custom-marker',
      html: mixed
        ? `<div class="marker-dot marker-mixed">${count}</div>`
        : `<div class="marker-dot" style="background:${cat.color}">${iconSvgString(cat.key)}${badge}</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -16]
    });
  }
  return iconCache[key];
};

// Round to ~11 m so genuine same-building entries merge but distinct addresses
// don't. Mirrors the iOS PinCluster precision.
const clusterKey = (r) => `${r.latitude.toFixed(4)},${r.longitude.toFixed(4)}`;

// Collapse co-located resources into one marker each. Roughly a quarter of the
// dataset shares an address (True Light runs four programs from 717 E 31st),
// and rendered individually they stack exactly on top of each other with only
// the top one clickable — so the rest are invisible. Matches the iOS fix.
const buildSpots = (resources) => {
  const buckets = new Map();
  for (const r of resources) {
    if (r.latitude == null || r.longitude == null) continue;
    const key = clusterKey(r);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(r);
  }
  return [...buckets.values()].map((members) => {
    // Named and placed by its lowest id, so a pin is the same one however the
    // list is sorted. Its places keep the list's order.
    const first = members.reduce((a, b) => (b.id < a.id ? b : a));
    return { id: first.id, lat: first.latitude, lng: first.longitude, members };
  });
};

// The pins to draw at a zoom: the spots, with those that would overlap drawn as
// one (C4e). The picked place keeps a pin of its own, so its ring and its popup
// have one to be on. A pin that `zooms` goes closer at a tap; any other is
// tapped for its places.
const buildPins = (spots, zoom, pickedId) => {
  const own = pickedId != null && spots.find((s) => s.members.some((m) => m.id === pickedId));
  const groups = groupPins(own ? spots.filter((s) => s !== own) : spots, mercator(zoom));
  if (own) groups.push([own]);
  return groups.map((group) => {
    const members = group.flatMap((s) => s.members);
    const zooms = group.length > 1 && zoom < CLOSEST_ZOOM;
    return {
      // Its name is in the key: Leaflet reads a marker's only once.
      id: (zooms ? 'zoom ' : '') + members.map((m) => m.id).sort((a, b) => a - b).join('|'),
      lat: group[0].lat,
      lng: group[0].lng,
      members,
      spots: group,
      zooms,
      own: group[0] === own
    };
  });
};

// A minimap pin is out of the Tab order, and still a button. With
// `keyboard={false}` Leaflet leaves the icon a plain drawing: a screen reader
// then has no button to name, and a phone's browser, which moves a tap to the
// nearest thing it knows can be tapped, sends a tap on a pin beside the zoom
// buttons to "Zoom out". tabindex -1 keeps both without the Tab stop.
const outOfTabOrder = (event) => {
  const icon = event.target.getElement && event.target.getElement();
  if (!icon) return;
  icon.tabIndex = -1;
  icon.setAttribute('role', 'button');
};

// The tab it is on can be hidden (C1), where a map measures nothing: the window
// may have been resized meanwhile, or the map may have been built there. It is
// measured again as it comes back, before it is painted, round the same centre.
// On screen it is measured whenever its box changes size, at most once a frame:
// Leaflet itself watches only the window, not the divider beside the map.
const MeasureWhenShown = ({ shown }) => {
  const map = useMap();
  useLayoutEffect(() => {
    if (!shown) return undefined;
    const measure = () => map.invalidateSize({ animate: false });
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const box = new ResizeObserver(() => { if (map.getContainer().offsetParent) measure(); });
    box.observe(map.getContainer());
    return () => box.disconnect();
  }, [map, shown]);
  return null;
};

// A popup pans the map to fit itself in as it opens, and react-leaflet makes it
// try again each time the page is drawn: a wider radius would pull the map back
// to a popup the visitor has dragged away from. So once the map has moved for
// any other reason, an open popup leaves it alone until it is opened again.
const PopupsLeaveTheView = () => {
  const map = useMap();
  useEffect(() => {
    let open = null;
    let itsOwn = false;   // the move that is starting is the popup's
    const listeners = {
      popupopen: ({ popup }) => { open = popup; },
      popupclose: ({ popup }) => {
        popup.options.autoPan = true;
        if (open === popup) open = null;
      },
      autopanstart: () => { itsOwn = true; },
      movestart: () => {
        if (!itsOwn && open) open.options.autoPan = false;
        itsOwn = false;
      },
      moveend: () => { itsOwn = false; }
    };
    map.on(listeners);
    return () => { map.off(listeners); };
  }, [map]);
  return null;
};

// Which location a kept view was made under. Another one drops the view.
const originKeyOf = (origin, { latitude, longitude }) => `${origin.kind} ${latitude} ${longitude}`;

// Everything that moves the map for the visitor, and what is remembered of
// where it stands (C2). `keep` is a ref App owns, so it outlives this map (the
// small one, the expanded one and the phone's are each built anew) and a pan
// draws nothing again:
//
//   view   { center, zoom, origin }, written each time the map comes to rest
//   flown  the id of the place it last went to
const MoveMap = ({ keep, start, originKey, userLocation, selectedResource, markerRefs, clusterFor, compact, phone }) => {
  const map = useMap();
  // Read when something moves, never a reason to move: a filter or a new
  // location builds new pins, and must not fly the map back to an old card.
  const now = useRef(null);
  now.current = { originKey, selectedResource, clusterFor };
  const popupTimer = useRef(null);

  useEffect(() => {
    keep.current.view = start;
    const save = () => {
      const { lat, lng } = map.getCenter();
      keep.current.view = { center: [lat, lng], zoom: map.getZoom(), origin: now.current.originKey };
    };
    map.on('moveend', save);
    return () => { map.off('moveend', save); };
  }, [map, keep, start]);

  // The geolocation fix, or a ZIP the visitor types, lands after the map was
  // built. It recentres on a real change only: not as it is built, where it
  // already stands right, and not on a pan.
  const { latitude, longitude } = userLocation;
  const stoodAt = useRef(`${latitude} ${longitude}`);
  useEffect(() => {
    const at = `${latitude} ${longitude}`;
    if (at === stoodAt.current) {
      // Skip changes the answer, not the place: the view stays good.
      keep.current.view = { ...keep.current.view, origin: originKey };
      return;
    }
    stoodAt.current = at;
    clearTimeout(popupTimer.current);
    // Written before the move, in case the map is put away during it.
    keep.current.view = { center: [latitude, longitude], zoom: map.getZoom(), origin: originKey };
    moveMap(map, 'setView', [latitude, longitude], map.getZoom(), { animate: true });
  }, [map, keep, latitude, longitude, originKey]);

  // Picking a resource in the list flies the map to its pin AND opens the
  // popup, so its contents show on the map side too. The marker may be a
  // cluster, so it is looked up by whichever cluster contains the resource.
  // Only when the place picked changes, and not again by the next map built.
  const selectedId = selectedResource?.id ?? null;
  useEffect(() => {
    if (selectedId === (keep.current.flown ?? null)) return undefined;
    keep.current.flown = selectedId;
    const { selectedResource: resource } = now.current;
    if (resource?.latitude == null || resource?.longitude == null) return undefined;
    if (phone) return undefined;   // ClearOfCard
    const target = [resource.latitude, resource.longitude];
    if (compact) {
      // Pan, don't zoom. Zooming to 14 on a 340px map leaves one pin and no
      // surroundings — which is the whole reason the minimap is there. And
      // no popup: it would cover the map entirely. The card the visitor just
      // clicked already holds the detail.
      moveMap(map, 'panTo', target, { duration: 0.6 });
      return undefined;
    }
    moveMap(map, 'flyTo', target, Math.max(map.getZoom(), 14), { duration: 0.6 });
    // Open once the flight lands (timeout fallback covers the "already
    // there" case where moveend never fires). A tapped pin's popup is open
    // already, and the flight has put it half off the map: it fits itself in.
    popupTimer.current = setTimeout(() => {
      const popup = markerRefs.current[now.current.clusterFor(resource)]?.openPopup().getPopup();
      if (!popup) return;
      popup.options.autoPan = true;
      popup.update();
    }, calm() ? 50 : 650);
    return () => clearTimeout(popupTimer.current);
  }, [selectedId, map, keep, markerRefs, compact, phone]);
  return null;
};

// How far a pin's middle stays from the card and the map's edges.
const PIN_ROOM = 28;

// A phone's map (C4a): the card App draws over it holds the picked place, or
// the rows of a pin that stands for several (C4d), so nothing flies and no popup
// opens. `held` is the place the card is about, or the first of its rows. The map only moves as far as it takes to
// have the pin clear of the card, and again when a turned phone gives both
// another shape. A tap on the empty map closes the card. When the card has gone
// with the focus in it, the focus goes to the pin, or to the one that holds the
// place.
const ClearOfCard = ({ cardRef, held, heldKey, focusNext, onResourceSelect }) => {
  const map = useMap();
  const now = useRef(null);
  now.current = { held };
  // A map built with its card up opens clear of it, without a slide.
  const moved = useRef(false);

  useEffect(() => {
    const onTap = () => { if (now.current.held) onResourceSelect(null); };
    map.on('click', onTap);
    return () => { map.off('click', onTap); };
  }, [map, onResourceSelect]);

  useEffect(() => {
    const { held: resource } = now.current;
    if (resource?.latitude == null || resource?.longitude == null) { moved.current = true; return undefined; }
    const clear = () => {
      if (!cardRef.current) return;
      const card = cardRef.current.getBoundingClientRect();
      const box = map.getContainer().getBoundingClientRect();
      // At the map's right side, or along its bottom.
      const beside = card.left - box.left > box.width / 3;
      moveMap(map, 'panInside', [resource.latitude, resource.longitude], {
        paddingTopLeft: [PIN_ROOM, PIN_ROOM],
        paddingBottomRight: [
          PIN_ROOM + (beside ? box.right - card.left : 0),
          PIN_ROOM + (beside ? 0 : box.bottom - card.top)
        ],
        ...(moved.current ? null : { animate: false })
      });
    };
    clear();
    moved.current = true;
    map.on('resize', clear);
    return () => {
      map.off('resize', clear);
      if (!now.current.held && !focusNext.current) focusNext.current = { id: resource.id };
    };
  }, [heldKey, map, cardRef, focusNext]);
  return null;
};

// One resource inside a popup — shared by single pins and cluster stacks.
export const PopupResource = ({ resource, onShowDetail, showDistance = false }) => {
  const cat = categoryOf(resource.type);
  const maps = googleMapsUrl(resource);
  const twoAddresses = Boolean(addressesInHours(resource));
  const call = resource.phone ? telHref(resource.phone) : null;
  return (
    <div className="popup-body">
      {/* The words may scroll on a short phone; the buttons below never do. */}
      <div className="popup-info">
        <h3>{resource.name}</h3>
        {organizationLine(resource) && <p className="popup-org">{organizationLine(resource)}</p>}
        <span className="popup-type" style={{ background: cat.color }}>
          <Icon name={cat.key} size={11} /> {cat.label}
        </span>
        <VerifiedWarning resource={resource} className="popup-warn" />
        <div className="popup-status"><OpenBadge resource={resource} /></div>
        {resource.address && <p>{resource.address}</p>}
        {resource.phone && <p><Icon name="phone" size={11} /> {resource.phone}</p>}
        {resource.hours && <p><Icon name="clock" size={11} /> {resource.hours}</p>}
        {showDistance && resource.distanceMiles != null && (
          <p className="popup-distance">{resource.distanceMiles.toFixed(1)} mi away</p>
        )}
      </div>
      {/* Call, Directions and Details side by side, each 44 px tall on a
          phone. With two addresses "Directions" would pick one, so that
          button is the way to the details (and says why). */}
      <div className="popup-actions">
        {call && (
          <a
            className="popup-action popup-call"
            href={call}
            onClick={() => track('call', { label: String(resource.id) })}
          >
            <Icon name="phone" size={12} /> Call
          </a>
        )}
        {twoAddresses ? (
          <button className="popup-action popup-directions popup-two" onClick={(e) => onShowDetail && onShowDetail(resource, e.currentTarget)}>
            <Icon name="directions" size={12} /> Two addresses: see details
          </button>
        ) : (
          <>
            {maps && (
              <a
                className="popup-action popup-directions"
                href={maps}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('directions', { label: String(resource.id) })}
              >
                <Icon name="directions" size={12} /> Directions
              </a>
            )}
            {onShowDetail && (
              <button className="popup-action popup-details" onClick={(e) => onShowDetail(resource, e.currentTarget)}>
                <Icon name="info" size={12} /> Details
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

// The location the visitor gave, as words: what the dot is called, and the
// button that goes back to it. Null when none was given, because downtown is
// only where the map starts.
const placeWords = ({ kind, zip, rough }) => {
  if (kind === 'zip') return { dot: `ZIP ${zip}`, back: `Back to ${zip}` };
  if (kind === 'device') return { dot: rough ? 'Roughly here' : 'You are here', back: 'Back to me' };
  return null;
};

const ORIGIN_ICON = L.divIcon({ className: 'origin-dot', html: '', iconSize: [20, 20], iconAnchor: [10, 10] });

// A dot where the visitor is. It takes no taps and no Tab stop, so a pin under
// it is still the pin; it stands above the pins to be seen among them.
const OriginDot = ({ latitude, longitude, name }) => {
  const position = useMemo(() => [latitude, longitude], [latitude, longitude]);
  const marker = useRef(null);
  useEffect(() => {
    const icon = marker.current && marker.current.getElement();
    if (!icon) return;
    icon.setAttribute('role', 'img');
    icon.setAttribute('aria-label', name);
  }, [name]);
  return (
    <Marker
      ref={marker}
      position={position}
      icon={ORIGIN_ICON}
      interactive={false}
      keyboard={false}
      zIndexOffset={10000}
    />
  );
};

// On a phone the kept view can be far from where the person stands, so once
// the dot is off the screen a button goes back to it. It leaves with the press,
// so focus goes to the map.
const BackToOrigin = ({ map, latitude, longitude, words }) => {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const look = () => setAway(!map.getBounds().contains([latitude, longitude]));
    look();
    map.on('moveend resize', look);
    return () => { map.off('moveend resize', look); };
  }, [map, latitude, longitude]);
  if (!away) return null;
  return (
    <button
      type="button"
      className="map-mode-toggle map-back"
      onClick={() => {
        map.getContainer().focus({ preventScroll: true });
        moveMap(map, 'setView', [latitude, longitude], START_ZOOM, {});
      }}
    >
      {words}
    </button>
  );
};

// One marker. What Leaflet is given stays the same from one drawing to the
// next: a new position, even of the same numbers, makes it place the pin again
// and pan the map back to its open popup, and new handlers are taken off and
// put on again for every pin. A pin's key is its members, so what is made here
// lasts as long as they do; the newest copy of them is read at a tap.
const Pin = ({ cluster, markerRefs, compact, picked, onTap, children }) => {
  const { id, lat, lng, members, zooms, own } = cluster;
  const position = useMemo(() => [lat, lng], [lat, lng]);
  const newest = useRef(null);
  newest.current = cluster;
  const keepRef = useCallback((marker) => { markerRefs.current[id] = marker; }, [markerRefs, id]);
  const hasPopup = Boolean(children);
  const eventHandlers = useMemo(() => ({
    click: () => onTap(newest.current),
    // Enter opens a popup, and Leaflet does that itself. A pin without one
    // has only the tap.
    ...(hasPopup ? null : {
      keypress: (e) => { if (e.originalEvent.key === 'Enter') onTap(newest.current); }
    }),
    ...(compact ? { add: outOfTabOrder } : null)
  }), [onTap, hasPopup, compact]);
  useEffect(() => {
    const icon = markerRefs.current[id]?.getElement();
    if (icon) icon.classList.toggle('marker-picked', picked);
  }, [markerRefs, id, picked]);
  return (
    <Marker
      ref={keepRef}
      position={position}
      icon={getIcon(members)}
      // Leaflet reads both when the marker is made. A pin whose places change
      // is made anew.
      title={zooms ? `${members.length} places, zoom in` : pinTitle(members)}
      // Tab skips the minimap's pins: the list beside it holds the same
      // places, and 195 pins stood before the first card.
      keyboard={!compact}
      eventHandlers={eventHandlers}
      zIndexOffset={picked || own ? 5000 : 0}
    >
      {children}
    </Marker>
  );
};

// Goes to where a group's places fill the map, clear of its edges, of the zoom
// buttons at its top left and of what stands along the bottom of a phone's: the
// list button and the attribution. Always closer than now: on a map too low for
// them the middle of the group is what is kept.
const zoomInto = (map, spots, phone) => {
  const bounds = L.latLngBounds(spots.map((s) => [s.lat, s.lng]));
  const paddingTopLeft = L.point(60, 28);
  const paddingBottomRight = L.point(28, phone ? 90 : 28);
  if (map.getBoundsZoom(bounds, false, paddingTopLeft.add(paddingBottomRight)) > map.getZoom()) {
    moveMap(map, 'fitBounds', bounds, { paddingTopLeft, paddingBottomRight });
  } else {
    moveMap(map, 'setView', bounds.getCenter(), map.getZoom() + 1, {});
  }
};

const MapView = ({
  resources, userLocation, origin, keep, radiusMiles, selectedResource, onResourceSelect, onShowDetail, theme,
  spot = null, onSpotSelect = null,
  showDistance = false, compact = false, shown = true, phone = false, cardRef = null
}) => {
  const [map, setMap] = useState(null);
  const [glides] = useState(() => !calm());
  const center = [userLocation.latitude, userLocation.longitude];
  const markerRefs = useRef({});

  // Where this map opens: the kept view, unless the location has changed since
  // it was kept (a phone that typed a ZIP on the list must not open downtown).
  const originKey = originKeyOf(origin, userLocation);
  // A phone's map that "Show on map" built has its place picked already and has
  // not been to it: it opens there (D3).
  const [start] = useState(() => {
    const kept = keep.current.view;
    const view = kept && kept.origin === originKey ? kept : { center, zoom: START_ZOOM, origin: originKey };
    const { id, latitude, longitude } = selectedResource || {};
    if (!phone || latitude == null || longitude == null || keep.current.flown === id) return view;
    return { center: [latitude, longitude], zoom: Math.max(view.zoom, 14), origin: originKey };
  });

  // Read again as a zoom ends, never during one or on a pan.
  const [zoom, setZoom] = useState(start.zoom);
  useEffect(() => {
    if (!map) return undefined;
    const read = () => setZoom(map.getZoom());
    read();
    map.on('zoomend', read);
    return () => { map.off('zoomend', read); };
  }, [map]);

  const spots = useMemo(() => buildSpots(resources), [resources]);
  const pickedId = selectedResource?.id ?? null;
  const pins = useMemo(() => buildPins(spots, zoom, pickedId), [spots, zoom, pickedId]);

  // Map a resource back to the pin that holds it, so a list selection can
  // open the right marker.
  const clusterFor = useMemo(() => {
    const index = {};
    for (const pin of pins) {
      for (const member of pin.members) index[member.id] = pin.id;
    }
    return (resource) => index[resource?.id];
  }, [pins]);

  const place = placeWords(origin);
  const held = phone ? selectedResource || (spot && spot[0]) || null : null;
  const heldKey = held && (selectedResource ? String(held.id) : `spot ${spot.map((r) => r.id).join('|')}`);
  const pickedPin = clusterFor(held || selectedResource) ?? null;

  // A pin can go as its group comes apart or closes up, and the focus with it.
  // `focusNext` names the place whose pin has it next: after a group's zoom
  // (`from` is the zoom it left) or once the card has closed. Read when the new
  // pins are on the map, and only while the focus is nowhere.
  const focusNext = useRef(null);
  useEffect(() => {
    const next = focusNext.current;
    if (!next || next.from === zoom) return;
    focusNext.current = null;
    const at = document.activeElement;
    if (at && at !== document.body) return;
    const icon = markerRefs.current[clusterFor(next)]?.getElement();
    if (icon) icon.focus({ preventScroll: true });
  });

  const tapPin = useSteady((pin) => {
    const { members } = pin;
    // A group only goes closer: no place has been chosen, so none is picked or
    // recorded, and a card that was up has gone.
    if (pin.zooms) {
      focusNext.current = { id: members[0].id, from: zoom };
      if (held) onResourceSelect(null);
      zoomInto(map, pin.spots, phone);
      return;
    }
    // On a phone a pin for several picks none of them yet: App lists them, and
    // the row tapped is what is picked and recorded (C4d). Nor does one that
    // holds several addresses pick one of them on a computer: its popup has all.
    if (phone && members.length > 1) { onSpotSelect(members); return; }
    if (!compact && pin.spots.length > 1) return;
    const lead = members[0];
    // Its own kind beside the `open` that selecting records, so the usage
    // log can tell a pin open from a list open.
    if (lead.id != null) track('pin', { label: String(lead.id) });
    onResourceSelect(lead);
  });

  return (
    <>
    <MapContainer
      ref={setMap}
      center={start.center}
      zoom={start.zoom}
      maxZoom={CLOSEST_ZOOM}
      style={{ height: '100%', width: '100%' }}
      // Read once, as the map is built.
      zoomAnimation={glides}
      fadeAnimation={glides}
      markerZoomAnimation={glides}
      inertia={glides}
    >
      <TileLayer key={theme} attribution={TILES.attribution} url={TILES[theme] || TILES.light} />

      <StandStill />

      <MeasureWhenShown shown={shown} />

      <PopupsLeaveTheView />

      <MoveMap
        keep={keep}
        start={start}
        originKey={originKey}
        userLocation={userLocation}
        selectedResource={selectedResource}
        markerRefs={markerRefs}
        clusterFor={clusterFor}
        compact={compact}
        phone={phone}
      />
      {phone && (
        <ClearOfCard
          cardRef={cardRef}
          held={held}
          heldKey={heldKey}
          focusNext={focusNext}
          onResourceSelect={onResourceSelect}
        />
      )}

      {/* The radius is drawn around a real origin only: before the visitor
          answers, a circle around downtown would claim one. */}
      {showDistance && (
        <Circle
          center={center}
          radius={radiusMiles * 1609.34}
          pathOptions={{ color: '#4A80E8', fillColor: '#4A80E8', fillOpacity: 0.05, weight: 1 }}
        />
      )}

      {place && <OriginDot latitude={userLocation.latitude} longitude={userLocation.longitude} name={place.dot} />}

      {pins.map((cluster) => (
        <Pin
          key={cluster.id}
          cluster={cluster}
          markerRefs={markerRefs}
          compact={compact}
          picked={cluster.id === pickedPin}
          onTap={tapPin}
        >
          {/* No popups on the minimap — a marker tap selects the resource,
              which scrolls its card into view in the list beside it. Nor on
              a phone, where App draws the place's card over the map (C4a). A
              popup is panned into view clear of the zoom buttons at the
              top left. */}
          {!compact && !phone && !cluster.zooms && (
            <Popup autoPanPaddingTopLeft={[52, 12]} minWidth={256}>
              {cluster.members.length > 1 && (
                <div className="popup-cluster-head">
                  {cluster.members.length} services {cluster.spots.length > 1 ? 'close together' : 'at this location'}
                </div>
              )}
              <div className={cluster.members.length > 1 ? 'popup-cluster-list' : ''}>
                {cluster.members.map((member) => (
                  <PopupResource key={member.id} resource={member} onShowDetail={onShowDetail} showDistance={showDistance} />
                ))}
              </div>
            </Popup>
          )}
        </Pin>
      ))}
    </MapContainer>
    {/* Not beside the card: on a phone on its side they would overlap. */}
    {phone && map && place && !held && (
      <BackToOrigin map={map} latitude={userLocation.latitude} longitude={userLocation.longitude} words={place.back} />
    )}
    </>
  );
};

// Drawn again only for something the map shows: App is drawn on every letter
// typed and every tick, and each pin is a marker of Leaflet's.
export default memo(MapView);
