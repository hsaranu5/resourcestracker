import React, { useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { TILES } from '../../lib';
// ZIP → [lat, lon]: 275 US Census 2024 ZCTA centroids within 60 mi of downtown
// KC (public domain). Imported only here, and UsagePage loads this file lazily,
// so none of it ships in the public bundle.
import kcZips from './kcZips.json';

const KC_CENTER = [39.0997, -94.5786];
const MIN_R = 4;
const MAX_R = 28;

const METRICS = [
  { key: 'sessions', label: 'Visits', noun: 'sessions' },
  { key: 'actions', label: 'Calls & directions', noun: 'calls & directions' },
  { key: 'zero', label: 'No-result searches', noun: 'no-result searches' }
];

const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const pop = (a) => [
  plural(a.sessions, 'session', 'sessions'),
  plural(a.actions, 'call & directions', 'calls & directions'),
  plural(a.zero, 'no-result search', 'no-result searches')
].join(' · ');

/**
 * Where in the KC region the public site reaches, one circle per ZIP, sized by
 * the chosen metric. ZIPs are approximate (typed, or network-based), so this is
 * a rough picture; the "Areas (ZIP)" table is the text alternative.
 */
const UsageMap = ({ areaMap, sessions }) => {
  const [metric, setMetric] = useState('sessions');
  const m = METRICS.find((x) => x.key === metric);

  const { dots, outside } = useMemo(() => {
    const inside = [];
    let out = 0;
    for (const a of areaMap) {
      const c = kcZips[a.area];
      if (c) inside.push({ ...a, sessions: +a.sessions, actions: +a.actions, zero: +a.zero, c });
      else out += +a.sessions;
    }
    return { dots: inside, outside: out };
  }, [areaMap]);

  const shown = dots.filter((d) => d[metric] > 0);
  const top = Math.max(1, ...shown.map((d) => d[metric]));
  const radius = (v) => Math.min(MAX_R, Math.max(MIN_R, MIN_R + Math.sqrt(v / top) * (MAX_R - MIN_R)));
  // A session seen in two ZIPs counts in both, so this can undercount slightly.
  const noZip = Math.max(0, sessions - areaMap.reduce((n, a) => n + +a.sessions, 0));

  return (
    <section className="adm-card adm-map">
      <div className="adm-chart-head">
        <h3>Where visitors are</h3>
        <div className="adm-segments" role="group" aria-label="Map metric">
          {METRICS.map((x) => (
            <button key={x.key} className={metric === x.key ? 'active' : ''} aria-pressed={metric === x.key} onClick={() => setMetric(x.key)}>
              {x.label}
            </button>
          ))}
        </div>
      </div>

      {dots.length === 0 ? (
        <p className="adm-muted adm-rank-empty">No visitors in the KC region for this date range.</p>
      ) : (
        <div className="adm-map-frame" role="region" aria-label="Map of KC-area ZIP codes by visitor activity. The Areas (ZIP) table below lists the same data as text.">
          <MapContainer center={KC_CENTER} zoom={10} scrollWheelZoom={false} className="adm-map-canvas">
            <TileLayer url={TILES.light} attribution={TILES.attribution} />
            {shown.map((d) => (
              <CircleMarker
                key={d.area}
                center={d.c}
                radius={radius(d[metric])}
                className="adm-dot"
              >
                <Tooltip>{`${d.area} — ${pop(d)}`}</Tooltip>
              </CircleMarker>
            ))}
          </MapContainer>
          {shown.length === 0 && <p className="adm-map-none">No {m.noun} in the KC region for this date range.</p>}
        </div>
      )}

      <p className="adm-hint adm-map-note">
        {noZip.toLocaleString()} {noZip === 1 ? 'session' : 'sessions'} had no ZIP · {outside.toLocaleString()} from ZIPs outside the KC region.
        {' '}Locations are approximate: ZIP-level, and network-based for many visitors.
      </p>
    </section>
  );
};

export default UsageMap;
