import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { openStatus, organizationLine, offersLine, confirmNote, addressLine, TRANSIT_NOTICE } from '../lib';
import { printedLines, callOrText } from '../crisis';
import { refreshClock, usePrintStatus, useKcDate } from '../clock';
import { HOURS_CHANGE } from '../takeawayText';
import CopyList from './CopyList';

// How many Letter pages these places print on, with the half-inch margins
// App.css sets. An entry is never split over two pages, so this lays them out
// the way the printer does: each entry's height from its own lines (sizes and
// gaps as in App.css, in px), the next page when one doesn't fit, and the
// crisis footer last. A long text wraps, which is why a count of places alone
// came in under (C3). Letters are taken a little wide, because the estimate
// exists to stop someone feeding coins into a library printer: it may say a
// page too many, not one too few. Against page.pdf() over 156 sets of 1 to 40
// places it was never under, and one page over in 5 (e2e/checks/c3.py keeps
// the twelve longest).
const PAGE = 960;
const ENTRY_WIDTH = 698;
const HEAD = 78;
const FOOTER = 330;
const linesOf = (text, size) => Math.ceil((String(text).length * size * 0.53) / ENTRY_WIDTH);
const textHeight = (text, size, lineHeight = 1.45) => (text ? linesOf(text, size) * size * lineHeight + 3 : 0);

const entryHeight = (r) => {
  const unconfirmed = confirmNote(r);
  return 44 +                                         // its padding, rule and gap
    textHeight(r.name, 17, 1.3) +
    textHeight(organizationLine(r), 15) +
    textHeight(offersLine(r), 15.5) +                 // bold runs wider
    textHeight(r.phone, 20) +
    textHeight(r.address ? addressLine(r) : 'Phone or text only', 15) +
    textHeight(r.hours && `Hours: ${r.hours}`, 15) +
    textHeight('Open now (as of printing)', 14) +
    textHeight(r.eligibility && `Who it's for: ${r.eligibility}`, 15) +
    textHeight(unconfirmed && unconfirmed.print, 15.5);
};

export const estimatePages = (resources) => {
  let pages = 1;
  let used = HEAD;
  for (const height of [...resources.map(entryHeight), FOOTER]) {
    if (used + height > PAGE) {
      pages += 1;
      used = 0;
    }
    used += height;
  }
  return pages;
};

// Below this, an unticked list is already narrow enough to print as it is.
// Above it, printing everything is almost certainly not what was meant.
export const PRINT_WITHOUT_TICKS_MAX = 12;

/**
 * The list someone leaves with.
 *
 * On a library or shelter terminal there is no account and no way to take the
 * screen along, so this is the exit: a plain page you can print, or photograph
 * off the monitor with a phone. Both readings drive the same choices — one
 * column, real type sizes, phone numbers big enough to read at arm's length,
 * no map, no icons carrying meaning, and nothing that only makes sense in
 * colour. Crisis lines and the fare notice go on every copy regardless of what
 * was ticked.
 */

// "(as of printing)" has to be true when printing comes long after opening, so
// the line follows the shared clock, which is re-read just before the print.
const StatusLine = ({ resource }) => {
  const status = usePrintStatus(resource);
  return status ? <p className="takeaway-note">{status} (as of printing)</p> : null;
};

const STOPS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The takeaway covers the page, which stays mounted beneath it (C3). Focus
 * starts on its heading and stays inside: Tab and Shift-Tab go round, and
 * focus that lands beneath comes back. App also makes the page beneath
 * `inert`, which older browsers ignore, so this has to hold without it.
 * Escape closes, as it does the details. App puts focus back on the button.
 */
const Overlay = ({ view, onBack, children }) => {
  const box = useRef(null);
  const back = useRef(onBack);
  back.current = onBack;

  const toHeading = () => {
    const heading = box.current && box.current.querySelector('h1');
    if (heading) heading.focus({ preventScroll: true });
  };

  // Also when "Print all anyway" turns the warning into the list: the button
  // is gone with the tap, and the list is read from its top.
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = 0;
    toHeading();
  }, [view]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        back.current();
        return;
      }
      if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
      const stops = [...box.current.querySelectorAll(STOPS)];
      if (stops.length === 0) return;
      const at = document.activeElement;
      const side = e.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
      // Something left to go to on that side: the browser does it.
      if (box.current.contains(at) && stops.some((stop) => at.compareDocumentPosition(stop) & side)) return;
      e.preventDefault();
      stops[e.shiftKey ? stops.length - 1 : 0].focus();
    };
    // Focus can also arrive from the browser's own bars.
    const onFocus = (e) => {
      if (box.current && !box.current.contains(e.target)) toHeading();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocus);
    };
  }, []);

  return (
    <div className="takeaway" role="dialog" aria-modal="true" aria-labelledby="takeaway-title" ref={box}>
      {children}
    </div>
  );
};

const TakeawayView = ({ resources, crisisLines, origin, onBack, ticked }) => {
  const [confirmed, setConfirmed] = useState(false);
  // Kansas City's date, from the same clock as the statuses under it: on a
  // computer set to UTC a Monday-evening printout must not be dated Tuesday.
  const printedOn = useKcDate();
  const pages = estimatePages(resources);

  // Nothing ticked and a long list: almost certainly not what was meant, and
  // it is the visitor's coins in the printer. Say the page count out loud and
  // make them ask for it a second time.
  if (!ticked && !confirmed && resources.length > PRINT_WITHOUT_TICKS_MAX) {
    return (
      <Overlay view="warning" onBack={onBack}>
        <div className="takeaway-bar">
          <button className="location-secondary" onClick={onBack}>← Back to the list</button>
          {/* The warning is about paper; text costs nothing. */}
          <CopyList resources={resources} crisisLines={crisisLines} />
        </div>
        <div className="takeaway-page">
          <h1 id="takeaway-title" tabIndex={-1}>That would print everything</h1>
          <p className="takeaway-warnbox">
            You haven't ticked anything, so this would print all{' '}
            <strong>{resources.length} places</strong> — roughly{' '}
            <strong>{pages} pages</strong>.
          </p>
          <p>To get a shorter list:</p>
          <ul className="takeaway-tips">
            <li>Tick the checkbox on the places you actually want, then come back here.</li>
            <li>Or pick a category — Food, Shelter, Hygiene — to narrow what's shown.</li>
            <li>Or set the distance to 1, 3 or 5 miles instead of 10 or 25.</li>
          </ul>
          <p className="takeaway-note">
            Crisis lines print on every copy, however short the list.
          </p>
          <div className="takeaway-confirm">
            <button className="location-primary" onClick={onBack}>Go back and narrow it</button>
            <button className="location-secondary" onClick={() => setConfirmed(true)}>
              Print all {resources.length} anyway
            </button>
          </div>
        </div>
      </Overlay>
    );
  }

  const featured = printedLines(crisisLines);

  return (
    <Overlay view="list" onBack={onBack}>
      <div className="takeaway-bar">
        <button className="location-secondary" onClick={onBack}>← Back to the list</button>
        <button
          className="location-primary"
          onClick={() => {
            // Re-read the time, committed before the preview is built.
            refreshClock(true);
            window.print();
          }}
        >
          Print this page
        </button>
        <CopyList resources={resources} crisisLines={crisisLines} />
        <span className="takeaway-hint">Or take a photo of the screen.</span>
      </div>

      <div className="takeaway-page">
        <header className="takeaway-head">
          <h1 id="takeaway-title" tabIndex={-1}>CheckpointKC</h1>
          <p>
            KC Resources ·{' '}
            {resources.length} {resources.length === 1 ? 'place' : 'places'} · {printedOn}
            {origin.kind === 'zip' && ` · near ${origin.zip}`}
            <span className="takeaway-pages">
              {' '}· about {pages} {pages === 1 ? 'page' : 'pages'}
            </span>
          </p>
        </header>

        {resources.length === 0 ? (
          <p className="takeaway-empty">Nothing ticked and nothing in the list to print.</p>
        ) : (
          <ol className="takeaway-list">
            {resources.map((r) => {
              const unconfirmed = confirmNote(r);
              return (
                <li key={r.id}>
                  <h2>{r.name}</h2>
                  {organizationLine(r) && <p className="takeaway-org">{organizationLine(r)}</p>}
                  <p className="takeaway-offers">{offersLine(r)}</p>
                  {r.phone && <p className="takeaway-phone">{r.phone}</p>}
                  {r.address && <p>{addressLine(r)}</p>}
                  {!r.address && <p className="takeaway-note">Phone or text only — no walk-in location.</p>}
                  {r.hours && <p>Hours: {r.hours}</p>}
                  <StatusLine resource={r} />
                  {r.eligibility && <p>Who it's for: {r.eligibility}</p>}
                  {unconfirmed && <p className="takeaway-warn">{unconfirmed.print}</p>}
                </li>
              );
            })}
          </ol>
        )}

        <section className="takeaway-footer">
          {/* No "24 hours" in the heading: the always-featured Hotline for
              the Homeless isn't a 24-hour line. Each line says its own hours. */}
          <h2>Crisis lines</h2>
          <ul>
            {featured.map((line) => {
              const always = ['always', 'hotline'].includes(openStatus(line.hours).status);
              // A line reached only by text (Safe Place): what to send, in full.
              if (!line.phone) {
                return (
                  <li key={line.name}>
                    <strong>Text {line.text.to}</strong> {line.name}
                    {always ? ' · 24/7' : ''} · {line.text.how}
                  </li>
                );
              }
              return (
                <li key={line.name}>
                  <strong>{line.phone}{callOrText(line) ? ' · call or text' : ''}</strong> {line.name}
                  {always ? ' · 24/7' : line.hours ? ` · ${line.hours}` : ''}
                </li>
              );
            })}
          </ul>
          <p className="takeaway-note">{TRANSIT_NOTICE}</p>
          <p className="takeaway-note">{HOURS_CHANGE}</p>
        </section>
      </div>
    </Overlay>
  );
};

export default TakeawayView;
