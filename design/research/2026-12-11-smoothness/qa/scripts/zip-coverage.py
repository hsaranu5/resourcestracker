"""S8: how many ZIPs in the Kansas City ZIP table get a centre from the live list?
The public ZIP lookup (lib.js buildZipCentroids) only knows ZIPs that hold a
mapped record. Usage: python3 zip-coverage.py  (run from the repo root)."""
import json, urllib.request
live = json.load(urllib.request.urlopen('https://checkpointkc.com/api/resources'))
table = json.load(open('client/src/components/admin/kcZips.json'))
derived = {(r.get('zip_code') or '').strip()[:5] for r in live
           if r.get('latitude') is not None and r.get('longitude') is not None} - {''}
missing = sorted(z for z in table if z not in derived)
print(f'live records {len(live)}; ZIPs with a derived centre {len(derived)}; '
      f'table ZIPs {len(table)}; table ZIPs without one {len(missing)}; 64102 derived: {"64102" in derived}')
