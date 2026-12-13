/**
 * One call for a bed (B3h): under the Shelter chip the list starts with one
 * row of two phone links, the hotline that directs people to beds and 211.
 *
 * The Hotline for the Homeless is a crisis record, so the Shelter chip never
 * lists it; without this row someone looking for a bed would face a call to
 * every shelter. Every number, name and hour here comes from the records (and
 * the bundled crisis file for the short name); this file holds none. A record
 * the list lacks gives its place to the other link, and with neither there is
 * no row.
 */
import { crisisLines } from './crisis';
import { telHref } from './lib';
import { isBedHotline } from './night';

// Said on the left link; under 360 px wide the words are hidden from the eye
// (App.css) but a screen reader still reads them.
export const BED_PREFIX = 'For a bed: ';

const digits = (value) => String(value || '').replace(/\D/g, '');

/** The record's hours say it answers at any hour: "24/7", "24/7 hotline". */
const alwaysAnswers = (hours) => /24\s*\/\s*7/.test(String(hours || ''));

/**
 * The links to draw, in order: [{ key, id, prefix, label, number, href }], or
 * []. `key` is 'hotline' (left, wider) or 'any' (right). `number` is the
 * record's own phone text.
 */
export const bedLinks = (resources) => {
  // Only the records the server sent: with none, the bundled copy has no id
  // to report a tap against, and the list isn't there to start with anyway.
  const live = (resources || []).filter((r) => r.type === 'crisis');
  if (live.length === 0) return [];
  const lines = crisisLines(live);
  const hotline = lines.find((r) => r.phone && isBedHotline(r));
  const any = lines.find((r) => r.phone && digits(r.phone) === '211');
  const links = [];
  const alone = !(hotline && any);
  if (hotline && telHref(hotline.phone)) {
    links.push({
      key: 'hotline',
      id: hotline.id,
      prefix: BED_PREFIX,
      label: hotline.short || hotline.name,
      number: hotline.phone,
      href: telHref(hotline.phone)
    });
  }
  if (any && telHref(any.phone)) {
    const hours = alwaysAnswers(any.hours) ? '24/7' : '';
    // Beside the hotline it is the second call to make; alone it is the only
    // one, and "No answer?" would ask about a call nobody was told to make.
    const label = alone
      ? [any.short || any.name, hours].filter(Boolean).join(' · ')
      : ['No answer?', hours].filter(Boolean).join(' ');
    links.push({ key: 'any', id: any.id, prefix: '', label, number: any.phone, href: telHref(any.phone) });
  }
  return links;
};
