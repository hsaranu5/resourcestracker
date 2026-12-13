import React, { useEffect, useRef, useState } from 'react';
import Icon from '../icons';
import { RADII } from '../empty';

/**
 * Where distances are measured from — asked once, then always stated.
 *
 * The app used to fall back to downtown Kansas City whenever geolocation was
 * denied, and label the result "0.3 mi" with nothing saying 0.3 miles from
 * where. On a library terminal in Independence that is a false statement about
 * a place twelve miles away. So: ask, let people skip in one click, accept a
 * ZIP instead, and never show a distance without naming its origin.
 */
// The question, shown above the controls while one is open and kept as the
// group's name where the screen is too short to spare the line (App.css).
const ASK = 'Show the closest places first?';
const ROUGH_CHANGE = 'Change: your device gave only a rough location, a ZIP is closer';

const LocationBar = ({
  origin, onUseDevice, onUseZip, onSkip, onReset, busy, error,
  // How far to look, and how to change it: set only while distances exist,
  // and then it stands first in the settled row (B4c).
  radius = null, onRadius,
  // Counts up each time App wants the ZIP form open (a failed GPS fix).
  askZip = 0,
  // A ZIP that is still being decided (App.js zipCheck): it waits for the
  // list, or for the table of ZIP centres, and the form says so.
  checking = null, checkProblem = null, onRetryCheck, onCancelZip, retrying = false
}) => {
  const [zip, setZip] = useState('');
  const [typing, setTyping] = useState(false);
  const zipRef = useRef(null);
  const changeRef = useRef(null);
  // A ZIP kept from before a reload (D1b) was not just chosen: no focus move.
  const wasSettled = useRef(origin.kind !== 'unknown');

  // A failed GPS fix opens the ZIP form (the next best answer). Done while
  // rendering rather than in an effect, so the sentence never shows for a
  // frame under the wrong controls.
  const [seenAsk, setSeenAsk] = useState(askZip);
  if (askZip !== seenAsk) { setSeenAsk(askZip); setTyping(true); }

  // A rejected ZIP, or a failed fix, leaves the cursor in the ZIP box: the
  // pressed button is not where the next thing happens.
  useEffect(() => {
    if (typing && error && zipRef.current) zipRef.current.focus();
  }, [typing, error]);

  // The pressed button unmounts when a choice settles, and focus would fall
  // to the page. It goes to "Change" instead, unless the visitor has already
  // moved on to something else (a late GPS fix must not take the search box).
  const settled = origin.kind !== 'unknown';
  useEffect(() => {
    if (settled && !wasSettled.current) {
      const now = document.activeElement;
      if ((!now || now === document.body) && changeRef.current) changeRef.current.focus();
    }
    wasSettled.current = settled;
  }, [settled]);

  // Already settled: state the origin, offer a way to change it.
  if (settled) {
    const rough = origin.kind === 'device' && origin.rough;
    return (
      <div className="location-bar location-bar-settled">
        {radius != null && (
          <select
            className="radius-select"
            aria-label="How far to look"
            value={radius}
            onChange={(e) => onRadius(Number(e.target.value))}
          >
            {RADII.map((mi) => <option key={mi} value={mi}>Within {mi} mi</option>)}
          </select>
        )}
        <Icon name="pin" size={13} />
        {origin.kind === 'device' && <span>{rough ? 'Roughly here' : 'Near you'}</span>}
        {origin.kind === 'zip' && <span>Near {origin.zip}</span>}
        {origin.kind === 'skipped' && <span>No distances</span>}
        <button
          ref={changeRef}
          className="location-link"
          onClick={onReset}
          aria-label={rough ? ROUGH_CHANGE : undefined}
        >
          Change
        </button>
      </div>
    );
  }

  if (typing) {
    return (
      <form
        className="location-bar location-asking"
        role="group"
        aria-label={ASK}
        onSubmit={(e) => { e.preventDefault(); onUseZip(zip.trim()); }}
      >
        <span className="location-ask" aria-hidden="true">{ASK}</span>
        <div className="location-row">
          <label htmlFor="zip-input">ZIP</label>
          <input
            id="zip-input"
            ref={zipRef}
            className="location-zip"
            inputMode="numeric"
            pattern="\d{5}"
            maxLength={5}
            placeholder="64108"
            autoComplete="off"
            value={zip}
            onChange={(e) => setZip(e.target.value.replace(/\D/g, ''))}
            autoFocus
          />
          <button className="location-primary" type="submit" disabled={zip.length !== 5}>
            Use this ZIP
          </button>
          <button
            className="location-textlink"
            type="button"
            onClick={() => { setTyping(false); if (onCancelZip) onCancelZip(); }}
          >
            Back
          </button>
        </div>
        {checking && !checkProblem && (
          <span className="location-checking" role="status">Checking {checking}…</span>
        )}
        {checking && checkProblem === 'stale' && (
          // The file this needs is gone from the site: asking again can't
          // work. The visitor decides when to reload; the page never does.
          <span className="location-error" role="alert">
            This page is out of date.{' '}
            <button className="location-link" type="button" onClick={() => window.location.reload()}>
              Reload
            </button>
          </span>
        )}
        {checking && checkProblem && checkProblem !== 'stale' && (
          <span className="location-error" role="alert">
            {checkProblem === 'list' ? "Couldn't load the list of places."
              : checkProblem === 'long' ? `Checking ${checking}… This is taking long.`
                : `Couldn't check ${checking}.`}{' '}
            <button className="location-link" type="button" onClick={onRetryCheck} disabled={retrying}>
              {retrying ? 'Trying…' : 'Retry'}
            </button>
          </span>
        )}
        {error && <span className="location-error" role="alert">{error}</span>}
      </form>
    );
  }

  return (
    <div className="location-bar location-asking" role="group" aria-label={ASK}>
      <span className="location-ask" aria-hidden="true">{ASK}</span>
      <div className="location-row">
        <button className="location-primary" onClick={onUseDevice} disabled={busy}>
          {busy ? 'Locating…' : 'Use my location'}
        </button>
        <button className="location-textlink" onClick={() => setTyping(true)}>
          Enter a ZIP
        </button>
        <button className="location-textlink" onClick={onSkip}>Skip</button>
      </div>
    </div>
  );
};

export default LocationBar;

