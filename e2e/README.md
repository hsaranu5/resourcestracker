# Browser checks

The regression suite for the smoothness plan
(`design/research/2026-12-11-smoothness/SMOOTHNESS-VS-OURS.md`, section 5). Every
plan item adds its browser checks here, and every run ends with the whole suite
passing, so a later item can't silently undo an earlier one.

```
e2e/run.sh local                      # build the client, check it against the frozen list
e2e/run.sh https://checkpointkc.com   # the live site, or a Vercel preview URL
e2e/run.sh local --only A1b Q0        # only checks whose name holds one of the words
```

- `run.sh` makes a Python venv outside the repo (`~/.cache/checkpointkc-e2e/venv`,
  or `E2E_VENV`) from `requirements.txt` and installs Chromium when missing.
- `local` serves `client/build` with `serve.js`, which answers `/api/resources`
  from the list frozen on 2026-12-12 (267 records). No database is involved.
- Method (study S3): iPhone 13 descriptor at 390x664, CPU slowed 4x, network at
  150 ms / 1.6 Mbps / 750 kbps. `E2E_THROTTLE=0` turns that off while writing a
  check; `E2E_SKIP_BUILD=1` reuses the last local build.
- Every POST to `/api/usage` is aborted, so a run never adds to the site's
  statistics. Checks that read what the page tried to send use the aborted
  request's body.
- Checks marked local-only need the local build (a frozen clock and list, or
  tracking switched on for localhost) and are skipped against other URLs.
- `baseline.json` is written once, before the plan changed anything, and is
  never overwritten: `mainJs` and `mainCss` are the built bundle's byte sizes,
  `firstVisitBytes` what a fresh phone profile transferred on the live site,
  service worker included. B5 and E1 compare against them.
- `s3/` holds the study's original measuring scripts. They print numbers and
  assert nothing.

Checks live in `checks/`, one file per group of plan items. A check that
follows a tap measures element positions, not CLS: the CLS here counts only
shifts with `hadRecentInput=false`.
