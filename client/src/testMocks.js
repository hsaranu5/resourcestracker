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

const map = {
  setView() { return map; },
  panTo() { return map; },
  flyTo() { return map; },
  getZoom() { return 12; },
  getCenter() { return { lat: 39.0997, lng: -94.5786 }; },
  invalidateSize() { return map; },
  on() { return map; },
  off() { return map; }
};

const pass = (testId) => ({ children }) => React.createElement('div', { 'data-testid': testId }, children);

exports.leaflet = {
  __esModule: true,
  default: { divIcon: (options) => ({ options }) },
  divIcon: (options) => ({ options })
};

exports.reactLeaflet = {
  __esModule: true,
  MapContainer: pass('map'),
  TileLayer: () => null,
  Circle: () => React.createElement('div', { 'data-testid': 'radius-circle' }),
  CircleMarker: () => null,
  // `title` and `keyboard` are what Leaflet would put on the pin's icon.
  Marker: ({ children, title, keyboard }) => React.createElement(
    'div', { 'data-testid': 'marker', title, 'data-keyboard': String(keyboard !== false) }, children
  ),
  Popup: pass('popup'),
  useMap: () => map,
  useMapEvents: () => map
};
