import React, { useState, useEffect } from 'react';
import { loadChunk } from '../loadChunk';
import { useOnline } from '../online';

/**
 * The map, loaded on demand (B6). Leaflet is a third of the script every
 * visitor downloads, and a phone shows the map only when Map is tapped, so
 * MapView.js is its own file ("map"). This file holds no map code: it asks for
 * that one, says so while it comes, and says so when it can't.
 *
 * A plain effect and loadChunk, like the admin page (A4c's rule), so a Retry
 * is a fresh import().
 *
 * The placeholder fills the box the map will fill (it is absolutely placed in
 * the same parent) and is the colour of the map's own background, so nothing
 * moves and nothing flashes when the map lands.
 */

// The map once it has arrived, so a second visit to the Map side draws at
// once; and the first try's answer, shared by every map asking at the same
// moment (the small map and the expanded one are never up together, but a
// phone turned wide would ask twice).
let arrived = null;
let asking = null;

const loadMap = (retry) => {
  if (arrived) return Promise.resolve(arrived);
  if (asking && !retry) return asking;
  const own = loadChunk(() => import(/* webpackChunkName: "map" */ './MapView'), { retry })
    .then((module) => { arrived = module.default || module; return arrived; });
  asking = own;
  own.catch(() => { if (asking === own) asking = null; });
  return own;
};

const LazyMap = ({ words = false, ...mapProps }) => {
  // { Map } once loaded; { problem: 'failed' | 'stale' } when it could not be.
  const [state, setState] = useState(() => (arrived ? { Map: arrived } : {}));
  const [attempt, setAttempt] = useState(0);
  const online = useOnline();

  useEffect(() => {
    if (arrived) { setState({ Map: arrived }); return undefined; }
    let live = true;
    setState({});
    loadMap(attempt > 0).then(
      (Map) => { if (live) setState({ Map }); },
      (error) => { if (live) setState({ problem: error && error.stale ? 'stale' : 'failed' }); }
    );
    return () => { live = false; };
  }, [attempt]);

  if (state.Map) return <state.Map {...mapProps} />;

  // Offline, the map's own line ("Map needs a connection. The list still
  // works.", B3b) is the one thing said, so none of these show.
  return (
    <div className="map-holder" aria-busy={!state.problem}>
      {!state.problem && online && (
        <p className={words ? 'map-holder-words' : 'visually-hidden'} role="status">Loading map…</p>
      )}
      {state.problem && online && (
        <div className="map-holder-words" role="status">
          {state.problem === 'stale' ? (
            <>
              <p>This page is out of date.</p>
              <button className="map-holder-button" type="button" onClick={() => window.location.reload()}>Reload</button>
            </>
          ) : (
            <>
              <p>The map couldn't load. The list still works.</p>
              <button className="map-holder-button" type="button" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default LazyMap;
