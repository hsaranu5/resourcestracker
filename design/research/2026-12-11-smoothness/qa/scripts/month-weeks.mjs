// S24: the 25 places whose hours name a week of the month, read by TODAY's rule (client/src/lib.js openStatus).
// 'planned' is the status the plan gives (A1c, A1j): `closing` in the last 60 minutes, `appointment` where people must sign up first.
// Usage: node month-weeks.mjs   (from any folder; run with TZ=America/Chicago)
import { readFileSync } from 'fs';
const here = new URL('.', import.meta.url);
const src = readFileSync(new URL('../../../../../client/src/lib.js', here), 'utf8');
const from = src.indexOf('const DAY_INDEX');
const { openStatus } = await import('data:text/javascript,' + encodeURIComponent(src.slice(from, src.indexOf("return parsedAnything ? 'closed' : 'check';\n};") + 47)));
const d = JSON.parse(readFileSync(new URL('../fixtures/resources-2026-12-12.json', here)));
const MARK = /\b(1st|2nd|3rd|4th|first|second|third|fourth|every other|bi-?weekly|of (?:each|the) month|monthly)\b/i;
const rows = d.filter((r) => MARK.test(r.hours || ''));
console.log(rows.length, 'records;', rows.filter((r) => r.type === 'food').length, 'food; ids', rows.map((r) => r.id).sort((a, b) => a - b).join(', '));
for (const [id, when, truth] of [[231, '2026-12-14T10:00', 'open'], [107, '2026-12-14T10:00', 'closing'], [85, '2026-12-14T10:00', 'open'], [24, '2026-12-14T17:00', 'open'], [24, '2026-12-14T18:30', 'closing'], [158, '2026-12-16T10:00', 'open'], [97, '2026-12-16T18:00', 'open'], [187, '2026-12-16T18:00', 'closing'], [25, '2026-12-17T17:30', 'closing'], [216, '2026-12-17T18:30', 'appointment'], [213, '2026-12-14T10:00', 'closed']]) {
  const r = d.find((x) => x.id === id);
  console.log(id, when, new Date(when).toString().slice(0, 3), 'today:', openStatus(r.hours, new Date(when)), ' planned:', truth, ' |', r.hours);
}
