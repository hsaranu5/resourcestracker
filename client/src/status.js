/**
 * The status of a place, as everything on screen and on paper reads it.
 *
 * openStatus() in hours.js reads the hours text alone. A place is more than
 * its hours: "Call for availability" means a bed on a shelter and nothing of
 * the kind on a hotline, and some records ask for an appointment only in
 * their description. placeStatus() adds what the rest of the record says.
 */
import { openStatus, nextOpening, asksSignUp } from './hours';
import { servicesNamed } from './services';

// A sentence that asks for an appointment. "Appointments encouraged",
// "Walk-ins and appointments available" and "Without an appointment you get…"
// ask for nothing.
const ASKS_APPOINTMENT = /\bby appointment|\bappointments?[ -](only|(is |are )?(required|needed))|\b(call|ahead) (for|to set up|to make) an appointment|\bschedule an appointment|\bbook (by phone|online)/i;
const ASKS_A_CALL = /\bcall or check before going/i;
const WEEKDAY = /\b(mon|tues|wednes|thurs|fri|satur|sun)days?\b/i;

/** The description and eligibility, sentence by sentence. */
export const sentencesOf = (resource) => {
  const out = [];
  for (const field of ['description', 'eligibility']) {
    const text = (resource[field] || '').replace(/([.!?])\s+/g, '$1\n');
    for (const sentence of text.split(/\n|;/)) {
      if (sentence.trim()) out.push(sentence.trim());
    }
  }
  return out;
};

const noteCache = new WeakMap();

/**
 * What the text outside the hours says of the whole place: 'appointment',
 * 'signUp', 'check' or null. A sentence that names a service ("Water
 * assistance by appointment") or a weekday ("Tuesdays by appointment only")
 * speaks for that service or day, not for the place.
 */
export const placeNote = (resource) => {
  if (noteCache.has(resource)) return noteCache.get(resource);
  const sentences = sentencesOf(resource);
  const general = (s) => servicesNamed(s, resource).length === 0;
  let note = null;
  if (sentences.some((s) => ASKS_APPOINTMENT.test(s) && general(s) && !WEEKDAY.test(s))) note = 'appointment';
  else if (sentences.some((s) => asksSignUp(s, resource.hours) && general(s))) note = 'signUp';
  else if (sentences.some((s) => ASKS_A_CALL.test(s))) note = 'check';
  noteCache.set(resource, note);
  return note;
};

/** A shelter by type, or any place but a crisis line with "Shelter" among its services. */
const isShelter = (resource) =>
  resource.type === 'shelter' || (resource.type !== 'crisis' && /\bshelter\b/i.test(resource.services || ''));

const hasPhone = (resource) => Boolean((resource.phone || '').trim());

/**
 * { status, hotline, overnight, season, signUp, beds, askHours, next, noPhone }
 *
 *   beds      a shelter whose hours say to call: the badge reads "Call about
 *             beds". It never says "open": we don't know whether a bed is free.
 *   askHours  hours that are just "Call for hours", on a record with a phone
 *   noPhone   on a holiday, a place with no phone: "Holiday: may be closed"
 *   next      on a closed place, when it next opens to a walk-in, or that it
 *             never does: see nextOpening() in hours.js. What the description
 *             asks for counts here as it does while the place is open.
 */
export const placeStatus = (resource, clock) => {
  const hours = resource.hours || '';
  const read = openStatus(hours, clock);

  if (read.status === 'check') {
    if (/^\s*call for (?:availability|intake)\b/i.test(hours) && isShelter(resource)) return { ...read, beds: true };
    if (/^\s*call for hours\W*$/i.test(hours) && hasPhone(resource)) return { ...read, askHours: true };
    return read;
  }

  if (read.status === 'open' || read.status === 'closing') {
    const note = placeNote(resource);
    const hotline = read.hotline ? { hotline: true } : {};
    if (note === 'appointment') return { status: 'appointment', ...hotline };
    if (note === 'signUp') return { status: 'appointment', signUp: true, ...hotline };
    if (note === 'check') return { status: 'check', ...hotline };
  }

  // Calling first is no advice without a number to call.
  if (read.status === 'holiday' && !hasPhone(resource)) return { ...read, noPhone: true };

  if (read.status === 'closed' && !read.season && !read.hotline) {
    const note = placeNote(resource);
    // "Call or check before going": we can't promise the door opens at all.
    if (note === 'check') return read;
    const next = note === 'appointment' || note === 'signUp' ? { only: note } : nextOpening(hours, clock);
    if (next) return { ...read, next };
  }
  return read;
};
