# Live smoothness QA: https://checkpointkc.com (2026-12-11)

Method (all sections unless noted): Playwright (Python) Chromium headless, iPhone 13 descriptor (390x664 viewport in the descriptor, touch, DPR 3), CDP `Emulation.setCPUThrottlingRate` 4x, `Network.emulateNetworkConditions` latency 150 ms / 1.6 Mbps down / 750 kbps up. No geolocation granted; ZIP 64127 via "Enter a ZIP". POST `/api/usage` was aborted client-side so the run did not pollute analytics; no form was submitted. CLS = sum of `layout-shift` entries with `hadRecentInput=false`. Long tasks = `longtask` entries >50 ms. "Tap to paint" = `click` event timeStamp to second rAF after it (an INP-style proxy). One run per measurement unless noted, so treat single numbers as indicative (headless, local machine under throttle). Scripts: `/private/tmp/claude-501/-Users-shankyshako-Documents-Homework-AI-resourcestracker/9b9c6ee1-dd32-426d-8c8a-f316b71ae1fb/scratchpad/qa/` (copied to `qa/scripts/` beside this report on 2026-12-11).

Naming notes: there is no "Medical" chip, the category is **Health**. The list scroller on phone mini mode is `.find-column` (whole column, controls and minimap scroll away with it; `.find-head` is `position: static` at this width, 505 px tall of a 664 px viewport). List renders all **267** cards at once (no virtualisation); 224 after ZIP 64127 at the default 10 mi radius.

## A. Cold load (phone, throttled)

| Metric | Value |
|---|---|
| Time to first `.resource-item` | 2.07 s (2.24 s in a second sample) |
| "No resources match" text before cards | **Yes**. First seen at 1.62 s, cards at 2.07 s, so about 0.45 s of an empty-state message |
| CLS, first 8 s | 0.088 (one shift, at 2057 ms, the moment cards arrive) |
| JS transferred | 174,243 B (one file, `main.3d8f7a3d.js`); all resources 369,837 B |
| Cards rendered | 267 |

Method: `goto(wait_until=commit)`, DOM polled every 50 ms for `.resource-item` count and `innerText` match, CDP `Network.loadingFinished.encodedDataLength` for bytes.

## B. Location (ZIP 64127)

| Metric | Value |
|---|---|
| CLS during the ZIP interaction | 0 |
| Tap "Enter a ZIP" to paint | 52 ms; input is auto-focused (`#zip-input`) |
| Tap "Use this ZIP" to paint | 166 ms |
| Long tasks during submit | 1, 131 ms (113-131 ms over three runs) |
| List after | 267 -> 224 cards, bar reads "Distances from 64127 / Change" |
| `document.activeElement` after submit | **BODY** (the ZIP form unmounts, focus is dropped; no landing point) |

## C. Filter chips (after ZIP, 224 start)

| Step | Cards | CLS | Tap to paint | Long tasks >50 ms |
|---|---|---|---|---|
| Food | 65 | 0 | 50 ms | 0 |
| Health | 47 | 0 | 56 ms | 0 |
| All (clear) | 224 | 0 | 114 ms | 1 (87-90 ms) |

Time from tap to list updated: the DOM is already updated when `page.tap` returns (polled 0-1 ms), so the figure is the paint proxy above. Method: tap, poll `.found-count`, then wait 1 s and read `.resource-item` count.

## D. Detail sheet

| Check | Result |
|---|---|
| List scrollTop before open | 1368 px (about 5 cards plus the 505 px head) |
| Sheet open | centered `.sheet-overlay`; URL stays `https://checkpointkc.com/` |
| Focus after open | stays on the "Details" button behind the sheet (not moved into the sheet) |
| Body scroll lock | none (`body` overflow visible) |
| Wheel on the overlay edge, then 12 wheel ticks on the sheet | list scrollTop delta 0 both times (sheet scrolled itself to 376); no scroll chaining seen |
| CDP touch scroll gesture on sheet | list delta 0 (sheet was already at its end, so weak evidence) |
| (1) `page.go_back()` | Left the site: landed on `about:blank` (app pushes no history). Sheet closing on Back is therefore not possible; Back takes a visitor out of the app. In a real session this goes to whatever page preceded checkpointkc.com |
| After Back, reload state | ZIP is not remembered (location bar asks again) |
| (2) Done | closes in 48-51 ms; list scrollTop 1368 -> 1368 (preserved) |
| Focus after Done | **BODY** (not returned to the card) |
| Focus after Escape | stays on the Details button (it never moved), so Escape looks correct only by accident |

## E. Tab switch Find -> Community -> Find (phone, throttled)

| Check | Result |
|---|---|
| List scrollTop before / after | 3000 -> **0** (list scroll lost) |
| Minimap zoom before / after (user wheel-zoomed to 13) | 13 -> **12**; tile set differs (`13/1944/3127...` vs `12/971/1563...`): map remounts and resets |
| Marker count | 153 -> 153; ZIP and "224 found" kept |
| "Loading events..." shown | **Yes**, from first poll (0.08 s) to 0.20 s; content shell at 0.24 s, then 0 `.event-day` elements (`?` whether the empty state is an empty-events or error state; I did not read the text) |
| Return to Find, first cards | 0.21 s |
| CLS Community / return | 0 / 0 |
| Long tasks during the round trip | 1, 123 ms |
| Tap to paint | 58 ms and 158 ms (the second tap, Community -> Find) |

Events list refetches on every tab mount (code: `useEffect(fetchEvents, [])` in a component that unmounts), hence the loading flash each time.

## F. Map

Phone, mini map (throttled), tapped a single marker 36 px-ish from the map edge:

| Metric | Value |
|---|---|
| Pan animation (map pane transform changing) | ~676 ms, 37 changed frames (code asks for 0.6 s) |
| Card highlighted | Yes (`.selected` = "The Salvation Army SSVF") |
| List scroll to the card | smooth scroll ran **1,577 ms**, travelling to scrollTop 14,182 px (card is about 55 screens down the 267-card list); card ends in viewport |
| CLS / long tasks | 0 / 0 |
| Tap to paint | 71 ms |

Phone, "Expand map" (split mode at 390 px):

| Metric | Value |
|---|---|
| Layout | stacked: map 175 px tall at y=130, sidebar at y=305, 299 px tall; controls take 318 px, so `.resource-list` starts at y=624 with height 24 px, **under the 61 px bottom nav (y=603) and outside the 664 px viewport**. No divider (width 0). See `phone-split-list-pushed-offscreen.png` |
| Tap marker | popup opens, card gets `.selected`, but it is not in the viewport; no map motion measured (marker already near centre, `?` for flyTo duration at phone) |
| Expand tap to paint | 200 ms |

Desktop 1440x900, no throttle: default mode is mini even at 1440, so I tapped Expand to get split.

| Metric | Value |
|---|---|
| Marker click: map motion (flyTo, zoom to 14) | ~894 ms, 40 changed frames |
| Selected card scroll | smooth scroll 1,510 ms to scrollTop 34,726 px in the `.resource-list` scroller |
| Popup | opens on arrival |
| CLS / long tasks | 0 / 0 |
| Divider drag +200 px (20 mousemove steps at 16 ms) | sidebar 420 -> 623 px, map 1014 -> 811 px |
| Tile gaps after drag | 0 of 2,448 sampled points uncovered; 30/30 tiles loaded; none visible in the immediate screenshot (`desktop-divider-drag-200px.png`) |
| CLS / long tasks during drag | 0 / 0 |

## G. Takeaway

| Check | Result |
|---|---|
| Ticked 2 (Blue Valley Industries, Sarita Lynne Ministries), then Shelter chip | 24 found; only **1** of the 2 ticks is still in the filtered list |
| Button label after filter | still "Take 2 with me" |
| Takeaway view | **1 place** ("KC Resources · 1 place ... about 2 pages") (`takeaway-1-place-after-shelter.png`) |
| Control: Shelter first, then tick 2 | button "Take 2 with me", takeaway shows 2 places |
| `page.go_back()` from takeaway | `about:blank`: leaves the site (no history entry for the takeaway view) |
| In-app "Back to the list" | ticks (2) and Shelter chip kept; list scrollTop 2000 -> **0** (scroll lost, fresh session with no selected card) |

## H. Long tasks >50 ms

| Section | Count | Durations |
|---|---|---|
| C (Food, Health, All) | 1 | 87-90 ms, on the "All" clear (224 cards re-render) |
| B (ZIP submit, not asked but near C) | 1 | 113-131 ms |
| E (tab round trip) | 1 | 123 ms |
| F marker taps (phone and desktop) | 0 | none |

## Top rough moments ranked

1. **Phone "Expand map" buries the list** (F): the sidebar leaves a 24 px list at y=624, under the bottom nav and off the 664 px viewport; no divider on phone. Split mode at phone width cannot show a card.
2. **Back leaves the app** (D, G): `go_back` from an open detail sheet and from the takeaway view lands on `about:blank`; the sheet and takeaway add no history entries, and ZIP is forgotten on return.
3. **Empty-state flash on load** (A): "No resources match" is on screen from 1.62 s to 2.07 s before cards arrive, followed by CLS 0.088 at 2.06 s.
4. **Tab switch throws away place** (E): list scrollTop 3000 -> 0, map zoom 13 -> 12 reset, and a "Loading events..." flash (0.08-0.20 s) on every visit to Community.
5. **Marker tap scrolls the list 14,000+ px** (F): smooth scroll of 1,577 ms (phone) and 1,510 ms over 34,726 px (desktop) because all 267 cards are in one flat list.
6. **Takeaway count mismatch** (G): "Take 2 with me" but the printout shows 1 place after a category filter hides a ticked card.
7. **Focus is dropped** (B, D): activeElement is BODY after the ZIP submit and after Done; the sheet never takes focus on open (Details button keeps it) and there is no scroll lock.
8. **Long tasks on big re-renders** (B, C, E): 87-131 ms blocks when the list re-renders 224 cards (ZIP, clear filter, tab return) at 4x CPU; tap-to-paint 114-166 ms on those taps vs about 50 ms on Food/Health.

## Not measured / limits

- Real touch-drag scrolling of the sheet over the list (`?`): Playwright has no touch scroll API; only CDP synthesized gesture and mouse wheel, neither chained to the list.
- Marker pan on phone split mode (`?`): the sole visible marker was already in view, so no motion.
- Events content (`?`): the run saw 0 event days; the text of the resulting state was not read.
- Single run per metric; headless Chromium with software CPU throttle is not a real iPhone.

## Screenshots in this folder

- `phone-split-list-pushed-offscreen.png` (rough moment 1)
- `desktop-divider-drag-200px.png` (divider drag, no tile gaps; popup open)
- `takeaway-1-place-after-shelter.png` (rough moment 6)
- `phone-cold-state.png` (location bar plus cards, state at about 2 s after load)
