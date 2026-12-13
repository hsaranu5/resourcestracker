import React, { useEffect, useState } from 'react';
import { loadChunk } from '../loadChunk';
import { carryLink } from '../carry';

// Light squares around the code; phones need four to find it.
const QUIET = 4;

/**
 * The QR code itself. The library that works it out is its own file, asked for
 * only when the button is pressed, with loadChunk's words when it can't come.
 * Black on white in both themes: many phones can't read it the other way round.
 */
const CarryCode = ({ ids }) => {
  const [encode, setEncode] = useState(null);
  const [problem, setProblem] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setProblem('');
    loadChunk(() => import(/* webpackChunkName: "qr" */ 'uqr'), { retry: attempt > 0 }).then(
      (module) => { if (live) setEncode(() => module.encode); },
      (error) => { if (live) setProblem(error.stale ? 'stale' : 'failed'); }
    );
    return () => { live = false; };
  }, [attempt]);

  if (problem) {
    return (
      <div className="carry" role="status">
        <p>{problem === 'stale' ? 'This page is out of date.' : "Couldn't make the code."}</p>
        {problem === 'stale'
          ? <button className="location-secondary" onClick={() => window.location.reload()}>Reload</button>
          : <button className="location-secondary" onClick={() => setAttempt((n) => n + 1)}>Retry</button>}
      </div>
    );
  }
  if (!encode) return <div className="carry carry-coming" role="status">Making the code…</div>;

  const { data, size } = encode(carryLink(ids), { ecc: 'M', border: QUIET });
  const dark = data.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
  return (
    <div className="carry">
      <svg className="carry-code" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="QR code that opens this list on your phone">
        <rect width={size} height={size} fill="#fff" />
        <path d={dark} fill="#000" />
      </svg>
      <div className="carry-words" role="status">
        <p><strong>Point your phone's camera at the code</strong></p>
        <p>Tap the link that comes up. Your phone opens this list. You don't need an app or an account.</p>
        <p className="takeaway-note">The list isn't saved on this computer or sent to us.</p>
      </div>
    </div>
  );
};

export default CarryCode;
