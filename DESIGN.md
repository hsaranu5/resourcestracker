# Design decisions

## 2026-10-29 — Private usage analytics
Single append-only `usage_events` table (sid, kind, label, n, area, device, src, ref; no IP, no coords); public `POST /api/usage` via sendBeacon, rate-limited by hashed IP, always 204; whitelisted kinds (visit, tab, category, search, open, detail, call, directions, website, crisis, event_call, event_directions, print, location).
Session id lives in sessionStorage (cleared by startOver); area is ZIP typed / nearest-ZIP from zipCentroids / Vercel geo headers. Reports only at /admin/usage (admin role): summary JSON + CSV export, inline-SVG charts, no new deps. Raw rows kept 13 months, pruned by weekly maintenance.
