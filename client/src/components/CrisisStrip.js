import React, { useState, useMemo } from 'react';
import Icon from '../icons';
import { telHref } from '../lib';
import { crisisLines, featuredLines, groupedLines, crisisLabel, smsHref } from '../crisis';
import { isPhone } from '../device';
import { track } from '../usage';

/**
 * "Text 988" and "Chat online", for a line that takes texts or chats as well
 * as calls: some visitors have Wi-Fi but no minutes, and some can't speak
 * aloud where they are. On a phone the text is a link that opens the message;
 * anywhere else the same words are plain text, because a library computer
 * can't send one. The chat opens the provider's own page in a new tab. Both
 * count as a call to that line (`label`: the record's id, or its name while
 * only the bundled copy is on screen).
 */
export const TextAndChat = ({ text, chat, label, className = 'reach' }) => {
  if (!text && !chat) return null;
  const record = () => track('call', { label });
  return (
    <span className={className}>
      {text && (isPhone() ? (
        <a className="reach-link" href={text.href || smsHref(text)} onClick={record}>
          {text.label}
        </a>
      ) : (
        <span className="reach-words">{text.label}</span>
      ))}
      {chat && (
        <a className="reach-link" href={chat} target="_blank" rel="noopener noreferrer" onClick={record}>
          Chat online
        </a>
      )}
    </span>
  );
};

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
  // A chat needs only Wi-Fi; a call or a text needs phone service.
  const chat988 = lines.find((l) => l.phone === '988' && l.chat);

  const row = (line) => (
    <li key={line.name}>
      {line.phone ? (
        <>
          <a href={telHref(line.phone)} onClick={() => track('crisis', { label: line.name })}>
            <strong>{line.phone}</strong>
            <span className="crisis-all-name">
              {line.name}
              {line.hours && <span className="crisis-hours"> · {line.hours}</span>}
            </span>
          </a>
          <TextAndChat text={line.text} chat={line.chat} label={line.id != null ? String(line.id) : line.name} />
        </>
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
          {chat988 && (
            <p className="crisis-chat-note">
              No phone service? 988 also has an{' '}
              <a
                href={chat988.chat}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('call', { label: chat988.id != null ? String(chat988.id) : chat988.name })}
              >
                online chat
              </a>.
            </p>
          )}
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
