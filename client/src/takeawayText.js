/**
 * The takeaway as plain text, for a phone: most phone visitors have no
 * printer, and a text to themselves or a note is what they keep (A5).
 *
 * It holds what the printed page holds except the open/closed status: text is
 * read later, and "Open now" would be wrong by then.
 */
import { offersLine, eligibilityNote, confirmNote, websiteLink, addressLine, openStatus, TRANSIT_NOTICE } from './lib';
import { printedLines, callOrText } from './crisis';
import { kcLongDate } from './hours';

export const HOURS_CHANGE = 'Hours change. If a number is listed, call before you travel.';

/**
 * A record's words as written, less "call to confirm" where we have no number
 * to call: "Walk-in - call to confirm hours" becomes "Walk-in", and "Call to
 * confirm serving times" leaves nothing to say.
 */
const asWritten = (place, words) => {
  const said = (words || '').trim();
  if ((place.phone || '').trim()) return said;
  return said.split(/\s+-\s+/).filter((part) => !/\bcall\b/i.test(part)).join(' - ');
};

const placeLines = (place) => {
  const unconfirmed = confirmNote(place);
  const who = asWritten(place, eligibilityNote(place));
  const hours = asWritten(place, place.hours);
  // Without a number the note sends people to the website, so name it.
  const website = unconfirmed && !unconfirmed.callable && websiteLink(place.website);
  return [
    place.name,
    offersLine(place),
    who && `Who it's for or what to bring: ${who}`,
    addressLine(place) || 'Phone or text only, no walk-in location.',
    place.phone,
    hours && `Hours: ${hours}`,
    website && `Website: ${website.host}`,
    unconfirmed && (unconfirmed.callable ? unconfirmed.print : `${unconfirmed.lead} ${unconfirmed.rest}`)
  ].filter(Boolean);
};

const crisisLine = (line) => {
  const always = ['always', 'hotline'].includes(openStatus(line.hours).status);
  const when = always ? '24/7' : line.hours;
  // A line reached only by text (Safe Place) has no number to put first.
  const parts = line.phone
    ? [`${line.phone}${callOrText(line) ? ' (call or text)' : ''}: ${line.name}`, when]
    : [line.name, line.text.how, when];
  return parts.filter(Boolean).join(' · ');
};

/** `now` is a Date or a time in milliseconds. */
export const takeawayText = (places, crisisLines, now = Date.now()) => [
  ['CheckpointKC · KC Resources', `${places.length} ${places.length === 1 ? 'place' : 'places'} · ${kcLongDate(now)}`],
  ...places.map(placeLines),
  ['Crisis lines', ...printedLines(crisisLines).map(crisisLine)],
  [HOURS_CHANGE],
  [TRANSIT_NOTICE]
].map((block) => block.join('\n')).join('\n\n');
