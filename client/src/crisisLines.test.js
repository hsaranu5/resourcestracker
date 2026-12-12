/**
 * The crisis lines bundled with the page (B1b): on screen before the list
 * has loaded, replaced by the server's records when they arrive, and the
 * only ones shown when it never does.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { render } from '@testing-library/react';
import bundled from './crisisLines.json';
import fixture from './__fixtures__/resources.live.json';
import { crisisLines, featuredLines, crisisLabel } from './crisis';
import CrisisStrip from './components/CrisisStrip';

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
    expect(container.querySelector('.crisis-more').textContent).toBe('18 more');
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
