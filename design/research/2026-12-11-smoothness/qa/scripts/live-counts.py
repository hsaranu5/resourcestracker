"""S8 live counts: run from any folder with res.json = GET https://checkpointkc.com/api/resources."""
import json, re, sys
d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'res.json'))
street = lambda a: bool(re.match(r'\s*\d', a or ''))
inter = lambda a: bool(re.search(r'\s(&|and)\s', a or ''))
nocoord = [r for r in d if r.get('latitude') is None or r.get('longitude') is None]
print('records', len(d))
print('no coordinates', len(nocoord))
print('no coordinates, address with a street number', [(r['id'], r['name']) for r in nocoord if street(r.get('address'))])
print('no coordinates, no street number, no intersection', len([r for r in nocoord if not street(r.get('address')) and not inter(r.get('address'))]))
cr = [r for r in d if r.get('type') == 'crisis']
print('crisis records', len(cr), 'bytes name/phone/hours compact', len(json.dumps([{k: r.get(k) for k in ('name', 'phone', 'hours')} for r in cr], separators=(',', ':')).encode()))
# C5a's fold rule: placed vs phone-only (no coordinates, ResourceList.js isPhoneOnly) per type.
from collections import Counter
per = Counter((r.get('type'), r.get('latitude') is None or r.get('longitude') is None) for r in d)
for t in sorted({k[0] for k in per}, key=str):
    print('type', t, 'placed', per[(t, False)], 'phone-only', per[(t, True)])
# A1c's appointment rule: hours strings that ask for an appointment in any wording ("no appointment" excluded).
appt = [r for r in d if re.search(r'appoint', r.get('hours') or '', re.I) and not re.search(r'no appointment', r.get('hours') or '', re.I)]
print('hours asking for an appointment', len(appt), 'phone-less crisis', [r['id'] for r in cr if not (r.get('phone') or '').strip()])
