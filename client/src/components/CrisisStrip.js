import React, { useState, useMemo } from 'react';
import Icon from '../icons';
import { telHref } from '../lib';
import { crisisLines, featuredLines, groupedLines, crisisLabel, smsHref } from '../crisis';
import { track } from '../usage';

/**
 * Crisis lines, always on screen — no filter, no tab, no scroll required.
 *
 * Every crisis record is a hotline with no address, so they can never appear
 * on the map and they sort to the bottom of a distance-ordered list. If
 * someone opens this app at a library terminal in a bad moment, the number
 * should already be in front of them. Three sit inline, each with a short
 * name under it saying what it is for; the rest are one click away.
 *
 * The numbers don't wait for the list: they come from the copy bundled with
 * the page (crisis.js), and the server's records take over when they arrive.
 */
const CrisisStrip = ({ resources }) => {
  const [open, setOpen] = useState(false);

  // Every line that can be reached: by a call, or (Safe Place) only by text.
  const lines = useMemo(() => crisisLines(resources).filter((l) => l.phone || l.text), [resources]);
  const featured = useMemo(() => featuredLines(lines), [lines]);

  if (featured.length === 0) return null;

  const rest = lines.filter((l) => !featured.includes(l));

  const row = (line) => (
    <li key={line.name}>
      {line.phone ? (
        <a href={telHref(line.phone)} onClick={() => track('crisis', { label: line.name })}>
          <strong>{line.phone}</strong>
          <span className="crisis-all-name">
            {line.name}
            {line.hours && <span className="crisis-hours"> · {line.hours}</span>}
          </span>
        </a>
      ) : (
        // No number to call: the row opens a text message, and says
        // in the provider's own words what to send.
        <a className="crisis-text-row" href={smsHref(line.text)} onClick={() => track('crisis', { label: line.name })}>
          <strong>Text {line.text.to}</strong>
          <span className="crisis-all-name">
            {line.name}
            {line.hours && <span className="crisis-hours"> · {line.hours}</span>}
          </span>
          <span className="crisis-how">{line.text.how}</span>
        </a>
      )}
    </li>
  );

  return (
    <section className="crisis-strip" aria-label="Crisis lines">
      <div className="crisis-row">
        {/* Gone on phones, where the names under the numbers say it and the
            row has no room; the section keeps its name for screen readers. */}
        <span className="crisis-label">
          <Icon name="crisis" size={13} /> Crisis lines
        </span>
        {featured.map((line) => (
          <a
            key={line.name}
            className="crisis-line"
            href={telHref(line.phone)}
            title={line.name}
            aria-label={crisisLabel(line)}
            onClick={() => track('crisis', { label: line.name })}
          >
            <strong>{line.phone}</strong>
            {line.short && <span className="crisis-name">{line.short}</span>}
          </a>
        ))}
        {rest.length > 0 && (
          <button className="crisis-more" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? 'Hide' : `${rest.length} more`}
          </button>
        )}
      </div>

      {/* Every line, the three above included: this is the only place a
          phone shows their full names and hours. The three stay on top; the
          others stand under short headings, real ones, so a screen reader
          can jump between them. Each row is one link, 44 px tall, like the
          numbers in the strip. */}
      {open && (
        <div className="crisis-all">
          <ul className="crisis-top">{featured.map(row)}</ul>
          <div className="crisis-groups">
            {groupedLines(lines, featured).map((group) => (
              <div className="crisis-group" key={group.heading}>
                <h3>{group.heading}</h3>
                <ul>{group.lines.map(row)}</ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export default CrisisStrip;
