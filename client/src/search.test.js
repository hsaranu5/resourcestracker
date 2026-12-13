/**
 * A7: search finds ordinary words. The numbers are the study's, counted on
 * the live list this fixture froze (qa/scripts/search-words.py).
 */
import fs from 'fs';
import path from 'path';
import { createSearch, SAME, PHRASES, words } from './search';
import fixture from './__fixtures__/resources.live.json';

const search = createSearch(fixture);
const find = (q) => search.run(q, fixture);
const ids = (q) => find(q).rows.map((r) => r.id);
const sorted = (q) => ids(q).sort((a, b) => a - b);
const has = (q, ...wanted) => wanted.every((id) => ids(q).includes(id));
const sameAs = (a, b) => expect([a, ids(a)]).toEqual([a, ids(b)]);
const empty = (q) => { const f = find(q); return f.rows.length === 0 || f.closest; };
const letterByLetter = (text, from = 1) => Array.from({ length: text.length - from + 1 }, (_, i) => text.slice(0, from + i));
const today = (q) => fixture.filter((r) => [r.name, r.organization, r.services, r.description, r.zip_code, r.address]
  .filter(Boolean).join(' ').toLowerCase().includes(q)).map((r) => r.id);

describe('the study\'s table', () => {
  test.each([
    ["women's shelter", 11], ['dentist', 11], ['homeless shelter', 37], ['bathroom', 7], ['men shelter', 3],
    ['food stamps', 1], ['clothes', 20], ['lawyer', 2], ['food 64127', 3], ['olathe', 17], ['free food', 123],
    ['hope house', 1], ['food bank', 94], ['electric bill', 15], ['soup kitchen', 30], ['medicine', 10],
    ['place to sleep', 37], ['i need food', 123], ['free clinic', 32], ['free dentist', 11], ['urgent care', 33],
    ['where can i eat', 30], ['teen shelter', 6], ['kids', 28], ['eviction', 10], ['coat', 20], ['groceries', 94],
    ['shoes', 20], ['kansas city kansas', 37], ['food kck', 16], ['domestic abuse', 5], ['abused women', 5],
    ['drug rehab', 22], ['feed my kids', 5], ['dentists', 11], ['i am hungry', 123], ['id', 3], ['section 8', 4],
    ['doctor', 33], ['suicidal', 1], ['help with rent', 10], ['birth certificate', 4]
  ])('%s finds %i', (q, n) => {
    const found = find(q);
    expect(found.closest).toBe(false);
    expect(found.rows.length).toBe(n);
  });

  test('case and spaces around the text change nothing', () => {
    expect(ids('  Free Clinic ')).toEqual(ids('free clinic'));
    expect(find('').rows).toBe(fixture);
    expect(find('   ').rows.length).toBe(267);
  });
});

describe('who and where', () => {
  test('"women shelter" and "women\'s shelter" both include ids 48 and 55 to 58', () => {
    expect(has('women shelter', 48, 55, 56, 57, 58)).toBe(true);
    expect(has("women's shelter", 48, 55, 56, 57, 58)).toBe(true);
    expect(has('women’s shelter', 48, 55, 56, 57, 58)).toBe(true);
  });

  test('"homeless shelter" is "shelter", and includes ids 43, 44, 45, 47 and 160', () => {
    sameAs('homeless shelter', 'shelter');
    expect(has('homeless shelter', 43, 44, 45, 47, 160)).toBe(true);
  });

  test('"bathroom" finds the seven places with showers and none with toiletries alone', () => {
    expect(sorted('bathroom')).toEqual([1, 2, 3, 4, 20, 84, 233]);
    for (const q of ['restroom', 'toilet', 'bathrooms', 'restrooms']) sameAs(q, 'bathroom');
  });

  test('"mens" finds ids 44, 47 and 236 only, and "men shelter" nothing through "mental" or "women"', () => {
    expect(sorted('mens')).toEqual([44, 47, 236]);
    for (const r of find('men shelter').rows) {
      expect(words([r.name, r.organization, r.services, r.description, r.eligibility, r.hours].join(' '))
        .some((w) => w === 'men' || w === 'mens')).toBe(true);
    }
  });

  test('the two Kansas Cities', () => {
    for (const q of ['kansas city ks', 'kck', 'kcks', 'Kansas City Kansas']) sameAs(q, 'kansas city kansas');
    for (const r of find('kck').rows) {
      expect(r.state === 'KS' || /kck/i.test(JSON.stringify(r))).toBe(true);
    }
    expect(ids('kansas city mo').length).toBe(139);
    sameAs('kcmo', 'kansas city mo');
    expect(ids('kansas city').length).toBe(181);
  });

  test('"64127" alone finds every record today\'s rule finds', () => {
    const now = ids('64127');
    expect(today('64127').length).toBeGreaterThan(0);
    for (const id of today('64127')) expect(now).toContain(id);
  });

  test('a short number is ignored, a phone number is looked up in the phone field alone', () => {
    sameAs('food 2', 'food');
    expect(sorted('(816) 474-4599')).toEqual([43, 44, 60]);
    expect(sorted('816-474-4599')).toEqual([43, 44, 60]);
    expect(sorted('section 8')).toEqual([101, 238, 239, 251]);
  });

  test('fillers alone show the full list, "homeless" alone is searched, and nonsense finds nothing', () => {
    expect(ids('for the').length).toBe(267);
    expect(ids('homeless').length).toBe(15);
    sameAs('homeless tonight', 'homeless');
    expect(ids('tonight').length).toBe(267);
    expect(find('zzzz')).toMatchObject({ rows: [], closest: false });
  });

  test('sentences find what their one real word finds', () => {
    for (const [a, b] of [['i am hungry', 'hungry'], ['im hungry', 'hungry'], ["i'm hungry", 'hungry'],
      ['we need food', 'food'], ['looking for food', 'food'], ['where is the nearest shelter', 'shelter'],
      ['i am homeless', 'homeless'], ['dentists', 'dentist'], ['doctors', 'doctor'], ['lawyers', 'lawyer'],
      ['evictions', 'eviction']]) sameAs(a, b);
  });
});

describe('same-meaning words', () => {
  test('pantry, grocery and food bank are one thing; so are lunches and lunch, medical and clinic', () => {
    for (const q of ['grocery', 'groceries', 'food pantry', 'food pantries', 'food bank', 'food banks']) sameAs(q, 'pantry');
    sameAs('lunches', 'lunch');
    sameAs('medical', 'clinic');
    expect(ids('food bank 64127').length).toBeGreaterThan(0);
  });

  test('"pants" finds what "clothes" finds, never a pantry', () => {
    sameAs('pants', 'clothes');
  });

  test('clinics: primary care is in, medical equipment and the vet are not', () => {
    for (const q of ['clinic', 'urgent care', 'walk in clinic']) {
      expect(has(q, 155, 35)).toBe(true);
      expect(ids(q)).not.toContain(31);
    }
    expect(ids('medical equipment')).toContain(31);
    for (const q of ['clinic', 'doctor', 'urgent care', 'free clinic']) expect(has(q, 28, 40, 41, 145, 151, 156)).toBe(true);
    for (const id of [59, 71, 2, 95]) expect(ids('doctor')).not.toContain(id);
    for (const q of ['pet', 'dog food', 'vet']) expect(ids(q)).toContain(102);
    for (const q of ['dentist', 'free dentist', 'urgent care']) expect(ids(q)).not.toContain(102);
  });

  test('papers are never looked for in what a place asks you to bring', () => {
    for (const q of ['id', 'photo id', 'lost id', 'id card', 'social security card']) expect([q, sorted(q)]).toEqual([q, [91, 92, 93]]);
    expect(sorted('birth certificate')).toEqual([91, 92, 93, 253]);
  });

  test('distress words', () => {
    for (const q of ['suicidal', 'kill myself', 'want to die']) expect(ids(q)).toContain(59);
    expect(ids('raped')).toEqual([65]);
    expect(has('abuser', 55, 56, 57, 58)).toBe(true);
    for (const q of ['panic attack', 'anxiety', 'depressed']) expect(has(q, 59, 61)).toBe(true);
    for (const q of ['domestic abuse', 'abused women', 'domestic violence']) expect([q, sorted(q)]).toEqual([q, [55, 56, 57, 58, 62]]);
  });

  test('everyday words for a bill, a coat, a tooth and nowhere to go', () => {
    sameAs('toothache', 'dentist');
    for (const q of ['electricity', 'light bill', 'power bill', 'gas bill']) sameAs(q, 'electric bill');
    sameAs('winter coat', 'coat');
    sameAs('nowhere to go', 'shelter');
    sameAs('emergency room', 'clinic');
    for (const q of ['soup kitchen', 'place to sleep', 'medicine', 'electric bill', 'i need food']) expect(ids(q).length).toBeGreaterThan(0);
  });
});

describe('the 911 lines', () => {
  test('an overdose word shows "If someone won\'t wake up", and finds what "overdose" finds', () => {
    expect(ids('overdose')).toContain(59);
    for (const q of ['overdose', 'overdosed', 'overdosing', 'narcan', 'naloxone']) {
      expect([q, find(q).call911]).toEqual([q, 'overdose']);
    }
    sameAs('narcan', 'overdose');
    sameAs('overdosing', 'overdose');
  });

  test('"emergency room" lists the clinics under its own line, and nothing else shows one', () => {
    expect(find('emergency room').call911).toBe('emergency');
    for (const q of ['clinic', 'emergency', 'food', 'suicidal', 'overdo', 'room']) expect([q, find(q).call911]).toEqual([q, null]);
  });
});

describe('"free"', () => {
  const asks = (q) => find(q).rows.filter((r) => find(q).askCost.has(r.id)).map((r) => r.id);
  const first = (q) => find(q).rows.filter((r) => !find(q).askCost.has(r.id)).map((r) => r.id);
  const inOrder = (q) => expect(ids(q)).toEqual(fixture.filter((r) => ids(q).includes(r.id)).map((r) => r.id));

  test('"free clinic" leaves La Clinica out, starts with the six that say so, and the other twenty-six say to ask', () => {
    expect(ids('clinic')).toContain(30);
    expect(ids('free clinic')).not.toContain(30);
    expect(ids('free clinic').slice(0, 6)).toEqual(first('free clinic'));
    expect(first('free clinic').slice().sort((a, b) => a - b)).toEqual([21, 24, 25, 26, 39, 42]);
    expect(asks('free clinic').length).toBe(26);
    expect(asks('free clinic')).toEqual(expect.arrayContaining([1, 20]));
    expect(ids('free clinic').slice(6)).toEqual(asks('free clinic'));
  });

  test('without "free" no card says to ask, and the order is the list\'s own', () => {
    for (const q of ['clinic', 'dentist', 'food', 'free food bank']) {
      if (!q.includes('free')) expect(find(q).askCost.size).toBe(0);
    }
    inOrder('clinic');
    inOrder('dentist');
  });

  test('"free dentist" starts with id 31 alone; plurals and half-typed words give the same order and lines', () => {
    expect(first('free dentist')).toEqual([31]);
    expect(asks('free dentist').length).toBe(10);
    expect(asks('free dentist')).toContain(21);
    for (const [a, b] of [['free dentists', 'free dentist'], ['free denti', 'free dentist'], ['free toothache', 'free dentist'],
      ['free clinics', 'free clinic'], ['free urgent care', 'free clinic'], ['free urgent ca', 'free clinic']]) {
      expect([a, ids(a), asks(a)]).toEqual([a, ids(b), asks(b)]);
    }
  });

  test('with two services typed, each must be said to be free', () => {
    for (const q of ['free clinic dentist', 'free dentist clinic']) {
      expect(ids(q).length).toBe(8);
      expect(asks(q).length).toBe(8);
      expect(asks(q)).toContain(21);
    }
    expect(ids('free clinic housing')).toEqual([21]);
    expect(asks('free clinic housing')).toEqual([21]);
    expect(find('free housing').askCost.has(21)).toBe(false);
  });

  test('a free service beside a paid one', () => {
    const blank = Object.fromEntries(Object.keys(fixture[0]).map((key) => [key, '']));
    const a = { ...blank, id: 9001, type: 'community', services: 'Free Food Pantry;Medical', description: 'Medical visits have a $35 copay.' };
    const b = { ...blank, id: 9002, type: 'community', services: 'Food Pantry;Free Medical', description: 'Grocery boxes cost $5.' };
    const both = createSearch([...fixture, a, b]);
    const found = (q, r) => both.matches(r, q);
    for (const q of ['free', 'free food', 'free groceries', 'food', 'clinic']) expect([q, found(q, a)]).toEqual([q, true]);
    expect(found('free clinic', a)).toBe(false);
    for (const q of ['free', 'free clinic']) expect([q, found(q, b)]).toEqual([q, true]);
    expect(found('free food', b)).toBe(false);
  });
});

describe('words that say when', () => {
  const NOWS = 'now|right now|open now|opens now|rn|asap|right away|immediately|at the moment|this minute|open|that is open|thats open|that\'s open|which is open|still open|currently open'.split('|');
  const OTHERS = ('on sunday|on sundays|sunday|sunday morning|sunday night|on sunday morning|this sunday|next sunday|every sunday|sat|on sat|sun|mon|tues|weds|thurs|fri|1st saturday|every 2nd tuesday|monday at 5pm|next week|this week|all week|every day|everyday|daily|weekdays|on weekdays|on weekends|on the weekend|this weekend|today|for today|later today|open today|tonight|tonite|for tonight|tomorrow|tomorrow morning|tmrw|tomorow|later|soon|at night|night|nights|overnight|late night|late at night|all night|all day|in the morning|early morning|morning|mornings|this morning|in the afternoon|afternoon|this evening|evenings|after 5|after 5pm|after work|before noon|at noon|at 5 pm|at 5pm|by 6|until 8|till 8|past 5|5pm to 9pm|24 hours|24 hrs|24/7|24 7|open late|open early|open on sunday|open sundays|open tomorrow|until late|christmas|on christmas|christmas day|thanksgiving|new years|holidays|on holidays|open on holidays|december 24|on dec 24|on 12/24|end of the month|next month').split('|');
  const BASES = ['food', 'shelter', 'clinic', 'food pantry', 'free food', 'shower'];

  test('the matcher gives "food open now" the places of "food", and "open now" the full list', () => {
    sameAs('food open now', 'food');
    expect(ids('food').length).toBe(123);
    expect(ids('open now').length).toBe(267);
  });

  test('which texts ask for what is open now', () => {
    for (const q of ['food now', 'food open now', 'food right now', 'shelter asap', 'open', 'food open', "what's open", 'shelter currently open']) {
      expect([q, find(q).openNow]).toEqual([q, true]);
    }
    for (const q of ['the open table', 'food open today', 'when is food open', 'what time does hope faith open', 'food']) {
      expect([q, find(q).openNow]).toEqual([q, false]);
    }
    expect(ids('the open table')).toEqual([140]);
  });

  test('another time finds the places of "food" under the line that says it is not filtered', () => {
    for (const q of ['food sunday', 'food on sunday', 'sunday food', 'food tomorrow', 'food next week', 'food after 5pm', 'food open late', 'food 12/24', 'food 24/7']) {
      expect([q, ids(q).length, find(q).otherTime]).toEqual([q, 123, true]);
    }
    for (const q of ['food', 'food now', 'food open now', 'food hours', 'morning star', 'project 10/20']) {
      expect([q, find(q).otherTime]).toEqual([q, false]);
    }
    expect(ids('morning star')).toEqual([134]);
  });

  test('17 ways of saying now and 96 of another time, behind six searches: the same places, and one reading each', () => {
    expect([NOWS.length, OTHERS.length]).toEqual([17, 96]);
    for (const base of BASES) {
      const plain = ids(base);
      for (const said of NOWS) {
        const found = find(`${base} ${said}`);
        expect([`${base} ${said}`, found.rows.map((r) => r.id), found.openNow, found.otherTime]).toEqual([`${base} ${said}`, plain, true, false]);
      }
      for (const said of OTHERS) {
        const found = find(`${base} ${said}`);
        expect([`${base} ${said}`, found.rows.map((r) => r.id), found.openNow, found.otherTime]).toEqual([`${base} ${said}`, plain, false, true]);
      }
    }
  });

  test('no record\'s name, service, address or city loses a word to the rule', () => {
    for (const r of fixture) {
      const name = r.name.toLowerCase();
      expect([r.id, words(search.untimed(name))]).toEqual([r.id, words(name)]);
      expect([r.id, search.matches(r, name)]).toEqual([r.id, true]);
      expect([r.name, search.openNow(r.name) || search.otherTime(r.name)]).toEqual([r.name, false]);
      for (const field of ['services', 'address', 'city', 'type']) {
        for (const w of words(r[field] || '')) expect([w, search.untimed(w).trim()]).toEqual([w, w]);
      }
    }
  });
});

describe('while typing', () => {
  test('every key of the same-meaning list, "food" and "shelter", letter by letter, never show the empty state', () => {
    const blank = [...Object.keys(SAME), 'food', 'shelter', 'groceries', 'dentists'].flatMap((key) => letterByLetter(key)).filter(empty);
    expect(blank).toEqual([]);
  });

  test('a half-typed word finds what the finished one finds', () => {
    for (const [a, b] of [['denti', 'dentist'], ['clini', 'clinic'], ['laund', 'laundry'], ['food pant', 'pantry'],
      ['food ba', 'pantry'], ['urgent ca', 'clinic'], ['soup kit', 'meal']]) sameAs(a, b);
  });

  test('every phrase of the swap list, typed on from the second letter of its last word, finds a place', () => {
    const blank = PHRASES.map(([phrase]) => phrase).filter((phrase) => phrase.includes(' '))
      .flatMap((phrase) => letterByLetter(phrase, phrase.lastIndexOf(' ') + 3)).filter(empty);
    expect(blank).toEqual([]);
  });

  test('a filler after a search, letter by letter, never shows "No place matches every word"', () => {
    const bad = [];
    for (const base of ['food', 'clinic', 'shelter']) {
      for (const filler of ['tonight', 'near me', 'nearest', 'please', 'somewhere', 'open now', 'closest']) {
        for (const typed of letterByLetter(filler)) if (empty(`${base} ${typed}`)) bad.push(`${base} ${typed}`);
      }
    }
    expect(bad).toEqual([]);
  });

  test('the everyday phrases, letter by letter, never show the empty state', () => {
    const blank = ['toothache', 'electricity', 'light bill', 'power bill', 'gas bill', 'winter coat', 'nowhere to go', 'narcan', 'overdosing', 'emergency room']
      .flatMap((q) => letterByLetter(q)).filter((q) => find(q).rows.length === 0);
    expect(blank).toEqual([]);
  });
});

describe('closest matches', () => {
  test('"tooth pain" shows the 11 dentists under the sentence, "food blorple" the places of "food"', () => {
    expect(find('tooth pain').closest).toBe(true);
    expect(ids('tooth pain')).toEqual(ids('dentist'));
    expect(find('food blorple').closest).toBe(true);
    expect(ids('food blorple')).toEqual(ids('food'));
    expect(find('food').closest).toBe(false);
  });

  test('they are looked for among the places the other filters left', () => {
    const shelters = fixture.filter((r) => r.type === 'shelter');
    const found = search.run('tooth pain', shelters);
    expect(found.rows.every((r) => r.type === 'shelter')).toBe(true);
  });
});

describe('old phones', () => {
  test('no pattern in the source uses lookbehind', () => {
    const files = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
      if (entry.isDirectory()) walk(path.join(dir, entry.name));
      else if (/\.js$/.test(entry.name) && !/\.test\.js$/.test(entry.name)) files.push(path.join(dir, entry.name));
    });
    walk(__dirname);
    expect(files.length).toBeGreaterThan(20);
    const bad = files.filter((file) => /\(\?<[!=]/.test(fs.readFileSync(file, 'utf8')));
    expect(bad).toEqual([]);
  });
});
