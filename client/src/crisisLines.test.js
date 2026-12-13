/**
 * The crisis lines bundled with the page (B1b): on screen before the list
 * has loaded, replaced by the server's records when they arrive, and the
 * only ones shown when it never does.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import bundled from './crisisLines.json';
import fixture from './__fixtures__/resources.live.json';
import records from './__fixtures__/crisisRecords.json';
import { compareCrisis } from '../../scripts/check-crisis';
import {
  crisisLines, featuredLines, groupedLines, crisisLabel, printedLines, smsHref, textAction, PRINTED_LINES, GROUPS, OTHER_GROUP
} from './crisis';
import { learnServices } from './lib';
import ResourceList from './components/ResourceList';
import TakeawayView from './components/TakeawayView';
import ResourceDetail from './components/ResourceDetail';
import { isPhone } from './device';
import CrisisStrip from './components/CrisisStrip';

jest.mock('./usage', () => ({ track: jest.fn(), startUsage: () => {} }));
const { track } = require('./usage');

beforeAll(() => learnServices(fixture));
const byId = (id) => fixture.find((r) => r.id === id);

const links = (container) => [...container.querySelectorAll('.crisis-row a.crisis-line')];

describe('the bundled crisis lines', () => {
  test('22 lines, each with a name; three carry a short name: 988, 211 and the homeless hotline', () => {
    expect(bundled.length).toBe(22);
    for (const line of bundled) expect(line.name).toBeTruthy();
    expect(new Set(bundled.map((l) => l.name)).size).toBe(22);
    expect(bundled.filter((l) => l.short).map((l) => [l.phone, l.short])).toEqual([
      ['988', 'Suicide, crisis'], ['211', 'Any help'], ['(816) 474-4599', 'Homeless hotline']
    ]);
  });

  test('with no list yet the strip shows the bundled numbers, each with its short name inside the link', () => {
    const { container } = render(<CrisisStrip resources={[]} />);
    expect(links(container).map((a) => [a.getAttribute('href'), a.textContent])).toEqual([
      ['tel:988', '988Suicide, crisis'], ['tel:211', '211Any help'], ['tel:8164744599', '(816) 474-4599Homeless hotline']
    ]);
    expect(container.querySelector('.crisis-more').textContent).toBe('19 more');
    expect(container.querySelector('section').getAttribute('aria-label')).toBe('Crisis lines');
  });

  test("each link's accessible name starts with the words on screen and holds the line's full name", () => {
    const { container } = render(<CrisisStrip resources={fixture} />);
    expect(links(container).map((a) => a.getAttribute('aria-label'))).toEqual([
      '988, Suicide, crisis: 988 Suicide & Crisis Lifeline',
      '211, Any help: United Way 211',
      '(816) 474-4599, Homeless hotline: Hotline for the Homeless'
    ]);
    for (const a of links(container)) {
      const [number, name] = [a.querySelector('strong').textContent, a.querySelector('.crisis-name').textContent];
      expect(a.getAttribute('aria-label').startsWith(`${number}, ${name}`)).toBe(true);
    }
  });

  test("the server's records replace the bundled ones when they arrive", () => {
    const changed = fixture.map((r) => (r.name === 'United Way 211' ? { ...r, phone: '(816) 555-0100' } : r));
    const lines = crisisLines(changed);
    expect(lines.length).toBe(22);
    expect(lines.find((l) => l.name === 'United Way 211').phone).toBe('(816) 555-0100');
    // The short name follows the record by its name.
    expect(lines.find((l) => l.name === 'United Way 211').short).toBe('Any help');
    expect(lines.every((l) => l.id != null)).toBe(true);
    const { container } = render(<CrisisStrip resources={changed} />);
    expect(links(container).map((a) => a.getAttribute('href'))).toContain('tel:8165550100');
  });

  test('a list with no crisis record in it leaves the bundled numbers on screen', () => {
    const none = fixture.filter((r) => r.type !== 'crisis');
    expect(crisisLines(none).map((l) => l.name)).toEqual(bundled.map((l) => l.name));
    expect(crisisLines(undefined).length).toBe(22);
  });

  test('a featured line the file has no short name for shows its number alone, named in full for a screen reader', () => {
    const line = { name: 'New Line', phone: '(816) 555-0199' };
    expect(crisisLabel(line)).toBe('(816) 555-0199: New Line');
    expect(featuredLines([line, { name: 'No number', phone: '' }]).map((l) => l.name)).toEqual(['New Line']);
  });
});

// B1f: the same three numbers stand in the HTML page itself, for the second
// before the script runs and for the visitor whose browser never runs it.
describe('the crisis numbers in index.html', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const page = new DOMParser().parseFromString(html, 'text/html');
  const anchors = [...page.querySelectorAll('#root a')];

  test('are the three featured lines of crisisLines.json: same number, same link, same short name', () => {
    const featured = featuredLines(bundled);
    expect(anchors.map((a) => [a.getAttribute('href'), a.querySelector('strong').textContent, a.querySelector('.crisis-name').textContent]))
      .toEqual(featured.map((l) => [`tel:${l.phone.replace(/\D/g, '')}`, l.phone, l.short]));
    expect(anchors.length).toBe(3);
  });

  test('stand in a section named "Crisis lines", each link at least 44 px tall by its own inline style', () => {
    const section = page.querySelector('#root section');
    expect(section.getAttribute('aria-label')).toBe('Crisis lines');
    expect(section.textContent).toContain('Crisis lines');
    for (const a of anchors) expect(a.getAttribute('style')).toContain('min-height:44px');
    // What holds the layout is hidden from a screen reader and can't be focused.
    for (const filler of page.querySelectorAll('#root [style*="visibility:hidden"]')) {
      expect(filler.getAttribute('aria-hidden')).toBe('true');
    }
  });

  test('with JavaScript off the page says so and gives 211', () => {
    expect(page.querySelector('#root noscript').textContent.replace(/\s+/g, ' ').trim())
      .toContain('This page needs JavaScript to show the list. For help finding food or shelter, call 211.');
  });

  test('the head script asks for the list itself, with a guard for old browsers, and never on /admin', () => {
    const script = [...page.querySelectorAll('head script')].map((el) => el.textContent).join('\n');
    expect(script).toContain("window.firstList = fetch('/api/resources')");
    expect(script).toContain('!window.fetch');
    expect(script).toMatch(/\/\^\\\/admin\(\\\/\|\$\)\/\.test\(location\.pathname\)[\s\S]*return;[\s\S]*window\.firstList/);
    expect(html).not.toMatch(/rel="preload"[^>]*api\/resources/);
  });
});

// B1g: Safe Place has no number to call. It is reached by a text message, and
// every place it shows says what to send.
describe('Safe Place, the line reached by text', () => {
  const SMS = 'sms:44357?&body=SAFE%20';

  test('the link opens a message to 44357 that starts "SAFE ", ready for the ZIP', () => {
    expect(byId(73).phone).toBe('');
    expect(smsHref({ to: '44357', body: 'SAFE ' })).toBe(SMS);
    expect(smsHref({ to: '988' })).toBe('sms:988');
    expect(textAction(byId(73))).toEqual({
      href: SMS,
      label: 'Text SAFE and your ZIP to 44357',
      how: 'Text SAFE and your location (city, state, or ZIP) to 4HELP (44357)'
    });
    // Only a crisis record the file knows a text number for.
    expect(textAction(byId(55))).toBeNull();
    expect(textAction({ ...byId(73), type: 'youth' })).toBeNull();
  });

  test('the opened crisis list has its row, with what to send, as a link that opens the message', () => {
    for (const resources of [fixture, []]) {
      const { container, unmount } = render(<CrisisStrip resources={resources} />);
      fireEvent.click(container.querySelector('.crisis-more'));
      const rows = [...container.querySelectorAll('.crisis-all li')];
      expect(rows.length).toBe(22);
      const row = rows.find((li) => li.textContent.includes('Safe Place'));
      for (const word of ['SAFE', '4HELP', '44357', '24/7']) expect(row.textContent).toContain(word);
      expect(row.querySelector('a').getAttribute('href')).toBe(SMS);
      unmount();
    }
  });

  test('its card has the text link as its action, with the whole instruction, and no address line', () => {
    track.mockClear();
    const { container } = render(
      <ResourceList resources={[byId(73)]} onSelectResource={() => {}} onShowDetail={() => {}} showDistance={false} />
    );
    const link = container.querySelector('.card-actions a');
    expect(link.getAttribute('href')).toBe(SMS);
    expect(link.textContent).toContain('SAFE');
    expect(link.textContent).toContain('ZIP');
    expect(link.textContent.trim()).toBe('Text SAFE and your ZIP to 44357');
    expect(container.querySelector('.address')).toBeNull();
    expect(container.textContent).not.toContain('Text 4HELPText');
    expect(container.querySelectorAll('.card-actions a').length).toBe(1);
    fireEvent.click(link);
    expect(track).toHaveBeenCalledWith('call', { label: '73' });
  });

  test('the other cards without a findable address keep their line', () => {
    const { container } = render(
      <ResourceList resources={[byId(55)]} onSelectResource={() => {}} onShowDetail={() => {}} showDistance={false} />
    );
    expect(container.querySelector('.address').textContent).toContain('Confidential - call hotline');
    expect(container.querySelector('.card-actions a[href^="sms:"]')).toBeNull();
    const withLine = fixture.filter((r) => r.address === 'Call for location');
    expect(withLine.length).toBe(21);
    for (const r of withLine) expect(textAction(r)).toBeNull();
  });
});

describe('the six crisis lines on every printout', () => {
  const names = (lines) => lines.map((l) => l.name);
  const SIX = [
    '988 Suicide & Crisis Lifeline', 'United Way 211', 'Hotline for the Homeless',
    'Domestic Violence Hotline (KC)', 'Safe Place (Text 4HELP)', 'Johnson County Street Outreach'
  ];

  test('are chosen by name, from the server\'s list and from the bundled one alike', () => {
    expect(PRINTED_LINES.length).toBe(6);
    expect(names(printedLines(crisisLines(fixture)))).toEqual(SIX);
    expect(names(printedLines(crisisLines([])))).toEqual(SIX);
  });

  test('one that is missing gives its place to the next line in the list', () => {
    const without = fixture.filter((r) => r.name !== 'Domestic Violence Hotline (KC)');
    const printed = names(printedLines(crisisLines(without)));
    expect(printed.length).toBe(6);
    expect(printed.slice(0, 5)).toEqual(SIX.filter((n) => n !== 'Domestic Violence Hotline (KC)'));
    const next = crisisLines(without).find((l) => !SIX.includes(l.name)).name;
    expect(printed[5]).toBe(next);
  });

  test('the printed takeaway holds the six, and Safe Place with what to send', () => {
    const { container } = render(
      <TakeawayView resources={[byId(35)]} crisisLines={crisisLines(fixture)} origin={{ kind: 'skipped' }} onBack={() => {}} ticked />
    );
    const rows = [...container.querySelectorAll('.takeaway-footer li')].map((li) => li.textContent);
    expect(rows.length).toBe(6);
    SIX.forEach((name, i) => expect(rows[i]).toContain(name));
    for (const word of ['SAFE', '4HELP', '44357']) expect(rows[4]).toContain(word);
    expect(rows[3]).toContain('(816) 468-5463');
  });
});

// B1e: opened, the list is 22 rows; the 19 that aren't featured stand under headings.
describe('the opened crisis list in groups', () => {
  const opened = (resources) => {
    const { container } = render(<CrisisStrip resources={resources} />);
    fireEvent.click(container.querySelector('.crisis-more'));
    const all = container.querySelector('.crisis-all');
    // [heading or null, [names]] for each list, in the order on screen.
    return [...all.querySelectorAll('ul')].map((ul) => [
      ul.previousElementSibling && ul.previousElementSibling.tagName === 'H3' ? ul.previousElementSibling.textContent : null,
      [...ul.querySelectorAll('li .crisis-all-name')].map((n) => n.firstChild.textContent)
    ]);
  };

  test('the three featured lines, then seven headings, each with its lines: 22 in all and none twice', () => {
    const lists = opened(fixture);
    expect(lists[0]).toEqual([null, ['988 Suicide & Crisis Lifeline', 'United Way 211', 'Hotline for the Homeless']]);
    expect(lists.slice(1)).toEqual([
      ['Violence and abuse', [
        'Domestic Violence Hotline (KC)', 'Hope House', 'Newhouse', 'Rose Brooks Center', 'Synergy Services',
        'Rape / Sexual Abuse Hotline', 'National Human Trafficking Hotline'
      ]],
      ['Mental health', ['Mental Health Crisis Line']],
      ['Young people', ['Safe Place (Text 4HELP)', 'National Runaway Safeline', "Children's Center Hotline", 'The Trevor Project']],
      ['LGBTQ+', ['LGBT+ National Hotline', 'Transgender Helpline']],
      ['Alcohol and drugs', ['First Call (Substance Abuse)', 'Alcoholics Anonymous', 'Narcotics Anonymous']],
      ['A place to sleep', ['Johnson County Street Outreach']],
      ['Food help', ['Harvesters SNAP Assistance']]
    ]);
    const names = lists.flatMap(([, list]) => list);
    expect(names.length).toBe(22);
    expect(new Set(names).size).toBe(22);
    // The bundled copy alone gives the same list.
    expect(opened([])).toEqual(lists);
  });

  test('a crisis record the file does not know goes last, under "More lines"', () => {
    const made = { ...byId(61), id: 9001, name: 'Made-up Warm Line', phone: '(816) 555-0142', hours: '24/7' };
    const lists = opened([...fixture, made]);
    expect(lists.length).toBe(9);
    expect(lists[8]).toEqual([OTHER_GROUP, ['Made-up Warm Line']]);
    expect(lists.flatMap(([, list]) => list).length).toBe(23);
  });

  test('every bundled line that is not featured names one of the seven groups', () => {
    for (const line of bundled) {
      if (line.short) expect(line.group).toBeUndefined();
      else expect(GROUPS).toContain(line.group);
    }
    const lines = crisisLines([]);
    expect(groupedLines(lines, featuredLines(lines)).map((g) => g.heading)).toEqual(GROUPS);
  });
});

// B1h: four lines also take texts and online chats.
describe('text and chat with the crisis lines', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
  const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
  const as = (ua) => jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(ua);
  afterEach(() => jest.restoreAllMocks());

  const FOUR = {
    '988 Suicide & Crisis Lifeline': ['Text 988', 'sms:988', 'https://chat.988lifeline.org/'],
    'The Trevor Project': ['Text START to 678-678', 'sms:678678?&body=START', 'https://www.thetrevorproject.org/get-help/'],
    'National Human Trafficking Hotline': ['Text 233733', 'sms:233733', 'https://humantraffickinghotline.org/en/contact'],
    'National Runaway Safeline': ['Text 1-800-786-2929', 'sms:18007862929', 'https://www.1800runaway.org/youth-teens/get-help']
  };

  const openedRows = (resources = fixture) => {
    const { container } = render(<CrisisStrip resources={resources} />);
    fireEvent.click(container.querySelector('.crisis-more'));
    return { container, rows: [...container.querySelectorAll('.crisis-all li')] };
  };
  const nameOf = (li) => li.querySelector('.crisis-all-name').firstChild.textContent;

  test('isPhone() reads the browser: a phone is a phone, a library computer and a tablet are not', () => {
    as(IPHONE); expect(isPhone()).toBe(true);
    as(DESKTOP); expect(isPhone()).toBe(false);
    as('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'); expect(isPhone()).toBe(true);
    as('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15'); expect(isPhone()).toBe(false);
  });

  test('on a phone exactly four lines in the opened list have a text link and a chat link', () => {
    as(IPHONE);
    const { rows } = openedRows();
    const both = rows.filter((li) => li.querySelector('a[href^="sms:"]') && li.querySelector('a[href^="https://"]'));
    expect(both.map(nameOf).sort()).toEqual(Object.keys(FOUR).sort());
    for (const li of both) {
      const [label, sms, chat] = FOUR[nameOf(li)];
      const text = li.querySelector('.reach a[href^="sms:"]');
      expect([text.textContent.trim(), text.getAttribute('href')]).toEqual([label, sms]);
      const link = li.querySelector('.reach a[href^="https://"]');
      expect([link.textContent.trim(), link.getAttribute('href')]).toEqual(['Chat online', chat]);
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      // The call link is still there, first.
      expect(li.querySelector('a').getAttribute('href')).toMatch(/^tel:/);
    }
    // The bundled copy alone says the same.
    expect(openedRows([]).rows.filter((li) => li.querySelector('.reach a[href^="sms:"]')).length).toBe(4);
  });

  test('on a computer the same four show the text words without a link, and keep the chat link', () => {
    as(DESKTOP);
    const { rows } = openedRows();
    const four = rows.filter((li) => li.querySelector('.reach'));
    expect(four.map(nameOf).sort()).toEqual(Object.keys(FOUR).sort());
    for (const li of four) {
      const [label, , chat] = FOUR[nameOf(li)];
      expect(li.querySelector('.reach a[href^="sms:"]')).toBeNull();
      expect(li.querySelector('.reach .reach-words').textContent).toBe(label);
      expect(li.querySelector('.reach a').getAttribute('href')).toBe(chat);
    }
  });

  test('the opened list starts with one sentence that links 988\'s chat', () => {
    as(DESKTOP);
    const { container } = openedRows();
    const note = container.querySelector('.crisis-all').firstElementChild;
    expect(note.textContent).toBe('No phone service? 988 also has an online chat.');
    expect(note.querySelector('a').getAttribute('href')).toBe('https://chat.988lifeline.org/');
    expect(note.querySelector('a').getAttribute('rel')).toBe('noopener noreferrer');
  });

  test('both links record a call with the line\'s id', () => {
    as(IPHONE);
    track.mockClear();
    const { rows } = openedRows();
    const lifeline = rows.find((li) => nameOf(li) === '988 Suicide & Crisis Lifeline');
    fireEvent.click(lifeline.querySelector('.reach a[href^="sms:"]'));
    fireEvent.click(lifeline.querySelector('.reach a[href^="https://"]'));
    expect(track.mock.calls).toEqual([['call', { label: '59' }], ['call', { label: '59' }]]);
  });

  const cards = () => render(
    <ResourceList
      resources={fixture.filter((r) => r.type === 'crisis')}
      onSelectResource={() => {}} onShowDetail={() => {}} showDistance={false}
    />
  ).container;
  const actionsOf = (container, name) => {
    const card = [...container.querySelectorAll('.resource-item')].find((c) => c.querySelector('h3').textContent === name);
    return [...card.querySelectorAll('.card-actions a')].map((a) => [a.textContent.trim(), a.getAttribute('href')]);
  };

  test('on a phone the four cards show the text link after Call; no other card gains a button', () => {
    as(IPHONE);
    const container = cards();
    expect(actionsOf(container, '988 Suicide & Crisis Lifeline')).toEqual([['988', 'tel:988'], ['Text 988', 'sms:988']]);
    const withText = [...container.querySelectorAll('.resource-item')].filter((c) => c.querySelector('.card-actions a[href^="sms:"]'));
    expect(withText.map((c) => c.querySelector('h3').textContent).sort())
      .toEqual([...Object.keys(FOUR), 'Safe Place (Text 4HELP)'].sort());
    for (const r of fixture.filter((x) => x.type === 'crisis' && !FOUR[x.name] && x.phone)) {
      expect(actionsOf(container, r.name).length).toBe(1);
    }
    // They keep their "Phone only" line; only Safe Place loses "Text 4HELP".
    expect(container.querySelectorAll('.address').length).toBe(21);
  });

  test('on a computer the four cards are as before, and Safe Place keeps its link', () => {
    as(DESKTOP);
    const container = cards();
    expect(actionsOf(container, '988 Suicide & Crisis Lifeline')).toEqual([['988', 'tel:988']]);
    expect(actionsOf(container, 'Safe Place (Text 4HELP)')).toEqual([['Text SAFE and your ZIP to 44357', 'sms:44357?&body=SAFE%20']]);
  });

  test('the detail sheet of each of the four has the text and the chat', () => {
    as(IPHONE);
    for (const [name, [label, sms, chat]] of Object.entries(FOUR)) {
      const { container, unmount } = render(<ResourceDetail resource={fixture.find((r) => r.name === name)} onClose={() => {}} />);
      const links = [...container.querySelectorAll('.sheet-reach a')].map((a) => [a.textContent.trim(), a.getAttribute('href')]);
      expect(links).toEqual([[label, sms], ['Chat online', chat]]);
      unmount();
    }
    expect(render(<ResourceDetail resource={byId(55)} onClose={() => {}} />).container.querySelector('.sheet-reach')).toBeNull();
  });

  test('the printed 988 line says "call or text"; no other line does', () => {
    const { container } = render(
      <TakeawayView resources={[byId(35)]} crisisLines={crisisLines(fixture)} origin={{ kind: 'skipped' }} onBack={() => {}} ticked />
    );
    const rows = [...container.querySelectorAll('.takeaway-footer li')].map((li) => li.textContent);
    expect(rows[0]).toContain('988 · call or text');
    expect(rows.filter((r) => r.includes('call or text')).length).toBe(1);
  });
});

// B1c: the bundled lines against a copy of the server's crisis records, saved
// on the day the bundled file was last rebuilt. scripts/check-crisis.js runs
// the same function against the live site every day.
describe('the crisis drift guard', () => {
  test('the bundled lines and the saved copy of the records agree, in both directions', () => {
    expect(records.length).toBe(22);
    expect(compareCrisis(bundled, records)).toEqual([]);
    // The frozen list of A1a holds the same 22, so the two fixtures agree too.
    expect(compareCrisis(bundled, fixture)).toEqual([]);
  });

  test('a record deleted from the copy fails', () => {
    const fewer = records.filter((r) => r.name !== 'Newhouse');
    expect(compareCrisis(bundled, fewer)).toEqual(['"Newhouse" is bundled but is not a crisis record on the server.']);
  });

  test('a record added to the copy fails', () => {
    const more = [...records, { ...records[0], id: 9001, name: 'Made-up Warm Line' }];
    expect(compareCrisis(bundled, more)).toEqual(['"Made-up Warm Line" is a crisis record on the server but is not bundled.']);
  });

  test('hours that change from "24/7" to weekday hours fail, with the name and number unchanged', () => {
    const changed = records.map((r) => (r.name === 'United Way 211' ? { ...r, hours: 'Mon-Fri 9:00am-5:00pm' } : r));
    expect(compareCrisis(bundled, changed)).toEqual([
      '"United Way 211": hours are "Mon-Fri 9:00am-5:00pm" on the server, "24/7" bundled.'
    ]);
  });

  test('a changed number fails, and so does the text line of the one record without a number', () => {
    const number = records.map((r) => (r.name === 'Hope House' ? { ...r, phone: '(816) 555-0100' } : r));
    expect(compareCrisis(bundled, number)).toEqual([
      '"Hope House": number is "(816) 555-0100" on the server, "(816) 461-4673" bundled.'
    ]);
    const text = records.map((r) => (r.id === 73 ? { ...r, address: 'Text 12345' } : r));
    expect(compareCrisis(bundled, text)).toEqual([
      '"Safe Place (Text 4HELP)": its text line is "Text 12345" on the server, "Text 4HELP" bundled.'
    ]);
  });

  test('a bundled line without a group fails', () => {
    const ungrouped = bundled.map((l) => (l.name === 'Newhouse' ? { ...l, group: undefined } : l));
    expect(compareCrisis(ungrouped, records)).toEqual([
      '"Newhouse" is bundled without a group, so it would stand under "More lines".'
    ]);
  });

  test('only crisis records count, whatever else the list holds', () => {
    const renamed = fixture.map((r) => (r.type === 'food' ? { ...r, name: `${r.name} (renamed)` } : r));
    expect(compareCrisis(bundled, renamed)).toEqual([]);
  });
});
