/**
 * Stand-ins for the map libraries in unit tests.
 *
 * Leaflet needs a laid-out container and react-leaflet 5 ships as ES modules,
 * so tests that render the app swap both for these:
 *
 *   jest.mock('leaflet', () => require('./testMocks').leaflet);
 *   jest.mock('react-leaflet', () => require('./testMocks').reactLeaflet);
 *
 * Markers render their children (the popup) in place, so a test can still read
 * what a pin would show.
 */
const React = require('react');

// `rest()` is the map coming to rest at a place, as a drag or a flight ends.
// `closer()` is that at the closest zoom, where each address has its own pin
// (C4e). Every map built starts where it says it opens.
const onMove = new Set();
const onTap = new Set();
const onZoom = new Set();
const map = {
  // A tap on the map itself, past every pin.
  tap() { onTap.forEach((fn) => fn({})); },
  panInside() { return map; },
  at(lat, lng, zoom) {
    map.getCenter = () => ({ lat, lng });
    map.getZoom = () => zoom;
  },
  rest(lat, lng, zoom) {
    map.at(lat, lng, zoom);
    onMove.forEach((fn) => fn());
    onZoom.forEach((fn) => fn());
  },
  closer() {
    const { lat, lng } = map.getCenter();
    map.rest(lat, lng, 18);
  },
  // Two levels closer is where any group fits.
  getBoundsZoom() { return map.getZoom() + 2; },
  fitBounds([[lat, lng]]) { map.rest(lat, lng, map.getZoom() + 2); return map; },
  setView() { return map; },
  panTo() { return map; },
  flyTo() { return map; },
  getZoom() { return 12; },
  getCenter() { return { lat: 39.0997, lng: -94.5786 }; },
  // A tenth of a degree each way is on the screen.
  getBounds() {
    const { lat, lng } = map.getCenter();
    return { contains: ([y, x]) => Math.abs(y - lat) < 0.1 && Math.abs(x - lng) < 0.1 };
  },
  getContainer() { return document.querySelector('[data-testid="map"]'); },
  invalidateSize() { return map; },
  on(type, fn) {
    if (/^moveend/.test(type)) onMove.add(fn);
    if (type === 'click') onTap.add(fn);
    if (type === 'zoomend') onZoom.add(fn);
    return map;
  },
  off(type, fn) { onMove.delete(fn); onTap.delete(fn); onZoom.delete(fn); return map; }
};
exports.map = map;

const pass = (testId) => ({ children }) => React.createElement('div', { 'data-testid': testId }, children);

exports.leaflet = {
  __esModule: true,
  default: {
    divIcon: (options) => ({ options }),
    latLngBounds: (points) => points,
    point: (x, y) => ({ x, y, add: (p) => exports.leaflet.default.point(x + p.x, y + p.y) })
  }
};

exports.reactLeaflet = {
  __esModule: true,
  MapContainer: ({ children, center, zoom, ref }) => {
    React.useState(() => map.at(center[0], center[1], zoom));
    React.useImperativeHandle(ref, () => map);
    return React.createElement(
      'div', { 'data-testid': 'map', 'data-view': `${center.join(' ')} z${zoom}`, tabIndex: 0 }, children
    );
  },
  TileLayer: () => null,
  Circle: () => React.createElement('div', { 'data-testid': 'radius-circle' }),
  CircleMarker: () => null,
  // `title` and `keyboard` are what Leaflet would put on the pin's icon.
  // The dot where the visitor is (C2b) is a marker too, and not a pin.
  // A click on the pin, not on what it holds, is Leaflet's tap.
  Marker: ({ children, title, keyboard, icon, eventHandlers, ref }) => {
    const element = React.useRef(null);
    React.useImperativeHandle(ref, () => ({
      getElement: () => element.current,
      openPopup() { return this; },
      getPopup: () => null
    }));
    return React.createElement('div', {
      ref: element,
      'data-testid': icon.options.className === 'origin-dot' ? 'origin-dot' : 'marker',
      title,
      'data-keyboard': String(keyboard !== false),
      'data-icon': icon.options.html,
      tabIndex: keyboard !== false ? 0 : undefined,
      onClick: (e) => { if (e.target === e.currentTarget) eventHandlers?.click?.({}); },
      onKeyDown: (e) => { if (e.target === e.currentTarget) eventHandlers?.keypress?.({ originalEvent: e }); }
    }, children);
  },
  Popup: pass('popup'),
  useMap: () => map,
  useMapEvents: () => map
};
