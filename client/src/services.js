/**
 * The words that name a service ("pantry", "dental", "laundry"), so a sentence
 * such as "Water assistance by appointment" can be told from one that speaks
 * for the whole place ("Call for an appointment").
 *
 * The vocabulary is the records' own: every word of every `services` field,
 * learned when the list loads, less the words that say who or how rather than
 * what. A record's own services always count for its own text.
 */

export const words = (text) =>
  (text || '').toLowerCase().replace(/['’]s\b/g, 's').match(/[a-z0-9]+/g) || [];

/** A word without its plural ending: "pantries" -> "pantry", "lunches" -> "lunch", "showers" -> "shower". */
export const singular = (word) => {
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/(ch|sh|x|ss)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith('s') && word.length > 3) return word.slice(0, -1);
  return word;
};

// Words found in `services` fields that say who a service is for or how it is
// given, not what it is.
const NOT_A_SERVICE = new Set((
  'women woman womens domestic violence kid kids child youth teen teens vet vets veteran veterans senior family ' +
  'student public free low cost sliding scale help center care services support assistance basic needs use case ' +
  'management day drop in run items supplies group groups access emergency mobile search rapid hotline shelter ' +
  'health hep c hot appointment call phone referral website'
).split(' ').reduce((all, w) => all.concat(w, singular(w)), []));

const BASE = ['food', 'pantry', 'grocery', 'grocer', 'meal', 'breakfast', 'lunch', 'dinner'];

const vocabulary = new Set(BASE);

const serviceWordsOf = (resource) =>
  words((resource.services || '').replace(/;/g, ' ')).map(singular).filter((w) => !NOT_A_SERVICE.has(w));

/** Add the service words of a loaded list to the vocabulary. */
export const learnServices = (resources) => {
  for (const r of resources || []) {
    for (const w of serviceWordsOf(r)) vocabulary.add(w);
  }
};

/** Whether a word (in any number) names a service. */
export const isServiceWord = (word) => {
  const w = singular(word);
  return vocabulary.has(w) && !NOT_A_SERVICE.has(w);
};

/** The services a sentence names: from the vocabulary, or from the record's own list. */
export const servicesNamed = (sentence, resource) => {
  const own = resource ? new Set(serviceWordsOf(resource)) : null;
  return [...new Set(words(sentence).map(singular).filter((w) => isServiceWord(w) || (own && own.has(w))))];
};
