import React, { useEffect, useRef, useState } from 'react';
import { sendReport } from '../usage';

// The only things a visitor can say (the server drops any other). Nothing is
// typed, so nobody can leave a name or a story.
const REASONS = [
  ['closed', 'It was closed'],
  ['phone', 'The phone number is wrong'],
  ['moved', 'It moved or is gone']
];
const SENDING = 'Sending…';
const THANKS = 'Thanks. The team will see this.';
const FAILED = "That didn't go through. Please try again later.";
const OFFLINE = "You're offline. Please try again later.";

/**
 * "Something wrong here?", the last line of a place's details. Thanks the
 * visitor only once the server has said the report is stored. A report never
 * changes what visitors see: one tap isn't proof.
 */
const ReportRow = ({ id }) => {
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState('');
  const reasons = useRef(null);
  const status = useRef(null);

  const asking = open && said !== SENDING && said !== THANKS;

  useEffect(() => {
    if (open) reasons.current.querySelector('button').focus();
  }, [open]);
  // On opening and after a failed try: the sheet ends here, so without this
  // the last of the three can stand below its edge.
  useEffect(() => {
    if (asking && reasons.current.scrollIntoView) reasons.current.scrollIntoView({ block: 'nearest' });
  }, [asking, said]);

  const send = async (reason) => {
    if (navigator.onLine === false) {
      setSaid(OFFLINE);
      return;
    }
    // The pressed button is about to go; the status line takes its focus.
    status.current.focus();
    setSaid(SENDING);
    setSaid(await sendReport(id, reason) ? THANKS : FAILED);
  };

  return (
    <div className="report">
      {!open && <button className="report-open" onClick={() => setOpen(true)}>Something wrong here?</button>}
      {/* Always in the page, so a screen reader hears the words arrive. */}
      <p className="report-status" role="status" tabIndex={-1} ref={status}>{said}</p>
      {asking && (
        <div className="report-reasons" role="group" aria-label="What is wrong?" ref={reasons}>
          {REASONS.map(([reason, label]) => (
            <button key={reason} className="location-secondary" onClick={() => send(reason)}>{label}</button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ReportRow;
