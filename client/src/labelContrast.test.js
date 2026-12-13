import fs from 'fs';
import path from 'path';

/* The status labels are the first thing people look for on a card, so in light
   mode their words must reach WCAG AA (4.5:1) on a card, also under a mouse. */
const css = fs.readFileSync(path.resolve(__dirname, 'App.css'), 'utf8');
const block = (selector) => css.slice(css.indexOf(`\n${selector} {`)).split('}')[0];
const light = block("[data-theme='light']");
const hex = (name) => {
  const digits = new RegExp(`${name}: #([0-9a-f]{6});`).exec(light)[1];
  return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16));
};
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test.each(['.badge-open', '.badge-closing', '.badge-warn'])('%s is readable in light mode', (selector) => {
  const rule = block(selector);
  const word = hex(/ color: var\((--[a-z-]+)\)/.exec(rule)[1]);
  const [r, g, b, alpha] = /rgba\(([^)]+)\)/.exec(rule)[1].split(',').map(Number);
  ['--card', '--card-hover', '--panel'].forEach((under) => {
    const behind = hex(under).map((v, i) => alpha * [r, g, b][i] + (1 - alpha) * v);
    expect(contrast(word, behind)).toBeGreaterThanOrEqual(4.5);
  });
});
