import React, { useEffect, useRef, useState } from 'react';
import { isPhone } from '../device';
import { takeawayText } from '../takeawayText';
import { track } from '../usage';

/**
 * "Copy as text", on phones only: a library's computer, tablet or touchscreen
 * kiosk is shared, and the list would stay on its clipboard for the next
 * person. Nothing is sent anywhere.
 */
const CopyList = ({ resources, crisisLines }) => {
  const [done, setDone] = useState(false);
  // The text itself, when the browser has no clipboard to write to or won't.
  const [byHand, setByHand] = useState('');
  const box = useRef(null);

  useEffect(() => {
    if (!byHand || !box.current) return;
    box.current.focus();
    // select() alone selects nothing in a read-only box on iPhones.
    box.current.setSelectionRange(0, byHand.length);
  }, [byHand]);

  if (!isPhone() || resources.length === 0) return null;

  const count = () => track('copy', { n: resources.length });
  const copy = async () => {
    const text = takeawayText(resources, crisisLines);
    setDone(false);
    setByHand('');
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      count();
    } catch (e) {
      setByHand(text);
    }
  };

  return (
    <>
      <button className="location-secondary takeaway-copy" onClick={copy}>Copy as text</button>
      {/* Always in the page, so a screen reader hears the words arrive. */}
      <p className="takeaway-copied" role="status">{done ? 'Copied. Paste it into a text or a note.' : ''}</p>
      {byHand && (
        <label className="takeaway-byhand">
          Press and hold to copy
          <textarea ref={box} readOnly rows={8} value={byHand} onCopy={count} />
        </label>
      )}
    </>
  );
};

export default CopyList;
