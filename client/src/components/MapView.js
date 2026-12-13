import React, { useEffect, useRef, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import Icon, { iconSvgString } from '../icons';
import { categoryOf, googleMapsUrl, organizationLine, addressesInHours, telHref } from '../lib';
import { track } from '../usage';
import { OpenBadge, VerifiedWarning } from './ResourceList';

// Basemap tiles. CARTO's public endpoint now stamps "API KEY REQUIRED" across
// every tile, so a key is required for the styled light/dark pair. Set
// REACT_APP_MAP_TILES_KEY (Stadia) in .env and both themes get their proper
// style; without one we fall back to plain OpenStreetMap, which needs no key
// but has no dark variant — hence the CSS filter in App.css that darkens it.
const TILE_KEY = process.env.REACT_APP_MAP_TILES_KEY;

const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIB =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Attribution is a licence condition, not decoration. Stadia require all three
// credits on their standard styles — theirs, OpenMapTiles, and OpenStreetMap:
// https://docs.stadiamaps.com/attribution/
const STADIA_ATTRIB =
  '&copy; <a href="https://stadiamaps.com/attribution/">Stadia Maps</a> ' +
  '&copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> ' +
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export const TILES = TILE_KEY
  ? {
      dark: `https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png?api_key=${TILE_KEY}`,
      light: `https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key=${TILE_KEY}`,
      attribution: STADIA_ATTRIB
    }
  : { dark: OSM_URL, light: OSM_URL, attribution: OSM_ATTRIB };

/** True when we're on unstyled OSM and the dark theme needs a CSS assist. */
export const tilesNeedDarkFilter = !TILE_KEY;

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

// MapContainer reads `center` once, at mount. The geolocation fix (or a ZIP
// the visitor types) lands afterwards, so without this the list would re-sort
// around the visitor while the map stayed on downtown Kansas City. Recentre
// on a real origin change only — not on every pan the user makes.
const RecentreOnOrigin = ({ userLocation }) => {
  const map = useMap();
  const { latitude, longitude } = userLocation;
  useEffect(() => {
    map.setView([latitude, longitude], map.getZoom(), { animate: true });
  }, [map, latitude, longitude]);
  return null;
};

// Picking a resource in the list flies the map to its pin AND opens the
// popup, so its contents show on the map side too. The marker may be a cluster,
// so we look it up by whichever cluster contains the selected resource.
const FlyToSelection = ({ selectedResource, markerRefs, clusterFor, compact }) => {
  const map = useMap();
  useEffect(() => {
    if (selectedResource?.latitude != null && selectedResource?.longitude != null) {
      const target = [selectedResource.latitude, selectedResource.longitude];
      if (compact) {
        // Pan, don't zoom. Zooming to 14 on a 340px map leaves one pin and no
        // surroundings — which is the whole reason the minimap is there. And
        // no popup: it would cover the map entirely. The card the visitor just
        // clicked already holds the detail.
        map.panTo(target, { duration: 0.6 });
        return undefined;
      }
      map.flyTo(target, Math.max(map.getZoom(), 14), { duration: 0.6 });
      const clusterId = clusterFor(selectedResource);
      // Open once the flight lands (timeout fallback covers the "already
      // there" case where moveend never fires).
      const timer = setTimeout(() => markerRefs.current[clusterId]?.openPopup(), 650);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [selectedResource, map, markerRefs, clusterFor, compact]);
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

const MapView = ({
  resources, userLocation, radiusMiles, selectedResource, onResourceSelect, onShowDetail, theme,
  showDistance = false, compact = false
}) => {
  const center = [userLocation.latitude, userLocation.longitude];
  const markerRefs = useRef({});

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
    <MapContainer center={center} zoom={12} style={{ height: '100%', width: '100%' }}>
      <TileLayer key={theme} attribution={TILES.attribution} url={TILES[theme] || TILES.light} />

      <RecentreOnOrigin userLocation={userLocation} />

      <FlyToSelection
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
          <Marker
            key={cluster.id}
            ref={(m) => { markerRefs.current[cluster.id] = m; }}
            position={[cluster.lat, cluster.lng]}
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
          </Marker>
        );
      })}
    </MapContainer>
  );
};

export default MapView;
