import React, { useEffect, useLayoutEffect, useRef, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import Icon, { iconSvgString } from '../icons';
import { categoryOf, googleMapsUrl, organizationLine, addressesInHours, telHref, TILES } from '../lib';
import { track } from '../usage';
import { OpenBadge, VerifiedWarning } from './ResourceList';

// How close a map with no kept view opens.
const START_ZOOM = 12;

// Category markers in the iOS style: colored circle, white ring, SVG glyph.
// A cluster (more than one resource at the same spot) gets a count badge.
const iconCache = {};
const getIcon = (type, count = 1) => {
  const cat = categoryOf(type);
  const key = count > 1 ? `${cat.key}:${count}` : cat.key;
  if (!iconCache[key]) {
    const badge = count > 1
      ? `<span class="marker-count">${count}</span>`
      : '';
    iconCache[key] = L.divIcon({
      className: 'custom-marker',
      html: `<div class="marker-dot" style="background:${cat.color}">${iconSvgString(cat.key)}${badge}</div>`,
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
const buildClusters = (resources) => {
  const buckets = new Map();
  for (const r of resources) {
    if (r.latitude == null || r.longitude == null) continue;
    const key = clusterKey(r);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(r);
  }
  return [...buckets.values()].map((members) => ({
    id: members.map((m) => m.id).join('|'),
    lat: members[0].latitude,
    lng: members[0].longitude,
    members
  }));
};

// What a pin is called: the name a screen reader says for it and the tooltip
// a mouse shows (Leaflet puts a marker's `title` on its icon). Without it a
// pin is a bare drawing with the role of a button.
export const pinTitle = (members) => {
  if (members.length === 1) return members[0].name || 'A place';
  const street = (members[0].address || '').split(',')[0].trim();
  return street ? `${members.length} places at ${street}` : `${members.length} places at one address`;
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
const MeasureWhenShown = ({ shown }) => {
  const map = useMap();
  useLayoutEffect(() => {
    if (shown) map.invalidateSize({ animate: false });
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
const MoveMap = ({ keep, start, originKey, userLocation, selectedResource, markerRefs, clusterFor, compact }) => {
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
    map.setView([latitude, longitude], map.getZoom(), { animate: true });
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
    const target = [resource.latitude, resource.longitude];
    if (compact) {
      // Pan, don't zoom. Zooming to 14 on a 340px map leaves one pin and no
      // surroundings — which is the whole reason the minimap is there. And
      // no popup: it would cover the map entirely. The card the visitor just
      // clicked already holds the detail.
      map.panTo(target, { duration: 0.6 });
      return undefined;
    }
    map.flyTo(target, Math.max(map.getZoom(), 14), { duration: 0.6 });
    // Open once the flight lands (timeout fallback covers the "already
    // there" case where moveend never fires). A tapped pin's popup is open
    // already, and the flight has put it half off the map: it fits itself in.
    popupTimer.current = setTimeout(() => {
      const popup = markerRefs.current[now.current.clusterFor(resource)]?.openPopup().getPopup();
      if (!popup) return;
      popup.options.autoPan = true;
      popup.update();
    }, 650);
    return () => clearTimeout(popupTimer.current);
  }, [selectedId, map, keep, markerRefs, compact]);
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
          <button className="popup-action popup-directions popup-two" onClick={() => onShowDetail && onShowDetail(resource)}>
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
              <button className="popup-action popup-details" onClick={() => onShowDetail(resource)}>
                <Icon name="info" size={12} /> Details
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

// One marker. Its position is the same array until the spot itself moves: a
// new one, even of the same numbers, makes Leaflet place the pin again and pan
// the map back to its open popup.
const Pin = ({ lat, lng, markerRef, children, ...marker }) => {
  const position = useMemo(() => [lat, lng], [lat, lng]);
  return <Marker ref={markerRef} position={position} {...marker}>{children}</Marker>;
};

const MapView = ({
  resources, userLocation, origin, keep, radiusMiles, selectedResource, onResourceSelect, onShowDetail, theme,
  showDistance = false, compact = false, shown = true
}) => {
  const center = [userLocation.latitude, userLocation.longitude];
  const markerRefs = useRef({});

  // Where this map opens: the kept view, unless the location has changed since
  // it was kept (a phone that typed a ZIP on the list must not open downtown).
  const originKey = originKeyOf(origin, userLocation);
  const [start] = useState(() => {
    const kept = keep.current.view;
    return kept && kept.origin === originKey ? kept : { center, zoom: START_ZOOM, origin: originKey };
  });

  const clusters = useMemo(() => buildClusters(resources), [resources]);

  // Map a resource back to the cluster that holds it, so a list selection can
  // open the right marker.
  const clusterFor = useMemo(() => {
    const index = {};
    for (const cluster of clusters) {
      for (const member of cluster.members) index[member.id] = cluster.id;
    }
    return (resource) => index[resource?.id];
  }, [clusters]);

  return (
    <MapContainer center={start.center} zoom={start.zoom} style={{ height: '100%', width: '100%' }}>
      <TileLayer key={theme} attribution={TILES.attribution} url={TILES[theme] || TILES.light} />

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
      />

      {/* The radius is drawn around a real origin only: before the visitor
          answers, a circle around downtown would claim one. */}
      {showDistance && (
        <Circle
          center={center}
          radius={radiusMiles * 1609.34}
          pathOptions={{ color: '#4A80E8', fillColor: '#4A80E8', fillOpacity: 0.05, weight: 1 }}
        />
      )}

      {clusters.map((cluster) => {
        const lead = cluster.members[0];
        return (
          <Pin
            key={cluster.id}
            markerRef={(m) => { markerRefs.current[cluster.id] = m; }}
            lat={cluster.lat}
            lng={cluster.lng}
            icon={getIcon(lead.type, cluster.members.length)}
            // Leaflet reads both when the marker is made. A marker's key is
            // its members, so a pin whose places change is made anew.
            title={pinTitle(cluster.members)}
            // Tab skips the minimap's pins: the list beside it holds the
            // same places, and 195 pins stood before the first card.
            keyboard={!compact}
            eventHandlers={{
              click: () => {
                // Its own kind beside the `open` that selecting records, so
                // the usage log can tell a pin open from a list open.
                if (lead.id != null) track('pin', { label: String(lead.id) });
                onResourceSelect(lead);
              },
              ...(compact ? { add: outOfTabOrder } : null)
            }}
          >
            {/* No popups on the minimap — a marker tap selects the resource,
                which scrolls its card into view in the list beside it. A
                popup is panned into view clear of the zoom buttons at the
                top left. */}
            {!compact && (
              <Popup autoPanPaddingTopLeft={[52, 12]} minWidth={256}>
                {cluster.members.length > 1 && (
                  <div className="popup-cluster-head">
                    {cluster.members.length} services at this location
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
        );
      })}
    </MapContainer>
  );
};

export default MapView;
