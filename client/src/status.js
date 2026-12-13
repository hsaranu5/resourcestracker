/**
 * The status of a place, as everything on screen and on paper reads it.
 *
 * openStatus() in hours.js reads the hours text alone. A place is more than
 * its hours: "Call for availability" means a bed on a shelter and nothing of
 * the kind on a hotline, and some records ask for an appointment only in
 * their description. placeStatus() adds what the rest of the record says.
 */
import { openStatus, nextOpening, asksSignUp, pickSegments, readParsed, nextParsed, statusLabel } from './hours';
import { servicesNamed } from './services';
import { STOP, label, serviceName, words as typedWords } from './search';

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
export const placeStatus = (resource, clock, asked) => {
  const own = ownStatus(resource, clock);
  if (!asked || !asked.search || !(asked.text || '').trim()) return own;
  return serviceStatus(resource, clock, asked, own);
};

const ownStatus = (resource, clock) => {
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

// ---- A7b: a searched service shows its own hours -----------------------------
//
// Some places list hours per service: The Beehive is open on Tuesdays for
// housing help, and its dentist comes on Wednesdays only. While a search is
// on, the status is read from the segments of the hours that name what was
// typed (search.js picks them), so "dentist" never sends someone there on a
// Tuesday. The badge then starts with the service ("Dental: opens Wed 11 am"),
// so it can't be read as the whole place.

const CLOCK_TIME = /\b\d{1,2}(?::\d\d)? ?(?:am|pm)\b/i;
const APPOINTMENT_WORDS = /appoint\w*|\b(?:by|only|call|for|an|required)\b/gi;
const isOpen = (read) => read.status === 'open' || read.status === 'closing' || read.status === 'always';

/**
 * What the text outside the hours says of one service the hours don't name:
 * 'appointment' ("Clothing closet and rent/utility help by appointment"),
 * 'signUp' ("Mail pick-up requires signing up first"), 'check' (a sentence
 * gives it a clock time of its own, so the general hours aren't its hours),
 * or null. An appointment note in the hours that names no service is the
 * whole place's, and stays A1c's.
 */
const serviceNote = (resource, word, search) => {
  if (!search.isService(word) || search.hoursName(resource, word)) return null;
  const sentences = sentencesOf(resource).filter((sentence) => search.sentenceNames(sentence, word));
  if (sentences.length === 0) return null;
  const wholePlace = search.segments(resource.hours).some(
    (segment) => /appoint/i.test(segment) && label(segment.replace(APPOINTMENT_WORDS, ' ')).length === 0
  );
  if (!wholePlace && sentences.some((sentence) => ASKS_APPOINTMENT.test(sentence))) return 'appointment';
  if (sentences.some((sentence) => asksSignUp(sentence, resource.hours))) return 'signUp';
  if (sentences.some((sentence) => CLOCK_TIME.test(sentence))) return 'check';
  return null;
};

/** The badge's name for a group of typed words that are one service. */
const nameOf = (group, search) => {
  const known = group.map(serviceName).find((name, i) => name.toLowerCase() !== group[i]);
  if (known) return known;
  const typed = group.filter((word) => search.isService(word));
  return serviceName((typed.length > 0 ? typed : group).join(' '));
};

/** One whole typed text read against one place; null when it changes nothing there. */
const readAs = (resource, clock, search, typed) => {
  const asked = typedWords(search.swap(typed)).filter((word) => !STOP.has(word));
  for (const word of asked) {
    const note = serviceNote(resource, word, search);
    if (note === 'check') return { status: 'check', service: serviceName(word) };
    if (note) return { status: 'appointment', ...(note === 'signUp' ? { signUp: true } : {}), service: serviceName(word) };
  }

  const groups = search.scoped(resource, typed);
  if (groups.length === 0) return null;
  const segments = search.segments(resource.hours);
  // The bracket that gives a service its own time is a segment of its own.
  const text = segments.join('; ');
  const general = new Set(segments.map((segment, i) => i).filter((i) => search.isGeneral(segments[i])));
  let generalOpen = null;

  const reads = groups.map((group) => {
    // Only other services' hours are listed: we can't tell.
    if (group.picks.length === 0) return { status: 'check' };
    const part = pickSegments(text, new Set(group.picks), general);
    const { hotline, ...read } = readParsed(part, clock);
    // Days with no time ("Laundry Tue-Thu") were given the place's own hours
    // on those days, so on a Monday the laundry is closed, and we can tell.
    if (group.named && !part.borrowed
      && (read.status === 'closed' || read.status === 'appointment' || read.status === 'phone')) {
      // The place itself is open: whether the service runs then, we can't tell.
      if (generalOpen === null) generalOpen = general.size > 0 && isOpen(readParsed(pickSegments(text, general), clock));
      if (generalOpen) return { status: 'check' };
    }
    if (read.status === 'closed' && !read.season) {
      const next = nextParsed(part, clock);
      if (next) return { ...read, next };
    }
    return read;
  });

  // Two services typed: each is read on its own. Two open ones agree, and the
  // one that closes first says when; a place where only one is open never
  // counts as open for both.
  const kind = (read) => (read.status === 'closing' ? 'open' : read.status);
  if (reads.some((read) => kind(read) !== kind(reads[0]))) return { status: 'check', differ: true };
  const read = reads.find((r) => r.status === 'closing') || reads[0];
  const names = [...new Set(groups.map((group) => nameOf(group.words, search)))];
  return names.length === 1 ? { ...read, service: names[0] } : read;
};

/**
 * The status while a search is on. A half-typed word is read as each whole
 * word it can become that finds the place; when those disagree, the status is
 * `check` until the word is finished.
 */
const serviceStatus = (resource, clock, { search, text }, own) => {
  const reads = [];
  const seen = new Set();
  // One or two letters don't name a service yet ("d" is not the dentist).
  // Counted after the phrase swap: "urgent ca" is already the clinic.
  const typedText = text.trim().toLowerCase();
  const swapped = search.swap(typedText);
  const last = (swapped.match(/[a-z0-9]+$/) || [''])[0];
  const asked = last && last.length < 3 && !search.isWord(last)
    ? swapped.slice(0, swapped.length - last.length).trim()
    : typedText;
  if (!asked) return own;
  for (const typed of search.readingsOf(resource, asked)) {
    const read = readAs(resource, clock, search, typed) || own;
    const key = `${read.status}|${statusLabel(read)}`;
    if (!seen.has(key)) {
      seen.add(key);
      reads.push(read);
    }
  }
  if (reads.length === 0) return own;
  return reads.length === 1 ? reads[0] : { status: 'check' };
};
