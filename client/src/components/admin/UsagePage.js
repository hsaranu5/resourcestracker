import React, { Suspense, lazy, useEffect, useState } from 'react';
import Icon from '../../icons';
import { api, errorText, isExpired, usageExportUrl } from './adminApi';

// Loaded on demand so the ZIP centroid table stays out of the public bundle.
const UsageMap = lazy(() => import('./UsageMap'));

const PRESETS = [
  { key: '7', label: '7 days', days: 7 },
  { key: '30', label: '30 days', days: 30 },
  { key: '90', label: '90 days', days: 90 },
  { key: 'custom', label: 'Custom' }
];

// Local calendar date as YYYY-MM-DD. The server reads these as Central Time days.
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
const shortDay = (s) => new Date(`${s}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const hourLabel = (h) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;
const KIND_LABELS = {
  visit: 'Visits', tab: 'Tab changes', category: 'Category filters', search: 'Searches', open: 'Resources selected',
  detail: 'Details opened', pin: 'Map pins tapped', call: 'Calls', directions: 'Directions', website: 'Website visits', crisis: 'Crisis line calls',
  event_call: 'Event calls', event_directions: 'Event directions', print: 'Printouts', copy: 'Lists copied', carry: 'Lists moved to a phone by QR code', location: 'Location answers',
  report: 'Reports of something wrong'
};

const Tile = ({ label, value, note }) => (
  <div className="adm-card adm-tile">
    <span>{label}</span>
    <strong>{value.toLocaleString()}</strong>
    {note && <small>{note}</small>}
  </div>
);

/** Daily visits as bars, sessions as a line. Inline SVG: no chart library. */
const DailyChart = ({ daily }) => {
  const W = 720;
  const H = 220;
  const pad = { l: 36, r: 8, t: 10, b: 24 };
  const max = Math.max(1, ...daily.map((d) => Math.max(d.visits, d.sessions)));
  const top = Math.max(4, Math.ceil(max / 4) * 4);
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const slot = innerW / daily.length;
  const x = (i) => pad.l + slot * i + slot / 2;
  const y = (v) => pad.t + innerH - (v / top) * innerH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(top * f));
  const labelAt = [0, Math.floor((daily.length - 1) / 2), daily.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  const line = daily.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d.sessions).toFixed(1)}`).join(' ');

  return (
    <div className="adm-card adm-chart">
      <div className="adm-chart-head">
        <h3>Daily visits</h3>
        <span className="adm-legend">
          <span><i className="adm-swatch adm-swatch-bar" /> Visits</span>
          <span><i className="adm-swatch adm-swatch-line" /> Sessions</span>
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Visits and sessions per day">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="adm-grid" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end">{t}</text>
          </g>
        ))}
        {daily.map((d, i) => (
          <rect
            key={d.day}
            x={x(i) - Math.max(1, slot * 0.7) / 2}
            y={y(d.visits)}
            width={Math.max(1, slot * 0.7)}
            height={innerH - (y(d.visits) - pad.t)}
            rx="2"
            className="adm-bar"
          >
            <title>{`${shortDay(d.day)}: ${d.visits} visits, ${d.sessions} sessions`}</title>
          </rect>
        ))}
        {daily.length > 1 && <path d={line} className="adm-line" />}
        {labelAt.map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === daily.length - 1 ? 'end' : 'middle'}>
            {shortDay(daily[i].day)}
          </text>
        ))}
      </svg>
    </div>
  );
};

/**
 * A ranked list. `rows` are { key, name, sub, values: [..] }; the first value
 * sets the bar behind each name.
 */
const Ranked = ({ title, note, heads, rows, empty = 'Nothing yet' }) => {
  const top = Math.max(1, ...rows.map((r) => r.values[0]));
  return (
    <section className="adm-card adm-rank">
      <h3>{title}</h3>
      {note && <p className="adm-hint">{note}</p>}
      {rows.length === 0 ? (
        <p className="adm-muted adm-rank-empty">{empty}</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table adm-team">
            <thead>
              <tr>
                <th>{heads[0]}</th>
                {heads.slice(1).map((h) => <th key={h} className="adm-num">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>
                    <div className="adm-rank-name">{r.name}</div>
                    {r.sub && <div className="adm-sub">{r.sub}</div>}
                    <span className="adm-rank-bar" style={{ width: `${Math.round((r.values[0] / top) * 100)}%` }} />
                  </td>
                  {r.values.map((v, i) => <td key={i} className="adm-num">{v.toLocaleString()}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

/**
 * The phone map test (the smoothness study, section 6): of the phone sessions
 * that opened a place (N), how many went from a map pin to that place's
 * details, a call or directions (M). Read over four weeks, with N at least 100.
 */
const PinFunnel = ({ n, m }) => (
  <section className="adm-card adm-rank">
    <h3>Phone map test</h3>
    <p className="adm-hint">
      Phone sessions that opened a place (N), and those that went from a map pin to that place's details,
      a call or directions (M). Read it over four weeks, and only once N reaches 100.
    </p>
    <div className="adm-table-wrap">
      <table className="adm-table adm-team">
        <thead>
          <tr><th>Phone sessions</th><th className="adm-num">Count</th></tr>
        </thead>
        <tbody>
          <tr><td>Opened a place (N)</td><td className="adm-num">{n.toLocaleString()}</td></tr>
          <tr><td>Pin, then details, call or directions (M)</td><td className="adm-num">{m.toLocaleString()}</td></tr>
          <tr><td>Share (M / N)</td><td className="adm-num">{n > 0 ? `${Math.round((m / n) * 100)}%` : 'No phone sessions yet'}</td></tr>
        </tbody>
      </table>
    </div>
  </section>
);

const plain = (rows) => rows.map((r) => ({ key: r.label, name: r.label, values: [r.n] }));
const REASONS = { closed: 'It was closed', phone: 'The phone number is wrong', moved: 'It moved or is gone' };
const resourceName = (r) => r.name || `Resource #${r.id} (removed)`;

/**
 * How the public site is being used, for the two admins. The numbers come from
 * the beacon in src/usage.js; nothing here identifies a visitor.
 */
const UsagePage = ({ onExpired }) => {
  const [preset, setPreset] = useState('30');
  const [custom, setCustom] = useState({ from: daysAgo(29), to: daysAgo(0) });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const days = (PRESETS.find((p) => p.key === preset) || {}).days;
  const from = days ? daysAgo(days - 1) : custom.from;
  const to = days ? daysAgo(0) : custom.to;
  const valid = Boolean(from && to && from <= to);

  useEffect(() => {
    if (!valid) return undefined;
    let live = true;
    setError('');
    api.usageSummary(from, to)
      .then((d) => { if (live) setData(d); })
      .catch((err) => {
        if (!live) return;
        if (isExpired(err)) onExpired();
        else setError(errorText(err, 'Could not load usage.'));
      });
    return () => { live = false; };
  }, [from, to, valid, onExpired]);

  const t = data && data.totals;
  const empty = data && t.visits === 0 && t.sessions === 0;
  const pct = (n) => (t.sessions ? `${Math.round((n / t.sessions) * 100)}% of sessions` : undefined);
  const hours = data
    ? data.hours.filter((h) => h.visits > 0).sort((a, b) => b.visits - a.visits || a.hour - b.hour).slice(0, 8)
    : [];

  return (
    <>
      <header className="adm-head">
        <div>
          <h2>Usage</h2>
          <p>
            How the public site is being used. Private: no names, IP addresses or exact locations are kept.
            {data && ` ${shortDay(data.range.from)} to ${shortDay(data.range.to)}, Central Time.`}
          </p>
        </div>
        {valid && (
          <div className="adm-head-actions">
            <a className="adm-btn" href={usageExportUrl(from, to)} download>
              <Icon name="download" size={15} /> Download CSV
            </a>
          </div>
        )}
      </header>

      <div className="adm-toolbar">
        <div className="adm-segments" role="group" aria-label="Date range">
          {PRESETS.map((p) => (
            <button key={p.key} className={preset === p.key ? 'active' : ''} onClick={() => setPreset(p.key)}>
              {p.label}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="adm-dates">
            <label>
              <span className="adm-sr">From</span>
              <input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            </label>
            <span className="adm-muted">to</span>
            <label>
              <span className="adm-sr">To</span>
              <input type="date" value={custom.to} min={custom.from} max={ymd(new Date())} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
            </label>
          </div>
        )}
      </div>

      {error && <div className="adm-banner adm-banner-error" role="alert"><Icon name="alert" size={15} /> {error}</div>}
      {!data && !error && valid && <p className="adm-empty">Loading…</p>}
      {!valid && <p className="adm-empty">Pick a start date that is on or before the end date.</p>}

      {valid && empty && (
        <div className="adm-card adm-empty">
          <strong>No visits recorded yet</strong>
          <span>Nothing was reported in this date range. New visits appear here within a few seconds.</span>
        </div>
      )}

      {valid && data && !empty && (
        <>
          <div className="adm-tiles">
            <Tile label="Visits" value={t.visits} />
            <Tile label="Unique sessions" value={t.sessions} />
            <Tile label="Called" value={t.called} note={pct(t.called)} />
            <Tile label="Asked for directions" value={t.directions} note={pct(t.directions)} />
            <Tile label="Opened a website" value={t.website} note={pct(t.website)} />
            <Tile label="Took any of these" value={t.acted} note={pct(t.acted)} />
          </div>

          <DailyChart daily={data.daily} />

          {data.pinFunnel && <PinFunnel n={data.pinFunnel.n} m={data.pinFunnel.m} />}

          <Suspense fallback={<p className="adm-empty">Loading map…</p>}>
            <UsageMap areaMap={data.areaMap} sessions={t.sessions} />
          </Suspense>

          <div className="adm-rank-grid">
            <Ranked
              title="Reported as wrong"
              note="From &quot;Something wrong here?&quot; in a place's details, newest first. Some will be mistaken: check before changing a listing."
              heads={['Place', 'Visits', 'Last']}
              rows={(data.reports || []).map((r) => ({
                key: `${r.id}:${r.reason}`, name: resourceName(r), sub: REASONS[r.reason] || r.reason, values: [r.n, shortDay(r.last)]
              }))}
              empty="Nothing reported"
            />
            <Ranked title="Categories" note="Filter chips tapped" heads={['Category', 'Taps']} rows={plain(data.categories)} />
            <Ranked
              title="Resources opened"
              note="Selected on the list or map, or opened in full"
              heads={['Resource', 'Selected', 'Details']}
              rows={data.opened.map((r) => ({ key: r.id, name: resourceName(r), values: [r.opens, r.details] }))}
            />
            <Ranked
              title="Resources acted on"
              note="Calls, directions and website visits"
              heads={['Resource', 'Calls', 'Directions', 'Website']}
              rows={data.acted.map((r) => ({ key: r.id, name: resourceName(r), values: [r.calls, r.directions, r.websites] }))}
            />
            <Ranked
              title="Searches"
              note="Typed text, lower-cased"
              heads={['Search', 'Times', 'Avg results']}
              rows={data.searches.map((r) => ({ key: r.label, name: r.label, values: [r.n, r.results] }))}
            />
            <Ranked
              title="Searches with no results"
              note="Things people looked for that the directory could not answer"
              heads={['Search', 'Times']}
              rows={plain(data.zeroSearches)}
              empty="Every search found something"
            />
            <Ranked title="Areas (ZIP)" note="Sessions, by ZIP entered or nearest to the device" heads={['ZIP', 'Sessions']} rows={plain(data.areas)} />
            <Ranked title="Cities" note="Sessions, by the visitor's network location" heads={['City', 'Sessions']} rows={plain(data.cities)} />
            <Ranked title="Sources" note="From ?src= on printed links and QR codes" heads={['Source', 'Visits']} rows={plain(data.sources)} />
            <Ranked title="Referrers" note="Other sites that sent visitors" heads={['Site', 'Visits']} rows={plain(data.referrers)} />
            <Ranked title="Devices" heads={['Device', 'Visits']} rows={plain(data.devices)} />
            <Ranked
              title="Busiest hours"
              note="Visits by hour of day, Central Time"
              heads={['Hour', 'Visits']}
              rows={hours.map((h) => ({ key: h.hour, name: hourLabel(h.hour), values: [h.visits] }))}
            />
            <Ranked
              title="Everything people did"
              heads={['Action', 'Count']}
              rows={data.kinds.map((k) => ({ key: k.label, name: KIND_LABELS[k.label] || k.label, values: [k.n] }))}
            />
          </div>
        </>
      )}
    </>
  );
};

export default UsagePage;
