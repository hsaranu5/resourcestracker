#!/usr/bin/env node
/**
 * Crisis drift guard.
 *
 * The page carries its own copy of the crisis lines (client/src/crisisLines.json),
 * so the numbers are on screen before the list has loaded and when it never
 * does. An admin edit changes the server's records without a deploy, so the
 * copy can go stale. This compares the two, in both directions:
 *
 *   node scripts/check-crisis.js                    against https://checkpointkc.com/api/resources
 *   node scripts/check-crisis.js <url or file>      against another server, or a saved response
 *
 * Exit 0 when they agree; exit 1 with one line per difference when they
 * don't. It runs daily (.github/workflows/crisis-drift.yml): a red run means
 * "rebuild crisisLines.json from the live records and release".
 *
 * What is compared, per line, matched by name: the number, the hours, and for
 * a line with no number the record's own text line (its address field, "Text
 * 4HELP"). What the copy adds on its own (short names, groups, text and chat
 * details) has no counterpart on the server; the copy is only checked for
 * being complete: every line that isn't featured stands in a group.
 *
 * The same function is run as a unit test against a saved copy of the
 * records (client/src/crisisLines.test.js), so a mistake in the file fails
 * before a release, not a day after it. No dependencies: Node 18 or newer.
 */
const fs = require('fs');
const path = require('path');

const LIVE = 'https://checkpointkc.com/api/resources';
const BUNDLED = path.join(__dirname, '..', 'client', 'src', 'crisisLines.json');

const clean = (value) => String(value == null ? '' : value).trim();
const key = (name) => clean(name).toLowerCase();

/**
 * Differences between the bundled lines and the server's records, as
 * sentences. `records` may be the whole list: only `type: 'crisis'` counts.
 */
const compareCrisis = (bundled, records) => {
  const problems = [];
  const live = (records || []).filter((r) => r && r.type === 'crisis');
  const liveByName = new Map(live.map((r) => [key(r.name), r]));
  const bundledByName = new Map(bundled.map((l) => [key(l.name), l]));

  if (bundledByName.size !== bundled.length) problems.push('The bundled file names a line twice.');
  if (liveByName.size !== live.length) problems.push('The server has two crisis records with one name.');

  for (const line of bundled) {
    const record = liveByName.get(key(line.name));
    if (!record) {
      problems.push(`"${line.name}" is bundled but is not a crisis record on the server.`);
      continue;
    }
    if (clean(record.phone) !== clean(line.phone)) {
      problems.push(`"${line.name}": number is "${clean(record.phone)}" on the server, "${clean(line.phone)}" bundled.`);
    }
    if (clean(record.hours) !== clean(line.hours)) {
      problems.push(`"${line.name}": hours are "${clean(record.hours)}" on the server, "${clean(line.hours)}" bundled.`);
    }
    if (!clean(line.phone) && clean(record.address) !== clean(line.address)) {
      problems.push(`"${line.name}": its text line is "${clean(record.address)}" on the server, "${clean(line.address)}" bundled.`);
    }
  }
  for (const record of live) {
    if (!bundledByName.has(key(record.name))) {
      problems.push(`"${clean(record.name)}" is a crisis record on the server but is not bundled.`);
    }
  }

  for (const line of bundled) {
    if (!clean(line.phone) && !(line.text && clean(line.text.to))) {
      problems.push(`"${line.name}" is bundled with no number to call and none to text.`);
    }
    if (!clean(line.short) && !clean(line.group)) {
      problems.push(`"${line.name}" is bundled without a group, so it would stand under "More lines".`);
    }
  }
  return problems;
};

const readRecords = async (source) => {
  if (!/^https?:\/\//.test(source)) return JSON.parse(fs.readFileSync(source, 'utf8'));
  const response = await fetch(source, { headers: { 'User-Agent': 'crisis-drift-check' } });
  if (!response.ok) throw new Error(`${source} answered ${response.status}`);
  return response.json();
};

const main = async () => {
  const source = process.argv[2] || process.env.CRISIS_URL || LIVE;
  const bundled = JSON.parse(fs.readFileSync(BUNDLED, 'utf8'));
  let records;
  try {
    records = await readRecords(source);
  } catch (error) {
    // Not drift: the site could not be asked. Still a red run, said plainly.
    console.error(`Could not read the crisis records from ${source}: ${error.message}`);
    process.exit(2);
  }
  if (!Array.isArray(records) || !records.some((r) => r && r.type === 'crisis')) {
    console.error(`${source} returned no crisis records at all.`);
    process.exit(2);
  }
  const problems = compareCrisis(bundled, records);
  if (problems.length === 0) {
    console.log(`Crisis lines agree: ${bundled.length} bundled, ${records.filter((r) => r.type === 'crisis').length} on the server (${source}).`);
    return;
  }
  console.error(`The bundled crisis lines differ from ${source}:`);
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error('Rebuild client/src/crisisLines.json (and client/src/__fixtures__/crisisRecords.json) from the live records, then release.');
  process.exit(1);
};

if (require.main === module) main();

module.exports = { compareCrisis };
