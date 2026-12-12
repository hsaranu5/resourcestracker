/**
 * Search that finds ordinary words (A7).
 *
 * The rules were worked out against the live list in the study's script,
 * design/research/2026-12-11-smoothness/qa/scripts/search-words.py, and this
 * file follows it function for function (the script's name is given where it
 * differs), so the two can be compared on any query. The word lists are
 * copied from it as they stand.
 *
 * No pattern here may use regex lookbehind: Safari reads it only from 16.4
 * on, and before that one such pattern stops the whole script.
 *
 * `createSearch(records)` reads the records once, when they load; typing
 * only looks words up.
 */

const list = (text) => text.split(' ');
const DAY_NAMES = list('monday tuesday wednesday thursday friday saturday sunday');

// Fillers, and the words that say when (those have their own rule: untimed).
export const STOP = new Set([
  ...list(
    'a an and at by find for help i in me my near need of or the to where with can free get homeless somewhere ' +
    'something tonight open now today place am im m we us our are is look looking want have how do who see please ' +
    'nearest closest walk what whats right rn currently still hour hours tomorrow weekend weekends this on that ' +
    'thats which when opens opened opening time times schedule does do did'
  ),
  ...DAY_NAMES,
  ...DAY_NAMES.map((day) => `${day}s`)
]);

// True of nearly every place here, so they are left out of the matching; when
// one is all that was typed, it is searched as a word after all.
const SIX = new Set(list('homeless free tonight can get somewhere place'));

const RECOVERY = ['substance', 'recovery', 'addiction'];
const UTILITY = ['utility', 'utilities'];
const each = (keys, value) => Object.fromEntries(list(keys).map((key) => [key, value]));

// What people type and the records don't say.
export const SAME = {
  dentist: ['dental'], doctor: ['medical', 'clinic', 'primarycare'], hygiene: ['shower'], bathroom: ['shower'],
  restroom: ['shower'], toilet: ['shower'], toilets: ['shower'], clinic: ['medical', 'primarycare'],
  medical: ['clinic', 'primarycare'], detox: RECOVERY, rehab: RECOVERY, vet: ['veteran'], vets: ['veteran'],
  bed: ['shelter'], beds: ['shelter'], pantry: ['pantries', 'grocer'], pantries: ['pantry', 'grocer'],
  grocery: ['pantry'], groceries: ['pantry'], stamps: ['snap'], foodstamps: ['snap'], clothes: ['clothing'],
  clothing: ['clothes'], lawyer: ['legal'], attorney: ['legal'],
  hungry: ['food'], medicine: ['medication', 'prescription', 'pharmacy'], bill: UTILITY, bills: UTILITY,
  electric: UTILITY, sleep: ['shelter'], stay: ['shelter'],
  women: ['domestic'], woman: ['women', 'domestic'], womens: ['women', 'domestic'], eat: ['meal'], soup: ['meal'],
  kid: ['child', 'youth'], kids: ['child', 'youth'], teen: ['youth'], teens: ['youth'], eviction: ['rent'],
  coat: ['clothing'], coats: ['clothing'],
  ...each('pants shoes socks shirt shirts jacket jackets', ['clothing']),
  abuse: ['domestic'], abused: ['abuse', 'domestic'], abusive: ['abuse', 'domestic'], drug: RECOVERY, drugs: RECOVERY,
  tooth: ['dental'], toothache: ['dental'], nowhere: ['shelter'], power: UTILITY, electricity: UTILITY,
  ...each('overdosing overdoses narcan naloxone', [...RECOVERY, 'suicide']),
  teeth: ['dental'], feed: ['food', 'meal'], dog: ['pet'], dogs: ['pet'], cat: ['pet'], cats: ['pet'],
  animal: ['pet'], animals: ['pet'],
  suicidal: ['suicide'], raped: ['rape'], assaulted: ['assault'], abuser: ['abuse', 'domestic'], beaten: ['domestic'],
  overdose: [...RECOVERY, 'suicide'], overdosed: [...RECOVERY, 'suicide'], panic: ['mental'], anxiety: ['mental'],
  depressed: ['mental'], depression: ['mental'], ssn: ['vital'], birth: ['vital'], certificate: ['vital'],
  kill: ['suicide'], killing: ['suicide'], license: ['id'], identification: ['id']
};

// What a place asks you to bring: never looked for in eligibility.
const BRING = new Set(list('id identification photo license birth certificate social security ssn card proof'));
const PETS = new Set(list('pet pets dog dogs cat cats animal animals vet vets veterinary veterinarian spay neuter'));

// Swapped whole before the text is split, because their words on their own
// find nothing or the wrong places. The order is the script's.
export const PHRASES = [
  ...list('light power gas heating').map((w) => [`${w} bill`, 'electric bill']),
  ...list('coat clothes clothing jacket').map((w) => [`winter ${w}`, 'coat']),
  ...list('go sleep stay live').map((w) => [`nowhere to ${w}`, 'shelter']),
  ['emergency room', 'clinic'], ['lunch time', 'lunch'], ['dinner time', 'dinner'], ['breakfast time', 'breakfast'],
  ['right now', 'now'], ['open late', 'open'], ['open early', 'open'], ['this morning', 'today'],
  ['this afternoon', 'today'], ['this evening', 'today'], ['in the morning', 'today'], ['in the evening', 'today'],
  ['at night', 'tonight'], ['tomorrow morning', 'tomorrow'], ['tomorrow night', 'tomorrow'],
  ['kill myself', 'suicide'], ['hurt myself', 'suicide'], ['end my life', 'suicide'], ['want to die', 'suicide'],
  ['section 8', 'housing authority'], ['photo id', 'id'], ['state id', 'id'], ['id card', 'id'], ['lost my id', 'id'],
  ['lost id', 'id'], ['replace my id', 'id'], ['replace id', 'id'], ['social security card', 'id'],
  ['social security', 'id'], ['panic attack', 'panic'], ['kansas city kansas', 'kck'], ['kansas city ks', 'kck'],
  ['kcks', 'kck'], ['kansas city missouri', 'kcmo'], ['kansas city mo', 'kcmo'], ['kc mo', 'kcmo'],
  ['food pantry', 'pantry'], ['food pantries', 'pantry'], ['food bank', 'pantry'], ['primary care', 'clinic'],
  ['soup kitchen', 'meal'], ['place to sleep', 'shelter'], ['place to stay', 'shelter'], ['urgent care', 'clinic'],
  ['medical equipment', 'equipment']
];

// Matched as whole words only: "toilet" would find toiletries, "pants" pantries.
const WHOLE = new Set(list('toilet toilets bathroom restroom pants kck kcmo'));

export const HEALTH = new Set(list(
  'dentist dental tooth teeth toothache doctor clinic medical medicine medication prescription pharmacy glasses'
));

const MEAL = ['meal', 'breakfast', 'lunch', 'dinner'];
const PANTRY = ['pantry', 'food', 'grocer'];
const FOOD = ['food', 'pantry', 'grocer', ...MEAL];

// Words of the records' services that say who or how, not what.
const NOT_A_SERVICE = list(
  'women woman womens domestic violence kid kids child youth teen teens vet vets veteran veterans senior family ' +
  'student public free low cost sliding scale help center care services support assistance basic needs use case ' +
  'management day drop in run items supplies group groups access emergency mobile search rapid hotline shelter ' +
  'health hep c hot'
);

// Words that say when, for one still being typed.
const LATER = list(
  'morning mornings afternoon evening night overnight noon midnight later soon daily weekday weekdays everyday ' +
  'holiday holidays christmas thanksgiving asap immediately after before until'
);

export const OVERDOSE = new Set(list('overdose overdosed overdosing overdoses narcan naloxone'));

/** The words of a text: lower case, "women's" as "womens". */
export const words = (text) =>
  String(text == null ? '' : text).toLowerCase().split("'s").join('s').split('’s').join('s').match(/[a-z0-9]+/g) || [];

/** "-ies" and "-y" are the same ending: "groceries" as "grocery". */
const fold = (word) => (word.endsWith('ies') && word.length > 4 ? `${word.slice(0, -3)}y` : word);

/** A typed word without its plural ending (`one` in the script). */
export const one = (word) => {
  if (fold(word) !== word) return fold(word);
  if (/(ch|sh|x|ss)es$/.test(word)) return word.slice(0, -2);
  return word.endsWith('s') && word.length > 3 ? word.slice(0, -1) : word;
};

const same = (word) => SAME[word] || SAME[one(word)] || [];

/** Every name a typed word goes by in the hours and the services. */
export const kin = (word) => {
  const w = one(word);
  if (w === 'food' || w === 'hungry' || w === 'feed') return FOOD;
  if (w === 'meal' || w === 'eat' || w === 'soup') return MEAL;
  if (w === 'pantry' || w === 'grocery') return PANTRY;
  return [w, ...same(word).filter((x) => x !== 'health')];
};

// A segment of the hours: its words outside brackets, days and times.
const DAY = /\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b|\b(daily|weekdays|noon|am|pm|from|to|and|or|st|nd|rd|th)\b|\d+(st|nd|rd|th)?(:\d+)?(am|pm)?/gi;
export const label = (segment) => words(segment.replace(/\([^)]*\)/g, '').replace(DAY, ' '));
// "(lunch at 12pm)": a bracket that gives a service its own time.
export const AT = /\s*\(([a-z]+) at ((?:\d{1,2}(?::\d\d)?\s?(?:am|pm))|noon)\)/gi;

const ONLY = /\(([^)]*) only\)/gi;   // "(lunch only)": the segment is that service's alone
const WITH = /\(with ([^)]*)\)/gi;   // "(with pantry)": that service runs then too
const bracketed = (pattern, segment) => words([...segment.matchAll(pattern)].map((match) => match[1]).join(' '));
// Names in the hours that stand for the place itself; never picked as a service.
const GENERAL = new Set(['drop', 'in', 'walk', 'campus', 'office']);
const NOT_TYPED = new Set(['health', 'drop', 'campus', 'office', 'hot']);
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// The badge's name for a searched service: one name for everything that
// means the same, or the word as typed ("Lunch").
const NAMES = [
  ['Dental', ['dental']], ['Clinic', ['clinic', 'medical']], ['Clothes', ['clothing', 'clothes']],
  ['Laundry', ['laundry']], ['Rent', ['rent']], ['Utilities', ['utility']]
];
export const serviceName = (word) => {
  const names = kin(word);
  if (names === FOOD) return 'Food';
  if (names === MEAL) return 'Meals';
  if (names === PANTRY) return 'Pantry';
  const known = NAMES.find(([, stems]) => stems.some((stem) => names.includes(stem)));
  if (known) return known[0];
  return word.charAt(0).toUpperCase() + word.slice(1);
};

const PRICE = /\$\s?\d|co-?pay/i;
// "Toll-free" and "judgement-free" are taken out first.
const saysFreeWord = (text) => /\bfree\b/i.test(String(text).replace(/\b(?:toll|judge?ment)-free\b/gi, ' '));

// ---- Every way of saying when ----------------------------------------------
const DAYS = String.raw`(?:mon|tue|wed|thu|fri|sat|sun)(?:day|sday|nesday|rsday|urday|s|rs|r)?s?`;
const PART = String.raw`(?:morning|afternoon|evening|night|nite|noon)s?`;
const CLOCK = String.raw`\d{1,2}(?::\d\d)? ?(?:am|pm|a\.m\.?|p\.m\.?|o'?clock)`;
const WHEN = String.raw`(?:today|tonight|tonite|tomorrow|tomorow|tommorow|tommorrow|tmrw|tmr|2morrow|weekends?|weekdays?|every ?day|daily|overnight|later|soon|holidays?|christmas(?: (?:day|eve))?|xmas|thanksgiving|easter|new years?(?: (?:day|eve))?|24 ?/ ?7|24 7|24 ?(?:hours?|hrs?))`;
const MONTH = String.raw`(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]* \d{1,2}(?:st|nd|rd|th)?|on \d{1,2}/\d{1,2}`;
const LEAD = String.raw`(?:(?:open|on|at|by|before|after|until|till?|past|from|around|in|for|during|the|this|next|every|each|all|late|early|1st|2nd|3rd|4th|first|second|third|fourth|last) )*`;
const NOW = String.raw`(?:(?:right )?now|rn|right away|asap|immediately|at (?:the|this) moment|this (?:minute|second))`;
const TIMES = new RegExp(
  String.raw`\b${LEAD}(?:(?:${DAYS}|${WHEN})(?: (?:${PART}|at ${CLOCK}))?|${MONTH}|${CLOCK}(?: ?(?:to|-|until|till) ?${CLOCK})?|(?:late |early |mid ?)?(?:afternoon|evening|night|nite|noon|midnight)s?)\b` +
  String.raw`|\b(?:open |on |in |during |the |this |every |each |early |late )+mornings?\b` +
  String.raw`|\b(?:this|next|every|all|each|the|in|of|during) (?:the )?(?:day|week|month)\b` +
  String.raw`|\b(?:the )?(?:start|beginning|middle|end) of (?:the|this|next) (?:week|month)\b` +
  String.raw`|\b(?:at|by|before|after|until|till?|past|around) (?:\d{1,2}(?::\d\d)?|late)\b` +
  String.raw`|\bopen (?:late|early)\b|\b(?:after|before) (?:work|school)\b`,
  'gi'
);
const NOW_WORDS = new RegExp(String.raw`\b${NOW}\b`, 'gi');
// A bare 12/24 is a date, unless a place's name holds it (Project 10/20).
const DATE = /\b(?:1[0-2]|0?[1-9])\/(?:3[01]|[12]\d|0?[1-9])(?:\/\d{2,4})?\b/g;
const MORNING = /\bmornings?\b(?: ([a-z]+))?/gi;
const OPEN_TAIL = '(n|no|r|ri|rig|righ|right|right n|right no)';
const OPEN_NOW = new RegExp(
  String.raw`\b${NOW}\b|\b(currently|still) open\b|\bopen currently\b|(?:^|.* )open( ${OPEN_TAIL})?\s*$`
);
const THE_OPEN = new RegExp(String.raw`^\s*the open\s*${OPEN_TAIL}?\s*$`);
// "When does hope faith open" asks for its hours, not for what is open.
const ASKS_WHEN = /\b(when|what time|hours?)\b/;

const PHRASE_WHOLE = PHRASES.map(([phrase, to]) => [new RegExp(`\\b${phrase}s?\\b`, 'g'), to]);
// A phrase whose last word is half typed ("urgent ca"): from its second
// letter on, or the first when the word has two.
const PHRASE_HALF = [];
for (const [phrase, to] of PHRASES) {
  const cut = phrase.lastIndexOf(' ');
  if (cut < 0) continue;
  const head = phrase.slice(0, cut);
  const last = phrase.slice(cut + 1);
  for (let n = last.length - 1; n >= Math.min(2, last.length - 1); n -= 1) {
    if (n) PHRASE_HALF.push([new RegExp(`\\b${head} ${last.slice(0, n)}$`), to]);
  }
}

/** The last word while nothing follows it (`half`). */
const lastWord = (text) => (text.toLowerCase().match(/[a-z0-9]+$/) || [null])[0];

const FIELDS = ['name', 'organization', 'services', 'description', 'zip_code', 'address', 'type', 'city', 'eligibility'];
const text = (record, fields) =>
  fields.filter((field) => record[field]).map((field) => String(record[field])).join(' ').toLowerCase();
const digits = (value) => String(value || '').replace(/\D/g, '');

const remember = (compute) => {
  const kept = new Map();
  return (key) => {
    if (!kept.has(key)) {
      if (kept.size > 2000) kept.clear();
      kept.set(key, compute(key));
    }
    return kept.get(key);
  };
};

export const createSearch = (records) => {
  const all = records || [];

  // ---- What each record says, split once -----------------------------------
  const read = (record) => {
    const whole = text(record, FIELDS);
    const split = (fields) => {
      let found = words(
        text(record, fields).split('medical equipment').join('equipment').split('primary care').join('primary care primarycare')
      );
      // The names in the hours ("Breakfast", "Clinic Mon-Fri") count too.
      for (const segment of (record.hours || '').split(';')) {
        if (!/\d/.test(segment)) continue;
        found.push(...label(segment));
        for (const match of segment.matchAll(AT)) found.push(match[1].toLowerCase());
      }
      found = found.concat(found.map(fold).filter((word, i) => word !== found[i]));
      // Kansas City is two cities; each record carries which.
      if (record.city === 'Kansas City' && (record.state === 'KS' || record.state === 'MO')) {
        found.push(record.state === 'KS' ? 'kck' : 'kcmo');
      }
      return found;
    };
    const everything = split(FIELDS);
    const notBring = split(FIELDS.filter((field) => field !== 'eligibility'));
    return {
      words: everything,
      set: new Set(everything),
      notBring,
      notBringSet: new Set(notBring),
      priced: PRICE.test(whole),
      sliding: whole.includes('sliding'),
      phone: digits(record.phone),
      petCare: (record.services || '').includes('Pet Care')
    };
  };
  const byId = new Map();
  const others = new WeakMap();
  for (const record of all) byId.set(record.id, read(record));
  const info = (record) => {
    const known = byId.get(record.id);
    if (known) return known;
    if (!others.has(record)) others.set(record, read(record));
    return others.get(record);
  };

  const ALL = new Set();
  for (const record of all) for (const word of info(record).words) ALL.add(word);
  const startsSome = remember((word) => [...ALL].some((x) => x.startsWith(word)));

  const serviceWords = all.flatMap((record) => words((record.services || '').replace(/;/g, ' ')));
  const namedServices = new Set([
    ...serviceWords.map(one),
    ...Object.entries(SAME).flatMap(([key, values]) => [key, ...values]).map(one),
    ...FOOD.map(one)
  ]);
  // Whole words a half-typed one can become.
  const WORDS = [...new Set([...serviceWords, ...Object.keys(SAME), ...MEAL, 'food', 'pantry'])].sort();
  const WORD_SET = new Set(WORDS);
  for (const word of NOT_A_SERVICE) {
    namedServices.delete(word);
    namedServices.delete(one(word));
  }
  const SERVICES = namedServices;

  const names = all.map((record) => String(record.name || ''));
  const nameWords = names.map((name) => words(name).join(' '));

  // ---- The typed text --------------------------------------------------------
  /** The typed text without the words that say when; "morning" stays where it begins a place's name. */
  const untimed = (typed, by = ' ') => {
    const cut = typed.replace(TIMES, by).replace(NOW_WORDS, by)
      .replace(DATE, (date) => (names.some((name) => name.includes(date)) ? date : by));
    return cut.replace(MORNING, (found, next, at, whole) => {
      const rest = whole.slice(0, at) + (next || '') + whole.slice(at + found.length);
      const inName = next && nameWords.some((name) => name.includes(`morning ${next.toLowerCase()}`));
      return inName || !/[a-z0-9]/.test(rest.toLowerCase()) ? found : by + (next || '');
    });
  };

  /** Whole phrases first, then a phrase whose last word is half typed: one step for matching, prices and hours. */
  const swap = remember((typed) => {
    let q = untimed(typed.toLowerCase().split('’').join("'"));
    for (const [phrase, to] of PHRASE_WHOLE) q = q.replace(phrase, to);
    for (const [phrase, to] of PHRASE_HALF) {
      if (phrase.test(q)) return q.replace(phrase, to);
    }
    return q;
  });

  /** What is typed, or, while its last word is still being typed, the text with each whole word it can become. */
  const ends = remember((typed) => {
    const q = swap(typed);
    const w = lastWord(q);
    if (!w || w.length < 3 || STOP.has(w) || WORD_SET.has(w) || WORD_SET.has(one(w))
      || (w.length === 3 && (ALL.has(w) || ALL.has(`${w}s`)))) return [q];
    const head = q.slice(0, q.length - w.length);
    const found = WORDS.filter((word) => word.startsWith(w)).map((word) => head + word);
    return found.length ? found : [q];
  });

  /** A service or sentence that says "free", names no price and names every typed service (`names_free`). */
  const namesFree = (record, q) => {
    const said = [...(record.services || '').split(';'), ...(record.description || '').split(/[.!?;]/)]
      .filter((part) => saysFreeWord(part) && !PRICE.test(part)).map((part) => words(part));
    if (!said.length) return false;
    return words(q).filter((w) => !STOP.has(w) && SERVICES.has(one(w)))
      .every((w) => kin(w).some((a) => said.some((part) => part.some((y) => y.startsWith(a)))));
  };

  /** Free for what was searched: the name, eligibility or a bare "Free" speaks for all, a service or sentence for what it names. */
  const saysFree = (record, q = '') => {
    if (info(record).sliding) return false;
    const parts = (record.services || '').split(';');
    if (saysFreeWord(`${record.name} ${record.eligibility || ''}`)
      || parts.some((part) => part.trim().toLowerCase() === 'free')) return true;
    const said = [...parts, ...(record.description || '').split(/[.!?]/)].filter(saysFreeWord).map((part) => words(part));
    if (!said.length) return false;
    const typed = [...new Set(words(q).filter(
      (w) => !STOP.has(w) && (HEALTH.has(w) || HEALTH.has(one(w)) || SERVICES.has(one(w)))
    ))];
    // Every typed service, not just one of them.
    return typed.every((w) => [one(w), ...same(w)].filter((v) => v !== 'health')
      .some((v) => said.some((part) => part.some((y) => y.startsWith(v)))));
  };

  // What a query asks of a record, worked out once per query (`plain`).
  const asked = remember((typed) => {
    const phone = /^[\d\s().+-]+$/.test(typed) && digits(typed).length >= 7 ? digits(typed).slice(-10) : null;
    const typedWords = words(swap(typed)).filter((w) => !/^\d{1,2}$/.test(w));
    let ws = typedWords.filter((w) => !STOP.has(w));
    if (!ws.length) ws = typedWords.filter((w) => SIX.has(w) && startsSome(w));
    return {
      phone,
      free: words(typed).includes('free'),
      ws,
      pet: ws.some((w) => PETS.has(w)),
      tries: ws.map((w) => [w, ...same(w)])
    };
  });

  const hit = (found, word) => {
    const stem = one(word);
    const bring = BRING.has(word) || BRING.has(stem);
    const set = bring ? found.notBringSet : found.set;
    if (WHOLE.has(stem) || WHOLE.has(word)) return set.has(word) || set.has(stem) || set.has(`${stem}s`);
    if (stem.length >= 2 && stem.length <= 3 && (ALL.has(stem) || ALL.has(`${stem}s`))) {
      return set.has(stem) || set.has(`${stem}s`);
    }
    return (bring ? found.notBring : found.words).some((x) => x.startsWith(stem));
  };

  /** How many of the typed words the record has; -1 when a rule leaves it out whatever it says. */
  const count = (record, typed) => {
    const q = asked(typed);
    const found = info(record);
    if (q.phone) return found.phone.includes(q.phone) ? 0 : -1;
    // It names a price, and nothing typed is said to be free there.
    if (q.free && found.priced && !ends(typed).some((e) => namesFree(record, e))) return -1;
    if (q.ws.length && found.petCare && !q.pet) return -1;
    let n = 0;
    for (const tries of q.tries) if (tries.some((word) => hit(found, word))) n += 1;
    return n;
  };
  const plain = (record, typed) => {
    const n = count(record, typed);
    return n >= 0 && n === (asked(typed).phone ? 0 : asked(typed).ws.length);
  };
  const candidates = (typed) => [...new Set([typed, ...ends(typed)])];

  /** "clinic nea", "food tonig": when no place has every word and the half-typed last one begins a filler, it is left out. */
  const unfilled = remember((typed) => {
    const w = lastWord(typed);
    const rest = typed.slice(0, typed.length - (w || '').length);
    if (!w || w.length < 2 || STOP.has(w) || !words(rest).length) return typed;
    if (![...STOP, ...LATER].some((filler) => filler.startsWith(w))) return typed;
    const tries = candidates(typed);
    return all.some((record) => tries.some((e) => plain(record, e))) ? typed : rest;
  });

  /** Whether the record has every typed word (`new`). A half-typed word finds what each word it can become finds. */
  const matches = (record, typed) => {
    const q = unfilled(typed);
    return candidates(q).some((e) => plain(record, e));
  };

  /** How many typed words the record has, for the closest matches (`new(r, q, True)`). */
  const partial = (record, typed) => Math.max(0, count(record, unfilled(typed)));

  /** The typed text asks for what is open at this minute (B3c's filter). */
  const openNow = (typed) => {
    const q = typed.toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
    return !THE_OPEN.test(q) && OPEN_NOW.test(q) && !ASKS_WHEN.test(q);
  };

  /** It names another time, which the search can't answer, so a line says so. */
  const otherTime = (typed) => {
    const q = typed.toLowerCase().split('’').join("'").split('|').join(' ').replace(NOW_WORDS, ' ');
    return untimed(q, '|').includes('|');
  };

  /** "Ask what it costs": only with "free" typed; a half-typed word counts as each word it can become. */
  const askCost = (record, typed) => {
    if (!words(typed).includes('free')) return false;
    const found = ends(typed).filter((e) => matches(record, e));
    return (found.length ? found : ends(typed)).some((e) => {
      const health = record.type === 'health' || words(e).some((w) => HEALTH.has(w) || HEALTH.has(one(w)));
      return health && !saysFree(record, e);
    });
  };

  // ---- A7b: a searched service reads its own hours ---------------------------
  const isService = (word) => SERVICES.has(one(word));
  const onlyFor = (segment) => bracketed(ONLY, segment).filter((x) => isService(x) && !['phone', 'referral'].includes(one(x)));
  const alsoFor = (segment) => bracketed(WITH, segment).filter((x) => isService(x) && !['phone', 'referral'].includes(one(x)));

  /**
   * The hours, cut at ";". A bracket that gives a service its own time is a
   * segment of its own on the same days: "Mon-Fri 8:30am-2:30pm (lunch at
   * 12pm)" reads as "Mon-Fri 8:30am-2:30pm" and "Mon-Fri lunch 12pm".
   */
  const segments = remember((hours) => {
    const out = [];
    for (const piece of String(hours || '').split(';').map((x) => x.trim()).filter(Boolean)) {
      AT.lastIndex = 0;
      const own = AT.exec(piece);
      AT.lastIndex = 0;
      if (own && isService(own[1].toLowerCase())) {
        out.push(piece.replace(AT, ''), `${piece.split(/[0-9]/)[0].trim()} ${own[1]} ${own[2]}`);
      } else {
        out.push(piece);
      }
    }
    return out;
  });

  const startsAs = (found, word) => kin(word).some((a) => found.some((l) => l.startsWith(a) || fold(l).startsWith(a)));
  /** The segment names the typed word. */
  const segmentNames = (segment, word) => startsAs([...label(segment), ...onlyFor(segment), ...alsoFor(segment)], word);
  /** The hours name this service somewhere (`named`). */
  const hoursName = (record, word) => segments(record.hours).some((segment) =>
    kin(word).some((a) => [...label(segment), ...onlyFor(segment), ...alsoFor(segment)].some((l) => l.startsWith(a))));
  /** The sentence names it (`names`). */
  const sentenceNames = (sentence, word) => startsAs(words(sentence), word);
  /** A segment that stands for the place itself: no name, or "Drop-in", "Walk-in", "Campus", "Office". */
  const isGeneral = (segment) => label(segment).every((l) => GENERAL.has(l)) && onlyFor(segment).length === 0;

  /**
   * One entry per typed service: { words, picks, named }. `picks` are the
   * numbers of the segments to read; none means only other services' hours
   * are listed. `named` is false when no segment names the service and the
   * ones that name no service at all were taken. An empty list when the
   * search narrows nothing here (`scoped`).
   */
  const scopedOf = (record, typed) => {
    const ws = words(swap(typed)).filter((w) => !STOP.has(w) && !NOT_TYPED.has(w));
    const segs = segments(record.hours);
    const entry = (e) => !/&|,|\band\b/.test(e) && ws.every((w) => startsAs(words(e), w));
    // Words that stand together in one of the place's services ("HIV Testing") are one service.
    const groups = ws.length > 1 && (record.services || '').split(';').some(entry) ? [ws] : ws.map((w) => [w]);
    const out = [];
    for (const group of groups) {
      const n = segs.map((segment) => group.filter((w) => segmentNames(segment, w)).length);
      const most = Math.max(0, ...n);
      let picks = segs.map((segment, i) => i).filter((i) => n[i] && n[i] === most);
      const named = picks.length > 0;
      if (named && record.type === 'food' && group.every((w) => kin(w) === FOOD || kin(w) === PANTRY)) {
        // On a food place "walk-in" is how you get the food.
        picks = segs.map((segment, i) => i).filter((i) => picks.includes(i) || sameList(label(segs[i]).slice(0, 2), ['walk', 'in']));
      }
      if (!named) {
        if (!group.some(isService)) continue;
        // Nothing names it: leave out the segments that name another service.
        picks = segs.map((segment, i) => i)
          .filter((i) => ![...label(segs[i]), ...onlyFor(segs[i])].some(isService));
      }
      out.push({ words: group, picks, named });
    }
    return out.some((group) => group.picks.length < segs.length) ? out : [];
  };
  const scopedKept = new Map();
  const scoped = (record, typed) => {
    const key = `${record.id}|${record.hours}|${typed}`;
    if (!scopedKept.has(key)) {
      if (scopedKept.size > 20000) scopedKept.clear();
      scopedKept.set(key, scopedOf(record, typed));
    }
    return scopedKept.get(key);
  };

  /** While the last word is half typed: each whole text it can become that finds the record. */
  const readingsOf = (record, typed) => ends(typed).filter((e) => matches(record, e));

  /**
   * The search as the page uses it. `rows` are the places the other filters
   * left, in the list's own order:
   *
   *   rows       the ones that match; with "free" typed, the ones to ask about the price last
   *   closest    true when no place has every word and these have the most of them
   *   askCost    ids whose card reads "Ask what it costs"
   *   otherTime  the text names a day or time the search can't filter by
   *   openNow    the text asks for what is open at this minute
   *   call911    'overdose' or 'emergency' when the line above the results applies
   */
  const run = (typedText, rows) => {
    const typed = String(typedText || '').trim().toLowerCase();
    const result = { rows, closest: false, askCost: new Set(), otherTime: false, openNow: false, call911: null };
    if (!typed) return result;
    result.otherTime = otherTime(typed);
    result.openNow = openNow(typed);
    const typedWords = words(typed);
    if (typedWords.some((w) => OVERDOSE.has(w))) result.call911 = 'overdose';
    else if (/\bemergency rooms?\b/.test(typed)) result.call911 = 'emergency';

    let found = rows.filter((record) => matches(record, typed));
    if (!found.length) {
      const scores = rows.map((record) => partial(record, typed));
      const most = Math.max(0, ...scores);
      found = most ? rows.filter((record, i) => scores[i] === most) : [];
      result.closest = found.length > 0;
    }
    if (typedWords.includes('free')) {
      for (const record of found) if (askCost(record, typed)) result.askCost.add(record.id);
      // The ones that say they are free first; the order inside each stays the list's own.
      found = [...found.filter((r) => !result.askCost.has(r.id)), ...found.filter((r) => result.askCost.has(r.id))];
    }
    result.rows = found;
    return result;
  };

  return {
    run, matches, partial, askCost, openNow, otherTime, saysFree, namesFree, swap, ends, untimed,
    segments, scoped, readingsOf, isService, isGeneral, hoursName, sentenceNames,
    isWord: (word) => WORD_SET.has(word) || WORD_SET.has(one(word)),
    ALL, SERVICES, WORDS, info
  };
};
