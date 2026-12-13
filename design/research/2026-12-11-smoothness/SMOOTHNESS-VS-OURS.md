# Best-in-class map apps vs Checkpoint KC: interaction smoothness (2026-12-11)

**Question.** Which interactions on checkpointkc.com are hard or abrupt for a stressed first-time user, and which patterns from best-in-class map and local-search apps (via Mobbin) should we adopt, at what effort, without making the app heavier for old phones and shared computers?

**System it touches.** React client: `client/src/App.js`, `client/src/App.css`, `client/src/components/*` (public pages). Admin code is touched in two places only: C6 adds one line to the usage summary, and lazy admin splits the admin console out of the public bundle.

**Adapted from the vs-ours study.** No vendor is involved, so "their workflow" means the reference apps' interaction patterns, "Rebuild?" becomes **Adopt?**, and the cost section counts effort and page weight instead of subscription fees.

**Sources ledger.** None in the project, so sources are numbered at the end (S1–S36). Evidence files sit beside this study:
- `MOBBIN-REFS.md` + `refs/`: 55 references across 11 stages, 47 unique screens (some screens serve two or three stages) (S1)
- `CODE-MAP.md`: our code, stage by stage, with `file:line` (S2)
- `qa/QA-REPORT.md` + `qa/`: Playwright pass on the live site, phone with 4× CPU and slow-network throttling; its scripts are in `qa/scripts/` (S3)
- Codex review of the same files (S4, kept outside the repo), four of its claims re-checked by hand (S5); every claim that rests on S4 also cites the code line, so the team can check it without S4
- Live events API read (S6)
- Element heights on the live site at 390×664 and 360×560, re-measured 2026-12-11 (S7)
- Live record counts, the live `main.js` size and B4's layout levers measured on the live page (S8; scripts in `qa/scripts/`)
- National Safe Place's TXT 4 HELP page (S9)
- caniuse browser-support tables (S10)
- Council probes by Opus in Chromium and on the live site: the takeaway's print page count, the minimap's overlays and pins, `#root` vs `innerHeight`, and C4b's tap-away point (S11; scripts `qa/scripts/s11-*.cjs`)

**Tags.** *Observed* / *Inferred* / *Implication*, each with High / Medium / Low confidence. Mobbin references are still screenshots, so any claim about their motion or timing is *Inferred*.

**Decisions.** The product owner accepted every recommendation in §7 on 2026-12-11, and on 2026-12-12 added an "Open now" filter, "Copy list as text" and a List/Map switch on phones, and made Spanish a separate project (§7, decisions 16–19). Decisions 21–34 came from outside review later that day, and the owner accepted them all on 2026-12-12 (26 builds nothing).

---

## 1. Short answer

**Yes, it's worth doing, but the roughness is mostly lost place and wrong answers rather than missing animation: 66 one-run fixes and two that measure (Q0, C6) (mostly small JS + CSS changes, no new runtime dependency) before deciding on a full bottom sheet.**

- **Hardest moments today (S3):**
  - A phone cold load shows no result card above the fold, because the head takes 505 of 664 px (S3 naming note)
  - Phone "Expand map" leaves a 24 px list hidden under the bottom nav
  - A pin tap on the phone minimap smooth-scrolls the whole column for 1,577 ms to scrollTop 14,182, carrying the map out of view, because `.find-column` is the scroller (S3 §F and naming note; desktop: 1,510 ms over 34,726 px)
  - Browser Back from a detail or the takeaway leaves the site (`about:blank`)
  - A tab switch resets the list from scrollTop 3000 to 0 and the map from zoom 13 to 12
  - "No resources match" shows for 0.45 s on every cold load
- **Wrong answers found on the way (S4, re-checked S5 and in code):**
  - Split-shift places read "Closed now" mid-shift, and a lunch closure "(closed 12:00pm-1:00pm)" reads "Open now" during lunch (`lib.js:217-229`, `data/resources.json:2050`)
  - Hotline "24/7" makes a drop-in center read open all night
  - The takeaway prints 1 place when the button says 2
  - Website links never show
  - Distances measured from downtown show before the visitor has given a location (`App.js:69`, `ResourceDetail.js:42`)
  - A failed Community fetch reads "No upcoming events" / "No posts yet" (`EventsList.js:45-50,94`, `CommunityPosts.js:23-29,50`)
  - Every printout heads its crisis lines "Crisis lines — 24 hours", though the always-featured Hotline for the Homeless reads "Call for availability" (`TakeawayView.js:149`, `lib.js:66`)
  - Directions builds a Google Maps search from text such as "Confidential - call hotline" for 48 of the 267 live places, which have no coordinates and no street address (`lib.js:25-31`, S8)
  - Five walk-in places with a findable address but no coordinates read "Phone only" under "Call or text — no walk-in location" (`ResourceList.js:31`, S8)
  - A pantry open "Mon-Fri 9:30am-2:30pm or Sat 9:30am-11:00am" reads open on Saturday afternoon, a "Drop-in 11:00am-2:30pm" segment with no weekday is ignored, and a place open "by phone only" reads "Open now" (`lib.js:217-229`, S8)
  - Open status uses the browser's time zone and never refreshes while the page stays open (`lib.js:213-214`)
  - The text-only crisis line "Safe Place (Text 4HELP)" never shows, because the strip keeps only records with a phone (`CrisisStrip.js:19`, `data/resources.json:1723`)
  - The search box matches only the whole phrase, so "women shelter", "homeless shelter", "food 64127", "dentist" and "bathroom" each find nothing, though the list holds 11, 37, 3, 11 and 7 places to show (for "bathroom", the ones with showers; `App.js:196-200`, S19, S23, S25)
- **Adopt from the references (S1):** skeleton rows, one-height location row, in-place counts (chips keep wrapping, see stage 2), a first result card above the fold on phones, a detail sheet that Back closes, tabs that keep their own scroll and map, on phones a List/Map switch that starts on the list, and a map with a closable pin preview card, a card tap that opens the place on phones, a selected pin drawn larger, a phone bottom bar with "Search & filters", "Map" and "Take N" in the bottom nav's place, a Clear-filters empty state, a crisis strip present at first paint, and a 120/200 ms motion set that turns off under reduced motion.
- **Don't copy:** native momentum sheets and haptics; a motion library (adds JS to every visit on limited data).
- **What a small phone gets:** at 390×664 by day, the first card's name and open badge both sit above the bottom nav in every location state. On a night when no walk-in place is open, the line that says who to call (B3g) comes first; the first card's name still clears the nav, and its badge does once the location question is answered (before that it ends at 614 against a nav at 603, S16). An iPhone 8 in Safari shows only about 375×553 of page; there the badge moves above the card's name, so it clears the nav in every state, for every live card (S17).
- **Cost:** about 68 worker runs (§4); about 4–7 KB more CSS before gzip and about 1.7 KB of bundled crisis numbers; the public `main.js` (561,727 B before gzip, S8; 174,243 B transferred, S3) loses about 123 KB before gzip once admin is lazy-loaded (B5), and phones skip the map code and its tiles until someone taps Map (B3d, B6): 148 KB of the 370 KB a phone downloads on a first visit today is four map tiles (S12).
- **Recommendation:** first commit the QA harness (Q0) and ship the C6 usage tag, so every later item has a regression suite and §6 has a before-reading; then build groups A → E in order; hold the full bottom sheet (F1a–F1d, four runs) until four weeks of usage data show that at least 25 % of phone sessions that open a place use a map pin to do it (§6 defines N and M once).

---

## 2. Their patterns, stage by stage

Each line is the strongest repeated pattern across the references for that stage (S1 §n). Apps named are the ones whose screens show it.

| # | Stage | What the reference apps do | Refs (S1) |
|---|---|---|---|
| 1 | Set location | Location state shown inline as a row with a pill ("Location access is off · Turn on"), ZIP field always on screen; a denied/failed fix turns into one sentence plus the field, never a dead end. *Observed, High* | §1: Uber Eats, Airbnb, Zomato, Skip |
| 2 | Filter chips | One horizontal scroller (no wrap); active chip filled with its own ×; "N results" sits on its own line under the chips and updates in place. *Observed, High* | §2: Vinted + 3 |
| 3 | Results list | Name, then one line "distance · open status", then tags. While loading: skeleton rows the same height as real cards, controls above stay live. *Observed, High* | §3: TheFork, Too Good To Go, talabat |
| 4 | Map + list | Phone: list in a bottom sheet over the map with a handle and roughly peek / half / full heights; map controls stay above the sheet edge. Desktop: split pane; selected pin ↔ outlined card. *Observed, High* (snap behaviour *Inferred, Medium*) | §4: AllTrails, Too Good To Go, Zillow, Airbnb, Trip.com |
| 5 | Detail | Opens as a sheet over the map (map and selected pin stay visible) with handle + close; open status is the first line under the name; closing returns to the same list spot. *Observed* (layout) / *Inferred* (scroll restore), Medium | §5: Google Maps, Apple Maps (Yelp opens detail as a full page with a "< Search" back label instead) |
| 6 | Actions | One filled primary (Directions), tonal pills for Call / Website / Share / Save, icon + word, ≥44 px; missing actions are hidden, not disabled. *Observed, High* | §6: Yelp, Google Maps + 3 |
| 7 | Tabs | Icon + word, active = pill + colour; each tab keeps its own scroll and map position; switch is instant or a very short cross-fade. *Observed* (styling) / *Inferred* (state + timing), Medium | §7: AllTrails, Grab + 2 |
| 8 | Events | Grouped by day with "Today" / "Tomorrow" headers; compact text rows; date chips with a clear chip. *Observed, High* | §8: Luma, DICE, Spotify |
| 9 | Saved / takeaway | Per-row checkbox and one pinned bottom button (Swarm's "Done"). *Observed, Medium*. A count in that button's label ("Print 3 places") is our own extension: no reference screen shows one. *Inferred, Low*. No print pattern found on Mobbin. | §9: Swarm, Apple Maps |
| 10 | Empty / offline / error | Slim offline strip with Retry; no-results shows one sentence + a single "Clear filters" button; never a blank page. *Observed, High* | §10: AllTrails, Google Drive + 4 (one AllTrails URL unverified, S1 §10) |
| 11 | Crisis | One persistent "Need help now?" entry opening emergency rows: `tel:` links with the number as the label, styled apart, "free, 24/7" near the number (Alan). *Observed, Medium* | §11: Bloom, How We Feel, Alan |

Gaps in the reference set: no government or civic app and no print-list pattern turned up (S1, notes). Stage 9 leans on our own design more than the others.

---

## 3. Stage table (theirs vs ours)

Effort: the items of §5 that do the work, and how many worker runs they are. An item that serves two rows is named in both, so the column doesn't add up to the 68 of §4. QA numbers are from S3 (phone, throttled) unless noted.

| # | Their stage | Ours today (S2 unless noted) | QA (S3) | Adopt? | Effort |
|---|---|---|---|---|---|
| 1 | Inline location state; failure → field | Three layouts swap instantly in the sticky head (`LocationBar.js:18-71`); focus is lost when the clicked button unmounts; a late GPS fix overrides a later Skip/ZIP (`App.js:143`, S4 #8). *Observed, High* | ZIP: CLS 0, tap→paint 166 ms, one 113–131 ms long task; focus ends on `BODY` (B) | **Yes**: asking states (question, ZIP field open, Locating…) share one height; settled states never push the first card down; no height is reserved, because phone space is short (B2). A failed fix opens the ZIP field with focus in it and the sentence (`role=alert`) under it, which is stage 1's "failure → field". Guard stale GPS (A4) | B2, A4, A4b: 3 |
| 2 | Single-row chips, count in place | Chips exist (`App.js:277-294`), click-active-to-clear works; no transition, filter not in URL, count text reflows (`App.js:329`). *Observed, High* | Food/Health taps: CLS 0, ~50 ms; clearing to All: 114 ms + an 87–90 ms long task (C) | **Partly**: reserved count width and a pressed state, yes. **No-wrap row, no:** we already tried it, and a single scrolling row hid five of the nine categories, Crisis among them, with no sign they existed (`App.css:268-271`). Chips keep wrapping | B3a, E1 (pressed state): 2 |
| 3 | Skeleton loading, distance · status line | First paint says **"No resources match"** before data arrives (`App.js:65` + `ResourceList.js:52`); a failed fetch with no cache shows the same text (S4 #3). Open-status logic mislabels split shifts and hotline-only "24/7" (`lib.js:210,218`, S5), and reads a lunch closure "(closed 12:00pm-1:00pm)" as open at 12:30 because only the first time range is matched (`lib.js:217-229`, `data/resources.json:2050`). *Observed, High* | "No resources match" on screen 1.62→2.07 s, then CLS 0.088 as 267 cards land (A) | **Yes**: skeleton, error + Retry, fix `openStatus` (two runs) | B1a, A4, A4d; status A1b, A1i, A1j, A1c, A1h, A1d, A1f, A1g: 11 |
| 4 | Bottom sheet over map (phone); split with linked selection (desktop) | Phone: minimap 170 px above the list (`App.css:1399-1400`; 200 px at ≤ 900 px, `App.css:1352`), or a stacked split that the CSS sizes at 45 vh each (`App.css:1473,1484`), though QA measured the map at 175 px and the sidebar at 299 px (S3 §F). At ≤ 900 px `.find-head` is `position: static` (`App.css:1347-1348`), so the whole `.find-column` scrolls and the minimap, search and chips scroll away with the list (S3 naming note). The bottom nav exists only at ≤ 768 px (`App.css:1359,1433`). Mini↔split **remounts the map** (zoom/centre lost, tiles reload) (`App.js:436-479`). On the minimap, a pin that stands for several services at one address selects only the first of them (`MapView.js:201-208`); the expanded map's popup already lists every one (`MapView.js:212-224`). Divider drag sets state per mousemove and never calls `invalidateSize` (`App.js:243-259`); QA saw no blank tiles from it, so that risk is unproven. Pin→card uses smooth `scrollIntoView` under a z-500 sticky head. *Observed, High*. The minimap keeps Leaflet's default dragging, and on a touch screen Leaflet then sets `touch-action: none` on it (`MapView.js:182`, `leaflet.css:78-80`), so a vertical swipe that starts on the minimap pans the map instead of scrolling the column. *Inferred, Medium*: read from the CSS, not measured on a device | Phone cold load: **0 cards above the fold** (head 505 of 664 px, S3 naming note). **Phone "Expand map" leaves a 24 px list (y=624–648) hidden under the bottom nav, which starts at y=603** (F). Marker tap smooth-scrolls the list 1,577 ms over 14,182 px (phone), 1,510 ms over 34,726 px (desktop). Divider drag: 0 blank tiles in 2,448 samples (F) | **Partly**: a List/Map switch replaces the minimap on phones and returns to the same list spot (B3d), which also ends the minimap's swipe trap; a first card above the fold (B4); a pin on the phone map shows a closable preview card (C4a); the card lists every service at a shared address (C4d); pins that would overlap share one numbered marker (C4e); a phone bottom bar that brings search and filters back in one tap (C4c); a card tap opens the place on phones (D3); restore the map's centre/zoom instead of losing it (C2); full snap-point sheet later, gated on the §6 test | B3d, B4, B4c, B4b, C2, C2b, C4a, C4d, C4e, C5b, D3: 11; the sheet later, F1a–F1d: 4 more |
| 5 | Detail as sheet over map; Back/close returns you | Centred modal, appears instantly, no `role=dialog`, no focus move/trap/return, background still scrolls (`ResourceDetail.js:16-24`, `App.css:1166-1187`). **Browser Back leaves the site** instead of closing it (no history use in the public app). List scroll survives close because the list stays mounted. *Observed, High* | Back → `about:blank` (left the site), ZIP forgotten on return; Done keeps scrollTop 1368→1368; focus `BODY` after Done; sheet never takes focus; no scroll lock, but no scroll chaining seen either (D) | **Yes**: history entry, dialog semantics, scroll lock, slide/fade ≤200 ms with reduced-motion fallback. The sheet-over-map layout waits for F1 | D1a, D2, E1: 3 |
| 6 | Primary action + pills; hide missing | Call and Directions exist (`ResourceDetail.js:49-58,109`). Call shows only with a phone, but Directions renders for any address text, so 48 of the 267 live places with no coordinates and no street address ("Confidential - call hotline" for four DV shelters, "Call for location", "Phone only") get a Google Maps search built from that text (`lib.js:25-31`, S8; the list card and map popup do the same); **Website is never rendered** though the data has it (S5); no `:active` pressed state anywhere. Distances still show in the detail sheet, map popup and events after Skip (S4 #5), and also before the visitor answers at all: `userLocation` starts at downtown (`App.js:69`) and distances are always computed (`App.js:173-183`). The list checks `showDistance`; the detail sheet, map popup and events do not (`ResourceDetail.js:42`, `MapView.js:144`, `EventsList.js:106`), because `App.js:381` passes `showDistance` to the list only. *Observed, High* | not separately measured | **Yes**, with named owners: the Website pill, and Directions only for a findable address, in A3; one filled primary in the detail sheet, 44 px primary actions and ≥ 24 px for every other target (WCAG 2.2 AA 2.5.8), checked by bounding box, in D2; the pressed state in E1 | A3, A3c, A3b, D2, D2b, E1: 6 |
| 7 | Tabs keep their own state | Inactive tab is **unmounted** (`App.js:436/457/481`): Find loses list scroll and map position; Community refetches with "Loading…" text on every visit (`EventsList.js:53,67`). Back never changes tab. *Observed, High* | List scrollTop 3000→**0**, map zoom 13→**12**, "Loading events…" every visit, one 123 ms long task (E) | **Yes**: mount Community on its first visit, then keep both tabs mounted; show the last community data at once and refresh it quietly on each visit | C1: 1 |
| 8 | Day groups, Today/Tomorrow | Grouped by day already (`EventsList.js:100`), with Today / Tomorrow / weekday headers already (`EventsList.js:16-18`), 21-day window, but an event with no end time never ends: the server keeps any event with no `ends_at` whose start is before the window's end (`communityController.js:93`), and the client filters only its saved copy, by `endsAt` (`EventsList.js:48`), so a start-only event from yesterday still lists as upcoming until it is archived; loading is text (`EventsList.js:67`, `CommunityPosts.js:42`). *Observed, High* | 0 event days shown, which is correct: the live API returned `count: 0` through 2027-01-01 (S6) | **Partly**: the loading skeletons are missing (B1a), and a failed fetch with no cache reads "No upcoming events" / "No posts yet" instead of an error (`EventsList.js:45-50,94`, `CommunityPosts.js:23-29,50`) → error + Retry in A4; event times and day headers follow the browser's time zone, not Kansas City's (`EventsList.js:9-25`), and past start-only events stay listed → A1e | B1a, A4, A1e, A1k: 4 |
| 9 | Checkbox + pinned "Print N" button | Ticks and a takeaway bar exist; takeaway **replaces the whole app** (`App.js:406-420`), so Back from it remounts everything and the map/scroll reset. It also drops ticked places hidden by the current filter (`App.js:408`, S5). *Observed, High* | Tick 2, pick Shelter → button says "Take 2 with me", takeaway prints **1 place**; Back → `about:blank`; in-app Back resets scroll 2000→0 (G) | **Yes**: overlay instead of swap, keep all ticks, history entry; and S1 §9's pinned bottom button, with our own count in its label (§2 stage 9: *Inferred, Low*): "Take N" in a bar that takes the bottom nav's place (today `.takeaway-button` scrolls away, `App.css:1495`) → C4c. The in-flow button stays, so the whole list can still be printed with nothing ticked | A2, C3, C4c, D1a: 4 |
| 10 | Offline strip + Retry; Clear-filters button | Offline banner exists but is inserted above the controls after load (shift) with no Retry and no `role=status` (`App.js:399-404`); it appears only after a failed fetch, so going offline after load shows nothing (`App.js:114-123`); empty state has no button (`ResourceList.js:52-58`). *Observed, High* | not separately measured (no offline run) | **Yes** | B3a, B3b, B3e, B3i, A4, A4d: 6 |
| 11 | Persistent crisis entry | Crisis strip exists above tabs, but renders **nothing until resources load**, then pops in and shoves the page down (`CrisisStrip.js:38`, `App.js:65`). Expand has no height transition. On phones the line names are hidden, so the strip shows bare numbers (`App.css:1407-1409`), and "More" is 28 px tall (`App.css:1422`). *Observed, High* | part of the 0.088 first-load shift (A) | **Yes**: ship the crisis numbers in the bundle so the strip is there at first paint; the API copy replaces them once it loads (B1b). The three featured numbers also stand in the HTML itself, so they show before the script runs (B1f). A test compares the bundled set with the live crisis records saved the same day, both ways, and a daily job compares it with the live API (B1c). On phones the collapsed row hides names today, because name-and-number pairs side by side wrapped to three rows (`CrisisStrip.js:57-58`); a short name goes under each number instead, at no height cost (B1b, S15), and the expanded list ("N more") shows full names and "24/7" (B1d). Crisis records with no phone, such as Safe Place "Text 4HELP" (`data/resources.json:1723`), show as a text row in the expanded list and the printout (B1g); today both drop them (`CrisisStrip.js:19`, `App.js:415`) | B1b, B1f, B1d, B1g, B1e, B1c: 6 |
| — | (cross-cutting) Motion + reduced motion | One CSS transition in 1,732 lines (`App.css:398`), no `@keyframes`, no `prefers-reduced-motion`; JS smooth scroll and 0.6 s Leaflet pans ignore it (S4 #9). *Observed, High*. `100vh` on `#root` / `.App` (`index.css:15-16`, `App.css:41`) probably jumps as the mobile toolbar shows and hides: *Inferred, Medium* (known browser behaviour, no device run) | Pans ~676 ms (phone), flyTo ~894 ms (desktop) (F) | **Yes**: a small motion token set + reduced-motion guard (E1); `100dvh` with a `100vh` fallback, in B4 because it is phone layout | E1, B4 (`100dvh`): 2 |
| — | (cross-cutting) Search typing | The search box filters all 267 resources on every keystroke, synchronously, inside one `useMemo` (`App.js:187-208`). *Observed, High* (cost per keystroke not measured). The whole query must appear as one phrase in six fields (`App.js:196-200`), so "women shelter" finds 0 of 11 | not measured | **Yes**: `useDeferredValue` on the query (React 19 is already in use, `client/package.json:13`, so it adds no weight), measured in C5a's check; every word matched on its own (A7) | A7, A7b, C5a: 3 |
| — | (cross-cutting) Weight | Live `main.js` is 174,243 B transferred; the admin console ships in it (`App.js:11` static import). *Observed, High* | 174,243 B JS transferred on the live site (A) | **Yes**: lazy-load admin (B5); adds no runtime cost | B5, B6: 2 |

**Sub-pattern decisions** (S1 patterns not covered by a row above, each with its reason):
- Stage 1, failure opens a focused ZIP field: **Yes** (B2).
- Stage 1, ZIP field always on screen: **No**. The phone head already takes 505 of 664 px (S3); the field opens in one tap from the question, and B2 keeps the asking states the same height.
- Stage 1, ZIP suggestions: **No**. A 5-digit ZIP needs no suggester, and a suggester adds a request per keystroke.
- Stage 2, active chip with its own ×: **No**. Tapping the active chip already clears it (`App.js:277-294`), and an × widens every active chip, which can push the wrapped chips onto another row on phones.
- Stage 3, one "distance · status" line: **No**. Distance already sits on the title row (`ResourceList.js:96-100`) and the badge is the status; merging them gains no smoothness.
- Stage 3, "N of M in view": **No**. It needs a map-bounds listener plus a re-filter on every pan, which costs time on old phones; the count already shows N.
- Stage 3 and 5, a row tap opens the place: **Yes, on phones** (D3). Today a card tap only selects it, which on a phone shows as a 1 px border; desktop keeps select-and-outline, because the split map shows the selection.
- Stage 4, the selected pin swaps to a larger style (Zillow, Trip.com): **Yes** (E1). A class on the existing marker icon, no new asset.
- Stage 2 and 8, a floating "View map" pill over the list (TheFork, DICE): **Yes, as "Map" in the phone's bottom bar** (C4c). Without it, the only Map button scrolls away with the head.
- Stage 4, pins that overlap: **Group them** (C4e). At the default zoom, 87 of the 91 pins in a phone-sized view of downtown overlap another (S13).
- Stage 4, a locate button: **Yes, as "Back to me"** (C2b), with a dot where the visitor is. Today the map draws only the radius circle (`MapView.js:194`), and at zoom 12 a 10-mile circle is wider than a phone's screen, so nothing says where you are.
- Stage 4, category chips over the phone's map: **No**. Wrapped, they cost three rows of map; the count names the category, and List is one tap away.
- Stage 5, "Closed · Opens 11 am" (Google Maps, Yelp; S1 §5): **Yes** (A1f).
- Stage 10, an empty result offers a wider area: **Yes** (B3a), when a wider radius has matches.
- Stage 5, detail as a sheet over the map: **Later**, with F1. Until then the centred modal gets Back (D1a), dialog semantics (D2) and motion (E1).
- Stage 6, missing actions hidden, not disabled: **Partly done**. Call renders only with a phone (`ResourceDetail.js:103-114`), but Directions renders for any address text, "Confidential - call hotline" included (`ResourceDetail.js:49-58`, `lib.js:25-31`). A3 shows Directions only when the record has coordinates or a street address, and Website only when present.
- Stage 6, Share and Save pills: **No**. Save is already the tick box that feeds the takeaway (A2, C3). Share needs a link to the place, and the app keeps places out of the URL on purpose (D1a): on a shared library computer, a place URL left in the browser's history tells the next person which service was looked up (a domestic-violence shelter, a clinic). The takeaway (print or photo) is how a place leaves a shared computer, and Call and Directions carry it on a phone. Revisit if the §6 usage test shows people trying to send places; the first step would be a zero-weight `navigator.share` of name, phone and address as text, with no URL.
- Stage 2, filters in the URL: **No**, for the same history reason. A reload, or a low-memory phone discarding the tab, still shouldn't lose them, so D1b keeps the category and radius in `sessionStorage` beside the ZIP (zero weight); the search text is left out on purpose, so the next person on a shared computer doesn't find "domestic violence" already typed.
- "Open now" filter (not in S1's stages; asked for by two reviewers): **Yes** (B3c), once A1b–A1d make the labels right. Even without the filter, open places come first when there is no location (B3f). Places whose hours we can't read stay reachable under their own heading.
- Spanish (not in S1): **Separate project** (§7, decision 18).
- "Open now" already on at the first visit (asked for by a reviewer): **No**. It would hide places whose hours we may have wrong, and a search for a known place would come back empty. Open places come first without it (B3f).
- Wheelchair filter (asked for by a reviewer): **No, for now**. None of the 267 live records says anything about access (S20), so a filter would have nothing to read. It is a question for the team (end of §7).
- Stage 8, date chips with a clear chip: **No, for now**. Zero events are scheduled (S6) and the window is 21 days, so a date filter would filter an empty or short list; revisit when events fill more than one screen.
- Stage 11, "free, 24/7" near the number: **Partly**. Show "24/7" next to a crisis number in the expanded list when that record's hours say so (B1d); the collapsed phone row has no room for it. Don't print "free": we don't hold that fact for each line, and a wrong "free" on a crisis line does harm.
- Dark-mode map (not in S1): **Keep** the `invert()` filter on the tile pane (`App.css:156-160`). There is no dark basemap without an API key (the comment at `App.css:156`), and a paid tile provider is out of scope. Its cost on pans wasn't measured (S3 ran in light mode); *Inferred, Low* that it matters, since the filter applies to one composited layer.

Scale note: the live site lists **267** resources (S3), not the 116 in `data/resources.json` that S2 counted. The 267 cards render in one flat list (*Observed, High*, S3). That explains why a far pin's card can sit 14,000+ px down the list, and probably the 87–131 ms long tasks on big re-renders (*Inferred, Medium*: we didn't profile where those tasks spend their time).

---

## 4. Cost: effort and page weight

No money changes hands on either route; the cost is worker runs and bytes on the user's phone.

**Our route (plan in §5).**
- Runs: run first 2 × S (Q0, C6), group A 23 × S (A1a, A1b, A1i, A1j, A1c, A1h, A1e, A1d, A1k, A1f, A1g, A2, A2b, A3, A3c, A3b, A4, A4b, A4c, A4d, A6, A7, A7b), B 27 × S (B1a, B1b, B1f, B1d, B1g, B1e, B1h, B1c, B2, B3a, B3b, B3e, B3i, B3c, B3f, B3g, B3h, B3d, B4, B4c, B4b, B5, B6, C5a, C5c, A5, A8), C 9 × S (C1, C2, C2b, C3, C4a, C4c, C4d, C4e, C5b; C4b was folded into B3d and C4a), D 6 × S (D1a, D1c, D1b, D2, D2b, D3), E 1 × S → 2 + 23 + 27 + 9 + 6 + 1 = **68 worker runs** before the bottom sheet; the bottom sheet is four more (F1a–F1d). Round 24 split the three largest items (A1c, B4, C5a) in two; the page works between the halves. Round 26 did the same to A1b, A3 and C2, and round 27 to B1d, and added B1f. Round 28 split A1d and added A1j (weeks of the month), A4d and B3i (requests that never answer). Round 31 added A7b (hours per service), and round 40 B1h (text and chat); D1a is counted under D but built after B3d.
- Bytes added, *Inferred, Medium*: about 4–7 KB of CSS before gzip (≈ 40–70 rules × ~100 B), roughly 1.5 KB gzipped: skeletons and motion (B1a, E1), the pin preview card and its rows (C4a, C4d), the bottom bar (C4c), the empty state and offline line (B3a, B3b), and the larger targets (B4, D2b). Q0 records the built CSS size; E1's check holds all CSS a cold public page loads to Q0's size, minus the admin stylesheet's built share that B5 measures (`adminCss`: the minified rules, about 16.7–16.9 KB, not the 21,692 B source file), plus 7 KB, so CSS added by any item from A to E counts. Bundled crisis numbers: the 22 crisis records in the live API (S8; 3 of them not in `data/resources.json`), reduced to name, phone and hours, are 1,709 B of JSON before gzip (counted 2026-12-11). The JS changes are small edits to existing components; no new npm dependency ships to the browser in groups A–E, and E1's check holds the cold page's JS to `mainJsLazyAdmin` + 10 KB (*Inferred, Medium*: hooks, windowing and history state are a few KB minified) and below Q0's `mainJs`. Q0's Playwright is a test-only dependency and never reaches the page.
- Network on first visit: lighter on phones; on desktop the only addition is the ZIP table the service worker stores for offline use (2.3 KB, B3e), on phones too. A cold visit at 390×664 today transfers 369,797 B, of which 147,881 B are four map tiles (S12); with B3d a phone that stays on the list fetches none, and B6 also keeps Leaflet (`leaflet.js`, 147,552 B minified, 42,661 B gzipped, S12) off the wire until Map is tapped. C1 mounts Community only when it's first opened, so a visitor who stays on Find makes no community requests (today's behaviour, `App.js:481`).
- Bytes removed: lazy-loading the admin console (B5) takes `AdminApp` + `components/admin/*` out of the public `main.js`, which is 561,727 B before gzip (S8) and 174,243 B transferred (S3). That includes the `read-excel-file` parser the import screen pulls in (`components/admin/reviewImport.js:2`; 48,019 B minified, about 14 KB gzipped), and a scratch build measured the whole move at 561,727 → 438,738 B before gzip (S14). *Observed, High*. The admin stylesheet (`admin/admin.css`, 21,692 B, `AdminApp.js:12`) also leaves `main.css`. `kcZips.json` is already split out (`UsagePage.js:6` loads `UsageMap` lazily), so it isn't counted.

**The other route (a UI motion library, e.g. Framer Motion, or a ready-made sheet component).** Not chosen: a motion library adds tens of KB of JS to every visit by people on limited data, and the patterns above need only CSS transitions plus a little state. Exact weight *?* (not measured; Implication, Medium). A drop-in sheet library is worth re-checking only if group F goes ahead.

---

## 5. Rebuild plan

Build order: **Q0 and C6 first** (the regression suite, and the usage tag, so §6 has a before-reading), then correctness, then first paint, then continuity, then history, then motion. Every item is one worker run, written in three parts: **Build.** says what to make, **Why.** gives the reason where the title doesn't, **Check:** lists what must pass. Nothing needs money or an outside account; one edit to a live record (Safe Place, B1g) is the owner's, in the admin page. **All 68 runs go one after another in the order listed here, never in parallel: most of them edit `App.js` or `App.css`, and each one's suite run proves the ones before it.** **Six safe points to release to the live site: after C6 (nothing a visitor can see changes; it starts the before-reading), after A7b, after B1c (the crisis numbers show even when the script or the list never arrives), after A8 (the first screen, plus the two small additions), after D1c and after E1.** In between, each item still passes the suite, but stopping there ships half a change; after C4a and before D1c, Back on the phone's Map side closes the preview card and the map together. Every unit-test command is `CI=true npm test` (plain `npm test` starts watch mode and never exits). Every check that adds a new UI state asserts the rendered text, not only the logic behind it. Accessibility isn't left to the end: each item's check covers the accessible names, focus and tap sizes of what it adds (B1b, B2, B3d, B4 and B4b already carry 44 px targets and names), and D2 and D2b are the last sweep over the sheet and the older controls. Every browser check is added to Q0's suite, and each item's run ends with the whole suite passing, so a later item can't silently undo an earlier one. The only exceptions are checks marked **Once:** they compare with the build before their own run, so they run in that run, their result is written in its notes, and they don't join the suite. When an item says it changes an earlier item's check, the suite holds the changed one from then on.

Why some checks measure element positions instead of CLS: the QA script's CLS counts only shifts with `hadRecentInput=false` (S3 method), so any shift within 500 ms of a tap or keypress is never counted. Every check that follows an interaction uses positions.

**Decisions 21–34 (§7) were all accepted on 2026-12-12, so build every item as written.** The table stays as a record of what each "no" would have changed:

| Item | What the owner decides | If no | What else changes |
|---|---|---|---|
| B1b | Short names under the crisis numbers (21) | Bare numbers, with full names for screen readers | B1f's links in the page itself show bare numbers too |
| B3f, B3g | Open places first, and the line at night (22) | A to Z as today, without the row that says the closest are closed; skip B3g | B3h follows B3c, and its check drops "B3g's line isn't there"; B4c drops its night-line check; C5a drops its Sunday 22:00 check; C5b picks a place past the 40th by name |
| C4c | The bottom bar replaces the nav while scrolled (23) | The bar sits above the nav | C4c's own check at 360×560 asks for at least 330 px of list, not 350: the nav keeps its 61 px |
| A2b | Who it's for, on the card (24) | Skip the card line; keep the "Can't call?" sentence | C4a's card and A5's text leave that line out |
| A5 | "Copy as text" before the map work (25) | Build it after group C | A8 follows C5c |
| A3, A3b | Directions open the bus route, or the walk when the visitor shared their location and it's under a mile (27) | Plain directions link | Nothing |
| D1b | Ticks survive a dropped tab on phones (28) | No ticks are kept | Nothing: D1b still keeps the ZIP, category and radius |
| A1h | "Call about beds" on shelters (29) | They say "Check hours" | Nothing: A1h still builds the one shared status, and B3h's row doesn't need the badge |
| A7, A1f | Search by ordinary words; a closed place says when it opens (30) | Whole-phrase search and "Closed now", as today | Without A1f, B3f sorts closed places by name and drops its Sunday 22:00 check, and A1g's check expects "Closed now". Without A1f, A7b's badges and C4a's card say "Dental: closed now" where they would name the next opening. Without A7, skip A7b, and B3c has the chip alone |
| A1g | "Holiday: call first" on six holidays (31) | Holidays read like any other weekday | B3c's "Check first" group has no `holiday` entries |
| A8 | "Something wrong here?" in a place's details (33) | Skip the item | Nothing |
| B1h | Text and chat for four crisis lines (34) | Calls only, as today | A5 exports `isPhone()` itself |
| B3h, B1e | The bed hotline on top under Shelter; the opened crisis list in groups (32) | The Shelter list starts with its first card; the crisis list is one run of rows | B3g's night line shows under Shelter too, and its check says so; B1c drops its check on groups |

**What visitors wait for.** The two roughest moments, a result on the phone's first screen (run 45) and Back that stays on the site (run 44), go live together with the fourth release, after run 53; Back from a pin's preview card follows in the fifth. The order is on purpose: a wrong "Open now" costs someone a bus fare and a closed door, and the first screen puts that very badge in front of everyone. Until round 40, Back waited for the fifth release; it moved up because B3d makes the map a main button on phones, and pressing Back there would have left the site. If visitors must feel a difference sooner, the third release (runs 26 to 33) is the one to move up: from group A it leans on A1a, A3, A4 and A4d alone.

**The run list.** One line per run, in build order. A number in the last column is the decision in §7 behind it (all accepted 2026-12-12).

| Run | Item | What | Decision |
|---:|---|---|---|
| 1 | Q0 | Commit the QA harness |  |
| 2 | C6 | Usage tag for the §6 test |  |
| | **Release** | the usage tag | |
| 3 | A1a | Test setup |  |
| 4 | A1b | Open status: time ranges |  |
| 5 | A1i | Open status: nights, seasons and bare start times |  |
| 6 | A1j | Open status: weeks of the month |  |
| 7 | A1c | Open status: hotlines, phone and appointments |  |
| 8 | A1h | Open status: beds, and one status everywhere | 29 |
| 9 | A1e | Events in Kansas City time, and their end |  |
| 10 | A1d | Open status: one shared clock, print refresh |  |
| 11 | A1k | Events and posts on the same clock |  |
| 12 | A1f | Say when it opens next | 30 |
| 13 | A1g | Holidays | 31 |
| 14 | A2 | Takeaway keeps every tick |  |
| 15 | A2b | Who it's for, on the card | 24 |
| 16 | A3 | Directions and the address rule | 27 |
| 17 | A3c | Phone links and the website |  |
| 18 | A3b | Distances only from a real origin | 27 |
| 19 | A4 | Load error vs no match + stale GPS |  |
| 20 | A4b | ZIP lookup |  |
| 21 | A4c | The rule for files loaded on demand |  |
| 22 | A4d | A request that never answers |  |
| 23 | A6 | Named pins, short keyboard path |  |
| 24 | A7 | Search finds ordinary words | 30 |
| 25 | A7b | A searched service shows its own hours | 30 |
| | **Release** | right answers | |
| 26 | B1a | Skeletons |  |
| 27 | B1b | Static crisis strip | 21 |
| 28 | B1f | Crisis numbers and the list before the script runs |  |
| 29 | B1d | Expanded crisis list |  |
| 30 | B1g | Safe Place, and the six printed crisis lines |  |
| 31 | B1e | Crisis list in groups | 32 |
| 32 | B1h | Text and chat with the crisis lines | 34 |
| 33 | B1c | Crisis drift guard |  |
| | **Release** | crisis numbers at once | |
| 34 | B2 | Location row |  |
| 35 | B3a | Count, empty state, search Enter |  |
| 36 | B3b | Offline line |  |
| 37 | B3e | Offline start after one visit |  |
| 38 | B3i | A page load that never answers |  |
| 39 | B3c | "Open now" filter |  |
| 40 | B3f | List order with no location | 22 |
| 41 | B3g | The line at night | 22 |
| 42 | B3h | One call for a bed | 32 |
| 43 | B3d | List/Map switch on phones |  |
| 44 | D1a | History for sheets |  |
| 45 | B4 | First card above the fold on phones |  |
| 46 | B4c | Settled location row and short screens |  |
| 47 | B4b | Phone on its side, larger text |  |
| 48 | B5 | Lazy admin |  |
| 49 | B6 | Lazy map |  |
| 50 | C5a | Windowed list |  |
| 51 | C5c | Where the phone-only and call-first groups sit |  |
| 52 | A5 | Copy the list as text | 25 |
| 53 | A8 | "Something wrong here?" | 33 |
| | **Release** | first screen on phones, Back works | |
| 54 | C1 | Keep tabs mounted |  |
| 55 | C2 | Map keeps its view |  |
| 56 | C2b | You are here, and a quieter map |  |
| 57 | C3 | Takeaway as overlay |  |
| 58 | C4a | Phone pin preview on the map |  |
| 59 | C4c | Phone bottom bar | 23 |
| 60 | C4d | Shared-address rows in the preview |  |
| 61 | C4e | Group pins that would overlap |  |
| 62 | C5b | Jump to a far card |  |
| 63 | D1c | Back on the phone's map |  |
| | **Release** | nothing gets lost | |
| 64 | D1b | Remember the ZIP, category and radius for the tab | 28 |
| 65 | D2 | Dialog semantics and one main action |  |
| 66 | D2b | Tap targets |  |
| 67 | D3 | Card tap opens the place on phones |  |
| 68 | E1 | Motion tokens |  |
| | **Release** | everything | |

**Run first**
- **Q0 Commit the QA harness** (new `e2e/`, from `design/research/2026-12-11-smoothness/qa/scripts/`).

  **Build.** Move S3's scripts into `e2e/` with a `requirements.txt` (Python Playwright) and one runner, `e2e/run.sh <base-url>`, that runs every check against a Vercel preview deploy or the live site with S3's throttling and with `/api/usage` POSTs aborted (S3 method). It also builds the client once and writes the built `main.js` and `main.css` byte sizes to `e2e/baseline.json` as `mainJs` and `mainCss`; B5 and E1 compare against them, and no later item overwrites them. It also records `firstVisitBytes`: what a fresh phone profile transfers, page and service worker together (`qa/scripts/first-visit-bytes.cjs`, with the worker's requests added).

  **Why.** Today S3's scripts exist only in a session scratchpad (QA-REPORT.md:3) plus the copy beside this study.

  **Check:** `e2e/run.sh https://checkpointkc.com` exits 0 and reproduces S3's baselines: at least 200 cards (S3 saw 267; the live count moves as admins edit records), 0 cards above the fold at 390×664, tab switch scrollTop 3000→0, Back from a detail → `about:blank`; `e2e/baseline.json` exists with both sizes and `firstVisitBytes`. These baseline assertions are flipped to the target values by the items that fix them.
- **C6 Usage tag for the §6 test** (`MapView.js` pin handler, `client/src/usage.js`, `server/controllers/usageController.js:23-26` and its summary, the admin usage view, root `package.json`). As built: the list of kinds and `pinFunnel` live in the new `server/usageFunnel.js`, which doesn't load the database, so the test can import them; the controller reads both from there.

  **Build.**
  - Record a new kind `pin`, labelled with the resource id, when a place is chosen from a map pin (the existing `open` still fires).
  - `device` is stored only on `visit` rows (`usage.js:128`), so one `GROUP BY sid` query returns per-session rows (device, and the set of `open`, `detail`, `pin`, `call`, `directions` events with their resource ids), and a pure function `pinFunnel(rows)` computes §6's N and M.
  - The funnel ignores event order on purpose: `track()` sends no client timestamp or sequence (`usage.js:134-140`), queued batches are sent without waiting for each other (`usage.js:100`), and each row gets the server's time on insert, so order within a session isn't reliable.
  - List "Details" records only `detail`, never `open` (`ResourceList.js:147` → `App.js:362-364`), so N counts all three ways of opening a place.
  - No Postgres test harness (`database.js:44` needs `DATABASE_URL`); add a `test:server` script running `node --test 'server/**/*.test.js'` (on Node 24 a bare `node --test server/` fails: it treats the folder as one test file).
  - A phone session is one whose `visit` row has `device = 'mobile'` (`usage.js:61-68`); tablet and desktop sessions are left out.

  **Why.** `track()` carries only `label`/`n`/`area` (`usage.js:133`), and `open`'s label is the resource id that the admin joins on (`usageController.js:160`), so a new kind is cleaner than overloading a field.

  **Check:**
  - [ ] `npm run test:server` passes with this fixture: phone sessions A (`open` only), B (`detail` only, the list Details path), C (`pin` and `detail` on the same id), D (`pin` only, an accidental tap), F (`pin` and `call` on the same id), G (`pin` and `directions` on the same id), H (`detail` stored before `pin` on the same id, as an out-of-order batch would leave it), I (`pin` on one id, `detail` on another), desktop session E and tablet session T (each `pin` and `detail`) → N = 8, M = 4 (C, F, G, H)
  - [ ] on a local build started with `REACT_APP_USAGE_DEV=1` (tracking is off on localhost otherwise, `usage.js:31-36`), a pin tap sends `pin` with the resource id in the `/api/usage` payload
  - [ ] the live summary returns N and M
  - Note: Honest limit: the SQL itself is smoke-checked against the live database, not unit-tested. As built (2026-12-12): it was also run once on a throwaway local Postgres 17 with `server/schema.sql` and the fixture above sent through `ingest`, and `summary` returned N = 8, M = 4; the live check stays for the release.

**Group A — wrong answers (fix before polish)**
- **A1a Test setup** (`client/package.json`, `client/src/App.test.js`, new `client/src/__fixtures__/resources.live.json`).

  **Build.** `client/src/App.test.js` is the Create React App placeholder (it looks for "learn react" text, which the app doesn't have), so it fails today; replace it with a render smoke test. react-leaflet 5 and axios 1.13 ship as ESM, which Create React App's Jest won't transform, so set `jest.transformIgnorePatterns` in `client/package.json` and mock `leaflet` in the smoke test. Copy the frozen list `design/research/2026-12-11-smoothness/qa/fixtures/resources-2026-12-12.json` (the live `GET /api/resources` of 2026-12-12, 267 records) as the test fixture, not a fresh download: every count and id in this plan was read from that file, so an admin edit in the meantime can't fail a correct build. Only B1b and B1c read the live list.

  **Check:** `CI=true npm test` passes; the smoke test renders the Find and Community tab labels; the fixture holds exactly 267 records.
- **A1b Open status: time ranges** (`client/src/lib.js:208-236`, new `client/src/lib.test.js`). As built: the parser is its own file, `client/src/hours.js`, handed on through `lib.js`; `openStatus(hours, clock)` returns an object, `{ status }` plus the flags later items add, and `client/src/testClock.js` gives the tests Kansas City times under any `TZ`.

  **Build.**
  - Pair each day group with its own time range ("Mon-Fri 9:30am-2:30pm or Sat 9:30am-11:00am" is two pairs, not the union of days with the first range) and evaluate every pair in a segment, not only the first.
  - A segment with a time range but no days takes the days of the nearest earlier segment that has any, "daily" included: "Drop-in 11:00am-2:30pm" (id 84), "check in 3:30pm-5:00pm" after "Intake daily" (id 47), "Lunch" two segments after "Mon-Fri" (id 11). When no earlier one has days it is `check`, but only during its own hours.
  - A segment with no time at all ("Laundry Tue-Thu") is skipped.
  - A1i adds overnight ranges; until then one is `check`.
  - A place within 60 minutes of its closing time still reads `closing` (`lib.js:196,229`), unless another range of the same day carries on past that time (id 84 at 14:00: one range ends at 14:30 and the next starts there).
  - When segments disagree at one moment, open wins over `check`, and `check` over `closed`.
  - Parse exclusions written "closed X-Y" or "closed for <word> X-Y". An exclusion applies only to the segment it is written in, so another segment that is open at that time still makes the place open.
  - Hours that name a week of the month ("2nd & 4th Tue") stay `check` as a whole, as today (`lib.js:193,211`), until A1j.
  - Evaluate in Kansas City time (`America/Chicago` via `Intl.DateTimeFormat`), not the browser's (`lib.js:213-214` uses local `getDay`/`getHours`).
  - Build one formatter once, at module load: each tick computes Kansas City's weekday and minute once and `openStatus(hours, clock)` takes those numbers. A `timeZone` formatter built on every call would mean 267 builds per full-list render (measured on Node 24 on a Mac: 267 builds 5.6–5.8 ms vs one cached formatter 0.23–0.26 ms, median of 7; at S3's 4× CPU about 23 ms of C5a's 50 ms budget; S11, `qa/scripts/s11-intl.cjs`).

  **Check:**
  - [ ] `CI=true npm test` passes, with cases: Swope "Mon-Fri 8:30am-12:00pm & 1:00pm-4:00pm" at Mon 14:00 → `open` and Mon 12:30 → `closed`
  - [ ] Catholic Charities "(closed 12:00pm-1:00pm)" (`data/resources.json:2050`) at Mon 12:30 → `closed` and Mon 10:00 → `open`
  - [ ] plain "24/7" → `always`
  - [ ] live records in A1a's fixture (S8): Village Presbyterian (id 220) at Sat 13:00 → `closed`, Veterans Community Project (id 76) at Fri 12:45 → `open` (Friday's own range ends at 12:00, but its "VSO Mon-Fri 8:00am-2:30pm" segment is open; the lunch exclusion stays in its own segment) and at Sat 10:00 → `closed`
  - [ ] a written case "Mon-Fri 9:00am-4:00pm (closed for lunch 12:30pm-1:00pm)" at Mon 12:45 → `closed` and Mon 13:15 → `open`
  - [ ] Youth Resiliency Center (id 84, "Mon-Fri 2:30pm-6:30pm; Drop-in 11:00am-2:30pm") at Mon 12:00 → `open`
  - [ ] every resource's hours, both the 116 in `data/resources.json` and every record in the fixture, run through `openStatus` without throwing
  - [ ] with `TZ=UTC`, Swope at 2026-12-14T16:00Z (Mon 10:00 in Kansas City) → `open`
  - [ ] id 84 at Mon 14:00 → `open`, at Mon 18:00 → `closing`; id 76 at Fri 11:30 → `open` (its VSO hours run to 14:30)
  - [ ] Shelter KC (id 47, "Intake daily 9:00am-3:00pm; check in 3:30pm-5:00pm") at Mon 15:45 → `open`, 16:15 → `closing`, 15:10 → `closed`; Neighbor2Neighbor (id 11, "Mon-Fri …; Breakfast …; Lunch 10:30am-11:45am") at Sun 11:00 → `closed` and at Mon 11:00 → `closing`. Over a whole week in 15-minute steps these two, and id 84 above, are the only records the day rule changes (S26; corrected when built: id 84's drop-in hours take their days by the same rule)
- **A1i Open status: nights, seasons and bare start times** (`client/src/lib.js`, `client/src/lib.test.js`). After A1b.

  **Build.**
  - A range that ends before it starts runs past midnight and is `check`, never `open` or `closed`, with `overnight: true` so B3g can list it at night. Only two live records have one, both conditional: Project 10/20 (id 234, "Dec 1-Mar 31, nightly 6:00pm-8:00am") and Willa Gill Center (id 237, "… overnight shelter in severe weather (doors 6:30pm-7:00am when open)").
  - A season written in front of the days ("Dec 1-Mar 31, …", id 234 only) is read before them and may wrap the new year. Out of season the status is `closed` with `season: true`, no `overnight` and no next opening, and the badge reads "Closed for the season"; in season the rest is read as usual.
  - A night belongs to the date it starts on, so after midnight an overnight range takes its weekday and its season from the day before (April 1 at 3 am is still March 31's night, December 1 at 3 am is not yet in season).
  - A start time with no end ("Dinner Mon & Fri 7:30pm", "Lunch 12:00pm (limited)") makes the place `check` for the two hours from that start on its days, never `closed` (two hours is our choice, long enough for a meal line or a sign-up).

  **Check:**
  - [ ] ids 234 and 237 on Mon 2027-01-11 at 3:00, 12:00 and 22:00 → `check` with `overnight: true`
  - [ ] id 234 on 2027-07-15 at 22:00 → `closed` with `season: true` and no `overnight`, and on 2027-01-15 at 22:00 → `check` with `overnight: true`; its first and last nights (Dec 1 and Mar 31 at 22:00) are in season
  - [ ] id 234 on 2027-04-01 at 3:00 → `check` with `overnight: true`, at 9:00 and 22:00 → `closed` with `season: true`; on 2026-12-01 at 3:00 → `closed`
  - [ ] start times with no end (S21): Hope City (id 128) at Mon 19:45 and Wed 13:15 → `check`, at Mon 12:30 → `closing` (lunch ends at 13:00), at Mon 16:00 → `closed`; TLFRC Emancipation Station - Meals (id 16) at Mon 12:05 → `check`, Mon 8:45 → `open` and Mon 9:00 → `closing`; Shelter KC (id 47) at Mon 10:00 → `open`, 20:00 → `closed`
  - [ ] A1b's cases still pass
- **A1j Open status: weeks of the month** (`client/src/lib.js:187-211`, `client/src/lib.test.js`). After A1i.

  **Build.**
  - Today one marker anywhere ("1st", "second", "of each month") makes the whole text `check` (`CONDITIONAL`, `lib.js:193,211`). Drop that and read the marker where it stands, per segment, from Kansas City's date.
  - "1st", "2nd", "3rd" and "4th" (or the words) right before a weekday mean that weekday in that week of the month, and only then: "2nd & 4th Tue", "1st, 2nd & 3rd Wed", "1st Saturday of each month". On every other date the segment is simply not on. Never read it as every Tuesday.
  - "except 2nd Sat" and "closed 4th Wednesday of each month" take that date out of their own segment.
  - A bracket with its own week and its own hours replaces the segment's hours on that date: "Sat 9:00am-11:00am (3rd Sat 10:00am-12:00pm)".
  - "last 2 weeks of the month", "every other", "biweekly" and "monthly" without a week stay `check`, but only during their own hours on their own days; outside them the segment is closed, with no next opening.
  - "first" or "1st" with no weekday after it is no marker: "(first 30 people each day)", "(first come, first served)".
  - A start time with no end keeps A1i's two hours, on those dates only.

  **Why.** 25 of the 267 records name a week of the month, 18 of them food. Today every one reads "Check hours" at every hour: the Vibrant Health clinic (id 231) on a Monday at 10:00, though "Mon-Fri 8:00am-5:00pm" is plain, and a 3rd-Saturday pantry (id 213) on a Monday, when it can't be open (S24, `qa/scripts/month-weeks.mjs`, which prints today's status beside the planned one). Read carelessly, "2nd & 4th Tue" would say "Open now" on a 1st Tuesday, the costly mistake.

  **Check:** `CI=true npm test` passes, with cases
  - [ ] id 231 at Mon 2026-12-14 10:00 → `open`, at Sat 2026-12-12 9:00 → `open` and at Sat 2026-12-19 9:00 → `closed`
  - [ ] id 213 at Mon 2026-12-14 10:00 → `closed`, at Sat 2026-12-19 10:30 → `open`, at 11:00 → `closing` and at Sat 2026-12-12 11:00 → `closed`
  - [ ] id 201 ("2nd & 4th Thu 4:00pm-8:00pm") at 17:00 on the five Thursdays of 2026-12 (3, 10, 17, 24, 31) → closed, open, closed, open, closed
  - [ ] id 133 ("except 2nd Sat") at 10:30 on 2026-12-12 → `closed` and on 2026-12-19 → `open`; id 85 at 10:00 on Wed 2026-12-23 → `closed` and on Wed 2026-12-16 → `open`
  - [ ] id 97 on Sat 2026-12-19 at 9:30 → `closed`, 10:30 → `open` and 11:30 → `closing`, and on Sat 2026-12-12 at 9:30 → `open`
  - [ ] id 123 ("last 2 weeks of the month") at Tue 10:00 → `check` and at Sun 10:00 → `closed`
  - [ ] ids 107 and 187 ("first 30 people", "first come") at Mon 2026-12-14 9:00 → `open` (107) and Wed 2026-12-16 18:00 → `closing` (187)
  - [ ] id 98 ("1st Saturday of each month from 9:00am") on 2027-01-02 at 10:00 → `check`, and on 2027-01-09 at 10:00 → `closed`
  - [ ] over the whole of December 2026, hour by hour, id 123 is the only one of the 25 that is `check` at a moment outside the two hours after a bare start time; A1b's and A1i's cases still pass
- **A1c Open status: hotlines, phone and appointments** (`client/src/lib.js`, `components/ResourceList.js` OpenBadge `:6-13`, `TakeawayView.js` statusWords `:28-35`, `client/src/lib.test.js`). As built: the badge's and the printout's words come from `statusLabel()` and `printLabel()` in `client/src/hours.js`, which replace the takeaway's `statusWords`; render tests are in `client/src/status.test.js`.

  **Build.**
  - Treat a 24/7 item as always-open only when it isn't a hotline or phone segment.
  - When the *only* hours item is a 24/7 hotline (four confidential domestic-violence shelters plus The LIGHT House youth service, S8; `data/resources.json:1975`: "24/7 hotline"), return a new `hotline` status.
  - In the same way, a segment marked "by phone only", or one that asks for an appointment in any wording ("by appointment", "appointment only", "appointments required", "call for appointment": 29 live hours strings, S8, `qa/scripts/live-counts.py`; "no appointment" says the opposite and doesn't count), never reads open: while its range is current the status is `phone` or `appointment`, and the badge says "By phone" or "By appointment" (hours that are nothing but an appointment note with no time, "By appointment", "Call for appointment" or "Weekdays by appointment", 14 live records, read `appointment` at every hour; S8: Visitation Parish, id 266, "Mon-Fri 8:00am-5:00pm (by phone only)" at 5141 Main Street reads "Open now" today; The Prosperity Center, id 265, and Village Presbyterian, id 220, are by appointment).
  - Hours are split into segments on `;` (`lib.js:217`), so a note at the end of the string lands in the last segment only; it is read as covering the whole string when its own segment names no service of its own, and then applies to every segment that names none either. So Vibrant Health – Central Clinic (live id 229, "Mon & Fri 8:00am-5:00pm; … Sat 8:00am-12:00pm (appointments required)"), Reconciliation Services (id 93) and The Prosperity Center (id 265) read "By appointment" on weekdays too.
  - A request to register, sign up or order before coming counts the same way: the status is `appointment` with `signUp: true`, and the badge and the printout read "Sign up first". Two hours strings ask for it: Stilwell Baptist Pantry's "(drive-thru; call that day to pre-register)" (id 216), where what stands after the last `;` is the note alone, so it covers the Tuesdays and the Thursdays by the rule above, and "Pre-order required - call ahead" (id 116), which has no times and so reads it at every hour. Sign-up with a clock time of its own happens at the door and doesn't count ("sign-up 1:00pm", id 128; "register 10:30am", id 242). "By appointment only (sign up online)" (id 204) stays "By appointment" (`SIGN` and `asks_sign` in `qa/scripts/notes-outside-hours.py`, S34).
  - A segment that names its own service keeps its own reading: Shawnee Community Services' "walk-in (bread and perishables)" (id 211) stays open, ReNewed Hope's note sits in a segment that names the drive-through (id 207, "…; Drive-through Thu 6:00pm-6:30pm (appointment only)"), so its Tuesday and Thursday pantry hours stay open, and a note written in any segment but the last stays with that segment (Bishop Sullivan, id 23, where it is in the first).
  - When a place has drop-in hours and a 24/7 hotline (two live records: Relentless Pursuit, id 46, and Sheffield Place, id 162), its status stays `closed` outside the drop-in hours, and `openStatus` also returns `hotline: true`, so the badge reads "Closed now · Hotline 24/7" and B3c keeps it reachable.
  - When segments disagree at one moment, the first of these wins: `always`, `open` or `closing`, `check`, `appointment`, `phone`, `closed`.
  - Beside segments with hours, an appointment note with no time counts only on the weekday it names, all that day ("Tue by appointment", id 97), and decides nothing when it names none ("pantry boxes by appointment", id 211).
  - `OpenBadge` and the takeaway's `statusWords` get words for each new status in this run.
  - This run reads the hours field alone. A request for an appointment written in the description or eligibility is A1h's, because `openStatus` never sees those.

  **Why.** The two errors cost different amounts. A wrong "Open now" can cost a bus fare and a turned-away walk-in at a clinic; a wrong "By appointment" costs one phone call.

  **Check:**
  - [ ] `CI=true npm test` passes, with cases: Relentless Pursuit "Tue, Wed, Fri & Sat 11:00am-4:00pm; hotline 24/7" at Sun 22:00 → `closed` with `hotline: true` and at Tue 12:00 → `open`
  - [ ] Sheffield Place (id 162) at Sun 22:00 → the same `closed` with `hotline: true`
  - [ ] "24/7 hotline" → `hotline`
  - [ ] id 266 at Mon 10:00 → `phone`
  - [ ] id 265 at Sat 9:00 → `appointment` and at Mon 10:00 → `appointment` (the trailing note covers the unnamed weekday segment)
  - [ ] Vibrant Health (id 229) at Mon 10:00 → `appointment`
  - [ ] Reconciliation Services (id 93) at Mon 11:00 → `appointment`
  - [ ] Shawnee Community Services (id 211) at Mon 11:00 → `open`
  - [ ] St. Paul's (id 97) at Tue 10:00 → `appointment`, at Wed 18:00 → `open` and at Sun 22:00 → `closed`; id 211 at Sun 22:00 → `closed`, not `appointment`; Uzazi Village (id 158) on Fri 2026-12-11 at 10:00 → `open` (the pantry) and at 19:00 → `appointment` (the clinic's 2nd Friday)
  - [ ] ReNewed Hope (id 207) at Tue 10:30 → `closing`
  - [ ] id 220 at Sat 10:00 → `appointment`
  - [ ] La Clinica (live id 30, `data/resources.json:730`, "Fri 9:00am-4:30pm (appointment only)") at Fri 10:00 → `appointment` (today `open`)
  - [ ] Bishop Sullivan Center – Troost (id 23, "Mon-Thu 9:00am-4:30pm (call for appointment); Food Pantry Mon-Thu 9:00am-12:00pm") at Mon 10:00 → `open` (the pantry segment is walk-in) and at Mon 14:00 → `appointment`
  - [ ] "By appointment" (id 178), "Call for appointment" (reStart, id 45) and "Weekdays by appointment" (id 129) → `appointment` at Mon 10:00 and at Sun 22:00, and reStart's badge and printout read "By appointment"
  - [ ] id 216 on Thu 2026-12-17 at 18:30 and on Tue 2026-12-08 at 15:00 → `appointment` with `signUp: true`, badge and printout "Sign up first", and on Wed 2026-12-16 at 15:00 → `closed`; id 116 the same badge at Mon 10:00 and Sun 22:00; id 204 reads "By appointment"; ids 128 and 242 never have `signUp`
  - [ ] Tiny Pantry Times (id 219, "Open daily; no appointment") is never `appointment`
  - [ ] A1b's cases still pass
  - [ ] render tests show the list badge and the takeaway status both reading "Hotline 24/7" for a hotline-only record, and Relentless Pursuit's badge at Sun 22:00 reading "Closed now · Hotline 24/7"
- **A1h Open status: beds, and one status everywhere** (`client/src/lib.js`, `components/ResourceList.js` OpenBadge `:6-13`, `TakeawayView.js:28-35,149`, `ResourceDetail.js`, `MapView.js` popup, `client/src/lib.test.js`). As built: `placeStatus` is in `client/src/status.js`, and the words that name a service (to tell "Water assistance by appointment" from a sentence about the whole place) are in `client/src/services.js`, learned from the loaded list's `services` fields as the study's `SERVICES` was; both are handed on through `lib.js`.

  **Build.**
  - When a record's hours begin "Call for availability" or "Call for intake" and it is a shelter (type `shelter`, or any type but `crisis` with "Shelter" among its services), the status stays `check` with `beds: true`, and the badge reads "Call about beds" instead of "Check hours": 13 shelters and 3 youth shelters (live ids 43, 44, 48, 49, 50, 52, 54, 79, 80, 82, 159, 160, 235, 236, 256, 257).
  - The badge never says "open", because we don't know whether a bed is free.
  - The same goes for the 52 records whose hours are just "Call for hours" (46 outside crisis, 45 of them with a phone): with a phone they get `askHours: true`, and the badge and the printout read "Call for hours", which says what to do, instead of "Check hours".
  - `openStatus(hours, clock)` stays the hours parser, and a thin `placeStatus(resource, clock)` on top of it returns `{status, hotline, overnight, season, beds, askHours, signUp}` and sets `beds` from the record's type and `askHours` from its phone.
  - `placeStatus` also reads the description and eligibility, sentence by sentence, because some records ask for an appointment only there (`NEEDS` and `note` in `qa/scripts/notes-outside-hours.py`, S32). A sentence that asks for one and names no service and no weekday speaks for the whole place: `open` and `closing` become `appointment`, and no range counts as a walk-in opening (A1f). Women's Employment Network (id 179, hours "Mon-Fri 9:00am-4:00pm", description "Call for an appointment or email from the website.") then reads "By appointment".
  - A sentence that names a service ("Water assistance by appointment", id 100) leaves the place's own status alone; A7b uses it when that service is searched. "Appointments encouraged" (id 197), "Walk-ins and appointments available" (id 21) and "Without an appointment you get…" (id 212) ask for nothing.
  - A sentence there that asks people to sign up first (A1c's rule) and names no service does the same with "Sign up first": the Hope Distribution Center (id 103, hours "Mon, Tue & Fri 9:00am-3:00pm", eligibility "sign-up required") would otherwise read "Open now". "No sign-up or registration needed" (id 110), "Register for a Link2feed card" (id 207) and "Apply online" (id 163) don't ask for it before a visit.
  - "Call or check before going" in the description turns `open` and `closing` into `check`, and gives no opening time (one record: the Washington Square Park dinner, id 18, canceled during this summer's World Cup).
  - Everything on screen and on paper reads `placeStatus`: `OpenBadge` takes the `resource` instead of its hours in the list, detail sheet and map popup, and so does the takeaway's `statusWords`.
  - A place with drop-in hours and a 24/7 hotline (A1c) shows the hotline in its detail sheet as its own line, "Hotline: 24/7", under the hours.
  - The printout's crisis heading drops "— 24 hours" (`TakeawayView.js:149`); each printed line shows "24/7" only when its own hours say so, else its hours text.

  **Why.** A shelter that says to call isn't unclear, it is asking for a phone call. The hours text can't decide this alone: a shelter and the Hotline for the Homeless both say "Call for availability" (`data/resources.json:1048,1448`). The heading changes because the always-featured Hotline for the Homeless (`lib.js:66`) isn't a 24-hour line.

  **Check:**
  - [ ] "Call for availability" on a shelter (id 43) and "Call for intake" (id 50) → `placeStatus` gives `check` with `beds: true`, and the badge and the printout read "Call about beds"; the Hotline for the Homeless (id 60, a crisis line) keeps `check` alone; a made-up `health` record with "Call for intake" and no Shelter service gets no `beds` and reads "Check hours"; "Call for hours" with a phone gives `askHours: true` and reads "Call for hours", without one "Check hours"
  - [ ] A1b's and A1c's cases still pass
  - [ ] id 179 at Tue 10:00 → `appointment`, badge and printout "By appointment"; id 103 at Tue 10:00 → `appointment`, badge and printout "Sign up first"; id 18 at Tue 19:00 → `check`; id 110 has no `signUp` and ids 163 and 207 have the status their hours alone give; ids 21, 100 and 197 at Tue 2026-12-15 17:30 and Wed 2026-12-16 11:30 have the status their hours alone give
  - [ ] over the fixture, at every hour of the week from Mon 2026-12-14, `placeStatus` and `openStatus` give a different status at ids 18, 103 and 179 only
  - [ ] Relentless Pursuit's detail sheet shows the line "Hotline: 24/7"
  - [ ] the rendered takeaway's crisis heading contains no "24 hours", and Hotline for the Homeless's printed line contains "Call for availability"
- **A1e Events in Kansas City time, and their end** (`EventsList.js:9-25,48,56-65`, `server/controllers/communityController.js:92-94`, `client/src/lib.js`, `client/src/lib.test.js`).

  **Build.**
  - After A1b, before A1d.
  - A1b's Kansas City day also sets the events' times and day headers, which follow the browser's zone today (`EventsList.js:9-25`), and ends events that have no end time: an event with no `endsAt` is over once its start's Kansas City date is before today's, so a clinic bus listed only as "starts 10:00" stays up all of its day (it may run until evening) and is gone the next.
  - The server's query also requires `starts_at` within the last 48 h for a row with no `ends_at`, computed in JS and passed as an ISO parameter as `from` and `to` already are (`communityController.js:92-94`), so no engine date function is needed.
  - The client applies `eventOver(event, now)` from `lib.js` (an event with an `endsAt` is over once that time has passed; one without, by the Kansas City day rule above) to the fetched list, the saved copy and, as C1 does for expired posts, each time Events is shown; A1d keeps it true while the list stays on screen across midnight.

  **Why.** Today an event with no end time never ends: the server keeps any row with no `ends_at` whose start is before the window's end (`communityController.js:93`), and the client filters only its saved copy, by `endsAt` (`EventsList.js:48`). The 48 h bound is coarse on purpose: the server has no Kansas City formatter, and a Kansas City day is 25 hours long on the fall-back Sunday, so a 24 h bound would drop an event that started at 00:05 that day while it is still that day.

  **Check:**
  - [ ] in Playwright with `timezoneId: 'UTC'`, the page's time fixed at 2026-12-14T15:00Z (Mon 9:00 in Kansas City) and `/api/community/events` answering a fixture, an event starting 2026-12-14T18:00:00Z shows "12:00 PM" under "Today", and one starting 2026-12-15T04:30:00Z (Mon 22:30 in Kansas City) also sits under "Today", not "Tomorrow"
  - [ ] in the same fixture, a start-only event at 2026-12-13T18:00:00Z (Sun 12:00 in Kansas City) is not shown, and a start-only event at 2026-12-14T14:00:00Z (Mon 8:00, earlier today) shows under "Today"
  - [ ] `eventOver` unit cases: no `endsAt`, start Sun 23:30 Kansas City, now Mon 00:10 → over
  - [ ] start Mon 8:00, now Mon 21:00 → not over
  - [ ] against a local server (the server has no test harness: Postgres via `DATABASE_URL`, `server/database.js:2,20`; `npm run db:schema`, then insert rows and `curl`), `GET /api/community/events` leaves out a row with no `ends_at` that started 50 h earlier and keeps one that started 25 h earlier
- **A1d Open status: one shared clock, print refresh** (`client/src/lib.js`, `components/ResourceList.js:7`, `TakeawayView.js:95,118,137`, `App.js:224-228`, `client/src/lib.test.js`). As built: the store and its hooks (`useOpenStatus`, `usePrintStatus`, `useKcDate`, and `useClock` for A1k) are in `client/src/clock.js`, tested in `client/src/clock.test.js`.

  **Build.**
  - Give the status badges (`ResourceList.js:7`) and the takeaway's status lines (`TakeawayView.js:118,137`) one shared clock: a module-level timer that ticks each minute while the page is visible and on `visibilitychange`, read through a small `useOpenStatus(resource)` hook whose `useSyncExternalStore` snapshot is a string, the badge's words from `placeStatus(resource, clock)`, not the time and not a new object (an object would differ on every read and loop).
  - A badge then re-renders only when its own words change, and a tick that flips nothing commits nothing (today status is computed only at render, so a badge stays "Open now" past closing time).
  - The clock lives in the badges, not in App state: a `now` in App would re-render all 267 cards every minute, the full-list render that already costs 87–131 ms at 4× CPU (S3 §H).
  - The store also re-reads the clock on `beforeprint`, and the takeaway's Print button (`TakeawayView.js:95`) re-reads it before calling `window.print()`, both inside `flushSync`: when a React click handler calls `window.print()`, `beforeprint` fires inside that handler, and a plain store update would commit only after the print preview is built (*Observed (jsdom), High*: with a `useSyncExternalStore` line and `window.print` stubbed, print saw "Open now" without `flushSync` and "Closed (as of printing)" with it, S11, `qa/scripts/s11-flush.cjs`; headless Chromium can't drive a real print dialog).
  - The printout's date goes the same way: `printedOn` is formatted in the browser's zone at render (`TakeawayView.js:38-40`), so on a UTC computer a Monday-evening printout is dated Tuesday above Monday's statuses; it is formatted with A1b's Kansas City formatter from the same store, so it is re-read on print.

  **Why.** Split from A1b so a failure in the React half doesn't redo the parser. The print refresh means the takeaway's "(as of printing)" is true when printing comes long after opening: today the takeaway computes status once at render (`TakeawayView.js:118`), and neither its Print button (`:95`) nor the `beforeprint` handler (`App.js:224-228`) refreshes it.

  **Check:**
  - [ ] `CI=true npm test` passes: with fake timers and the fixture's list rendered under a React `<Profiler>`, advancing the clock one minute from Mon 10:00 (no status flips) records zero commits, which an App-level `now` would fail
  - [ ] advancing it to Mon 12:30 inside one `act()` with no other input turns Swope's badge to closed, and a render counter on each badge shows Swope's badge rendered exactly once more and every badge whose status didn't flip between 10:00 and 12:30 zero times (a whole-list commit count would depend on how the test advances time)
  - [ ] with the takeaway rendered for Swope at Mon 10:00, setting the system time to Mon 12:30 without running timers (`jest.setSystemTime`) and dispatching `beforeprint` makes its line read "Closed (as of printing)"
  - [ ] with `window.print` stubbed to record the takeaway line's `textContent` at the moment it is called, the same setup and a click on "Print this page" records "Closed (as of printing)" (without `flushSync` it records "Open now")
  - [ ] with `TZ=UTC`, the takeaway rendered at 2026-12-14T23:00Z (Mon 17:00 in Kansas City), then `jest.setSystemTime` to 2026-12-15T06:30Z (Tue 00:30) and a click on Print, records "Tuesday, December 15" in the heading when `window.print` is called
  - [ ] with `TZ=UTC`, the takeaway rendered and printed at 2026-12-15T03:00Z (Mon 21:00 in Kansas City) records "Monday, December 14" (today's code and a browser-zone refresh both record Tuesday)
- **A1k Events and posts on the same clock** (`EventsList.js:56-65`, `CommunityPosts.js:18-26,55`). After A1d. As built: the three checks are in `client/src/community.test.js`.

  **Build.** The events list reads A1d's store, through a snapshot that is Kansas City's date plus the number of loaded events `eventOver` marks over at that tick, so it re-renders only when an event ends or the day turns (the list is short, 0 live events today, S6, so checking each event every minute costs nothing measurable): its grouping today depends only on the events and the category (`EventsList.js:56-65`), so with C1 keeping Events mounted, a list left on screen past midnight keeps yesterday's start-only event and its "Today" header. Posts read the store the same way, through the number of loaded posts whose `expiresAt` has passed, so a closure notice that ends at noon leaves the screen by 12:01; today it stays until the tab is left (`CommunityPosts.js:18-26,55`), though the server would no longer send it (`communityController.js:272`).

  **Check:**
  - [ ] with fake timers, a post expiring at 12:00 is on screen at 11:59 and gone at 12:01 with no input
  - [ ] with fake timers, Events rendered at Mon 23:59 Kansas City with a start-only event at Mon 20:00 and one at Tue 10:00, advancing to Tue 00:01 with no other input removes the Monday event and moves the Tuesday one from "Tomorrow" to "Today"
  - [ ] an event Mon 10:00–12:00 rendered at 11:59 is gone at 12:01 with no other input
- **A1f Say when it opens next** (`client/src/lib.js`, `components/ResourceList.js` OpenBadge, `ResourceDetail.js`, `client/src/lib.test.js`). As built: `nextOpening` is in `client/src/hours.js` and answers `{ day, minutes, today }`, `{ only: 'appointment' | 'signUp' | 'phone' }` or nothing; `placeStatus` (`status.js`) adds what the description asks for. A range that runs past midnight gives no opening time either, because A1i never calls a night open. "Seven days" is measured to the minute: SouthWoods says "opens Sat 10 am" from 10:01 the Saturday before. The 320 px check is in `e2e/checks/a1.py`. The admin editor's preview badge, which A1h had left passing only the hours, now passes the whole form.

  **Build.**
  - After A1d.
  - `nextOpening(hours, clock)` walks A1b's pairs, A1i's start times with no end and A1j's dated weekdays, and returns the next start, only for a `closed` place; a range that stays `check` by a condition (A1j's "last 2 weeks") gives none, and only within seven days.
  - It also skips every range A1c marks `appointment` or `phone`, because a place that only takes people by appointment doesn't open to a walk-in. Bishop Sullivan's Truman Road center (id 22) gets its walk-in pantry's 1 pm, not its office's 9 am.
  - A `closed` place whose every range is by appointment reads "Closed · by appointment", and by phone "Closed · by phone" (S26: nine by appointment, ids 30, 93, 137, 154, 184, 212, 220, 229 and 265, and one by phone, 266; with the notes A1h reads outside the hours also ids 123 and 179, S32), and where people must sign up first "Closed · sign up first" (ids 103 and 216, S34), at every closed hour; their hours are on the card under it. In B3f's order they count as having no opening time.
  - The badge otherwise reads "Closed · opens 1 pm" for today and "Closed · opens Mon 8:30 am" for another day.
  - Below 360 px wide the word "opens" is visually hidden (a screen reader still says it).
  - With no answer it stays "Closed now"; "Closed now · Hotline 24/7" stays as it is, because the phone line is the useful half; the printout keeps "Closed (as of printing)" with its hours.
  - `placeStatus` carries the result as `next`, so A1d's clock turns the words over by itself.

  **Why.** "Closed now" leaves the visitor to read "Mon-Fri 8:30am-12:00pm & 1:00pm-4:00pm" and work out the rest; Google Maps and Yelp say it (S1 §5). Measured with the longest words on all 121 cards closed on a Sunday at 22:00 (S19): at 390, 375 and 360 px wide the badge takes one more row on 4 of them, and at 320 px the short form on none.

  **Check:**
  - [ ] `CI=true npm test` passes, with cases: Swope at Mon 12:30 → "Closed · opens 1 pm", at Sun 22:00 → "Closed · opens Mon 8:30 am", at Fri 17:00 → "Closed · opens Mon 8:30 am"
  - [ ] an exclusion is respected: Catholic Charities at Mon 12:30 → "Closed · opens 1 pm"
  - [ ] at every hour of one week no place of the fixture whose status is `check`, `unknown`, `phone`, `appointment` or `hotline` at that hour gets an opening time, and Relentless Pursuit at Sun 22:00 still reads "Closed now · Hotline 24/7"
  - [ ] with fake timers, Swope's badge goes from "Closed · opens 1 pm" at 12:59 to open at 13:00 with no input
  - [ ] the takeaway's line for Swope at Mon 12:30 still reads "Closed (as of printing)"
  - [ ] at 320×568 at Sun 22:00 no closed badge wraps onto a row it didn't have before, and its accessible text contains "opens"
  - [ ] TLFRC Emancipation Station - Meals (id 16) at Mon 10:30 → "Closed · opens 12 pm", and Hope City (id 128) at Mon 16:00 → "Closed · opens 7:30 pm"
  - [ ] SouthWoods (id 213, 3rd Saturday) at Mon 2026-12-14 10:00 → "Closed · opens Sat 10 am", and at Mon 2026-12-07, twelve days ahead, "Closed now"
  - [ ] at every closed hour of that week ids 30, 93, 123, 137, 154, 179, 184, 212, 220, 229 and 265 read "Closed · by appointment", ids 103 and 216 "Closed · sign up first", id 18 reads "Closed now" and id 266 "Closed · by phone", never "opens"; at Sun 22:00 id 22 reads "Closed · opens Mon 1 pm" and id 23 "Closed · opens Mon 9 am"
  - [ ] Shelter KC (id 47) at Mon 15:10 → "Closed · opens 3:30 pm"
- **A1g Holidays** (`client/src/lib.js`, `components/ResourceList.js` OpenBadge, `TakeawayView.js` statusWords, `client/src/lib.test.js`). As built: `isHoliday` is in `client/src/hours.js`; `openStatus` gives `holiday` from midnight until the day's last range ends (so not "Closed · opens 8:30 am" at 7 am on Christmas), and `placeStatus` adds `noPhone`. The table test is in `client/src/status.test.js`; no record of the fixture is without hours, so its `unknown` row is Swope with the hours taken out.

  **Build.**
  - After A1f.
  - A pure `isHoliday(clock)` knows six days: New Year's Day, Memorial Day, July 4, Labor Day, Thanksgiving and Christmas, worked out by rule, so there is no yearly table to keep, plus the weekday on which New Year's Day, July 4 or Christmas is observed when it falls on a weekend. Other public holidays (Martin Luther King Day, Juneteenth, Veterans Day and the like) are left out on purpose: no record says who closes then, and a warning on every card for five more days would mostly be wrong. Known limit: the few public offices (ids 85, 248, 251 and 253) can read "Open now" on such a day.
  - On those Kansas City dates a place with hours that day gets the status `holiday` until its last range ends, and the badge and the printout say "Holiday: call first", or "Holiday: may be closed" when the place has no phone (12 places over the six days, 4 of them on Christmas 2026: ids 8, 11, 142 and 244; S26).
  - B3c puts it in the call-first group and leaves it out of the count. It never says "closed", because many meal sites do open on holidays.
  - Places open around the clock, hotlines, overnight ranges (Project 10/20, id 234, whose nights matter most at Christmas; it keeps `check` and `overnight`, so B3g still lists it) and places with no hours that day read as usual, and `nextOpening` skips holidays.

  **Why.** No live record mentions a holiday, so on Christmas morning (Fri 2026-12-25, 10:30) today's rule calls 63 places open (S20).

  **Every status in one place,** once A1g is built (the rules are in the items named; this table adds none):

  | Status | Set in | Badge | Opening time | Under "Open now" (B3c) |
  |---|---|---|---|---|
  | `always` | A1b | Open 24/7 | no | shown |
  | `open` | A1b | Open now | no | shown |
  | `closing` | A1b | Closing soon | no | shown |
  | `hotline` | A1c | Hotline 24/7 | no | shown |
  | `check` | A1b, A1i, A1j | Check hours; "Call about beds" or "Call for hours" (A1h) | no | call-first group |
  | `appointment`, `phone` | A1c | By appointment, or "Sign up first" (A1c, A1h); By phone | no | call-first group |
  | `holiday` | A1g | Holiday: call first; without a phone "Holiday: may be closed" | no | call-first group |
  | `unknown` (no hours) | today | none | no | call-first group |
  | `closed` with `hotline` | A1c | Closed now · Hotline 24/7 | no | call-first group |
  | `closed` | A1b | Closed · opens Mon 8:30 am; with none in seven days "Closed now" (A1f) | yes | hidden |
  | `closed`, only by appointment or phone | A1f | Closed · by appointment; Closed · sign up first; Closed · by phone | no | hidden |
  | `closed` with `season` | A1i | Closed for the season | no | hidden |

  The printout says the same words, except that a closed place reads "Closed (as of printing)" beside its hours.

  **Check:**
  - [ ] `CI=true npm test` passes, with cases: Swope on Fri 2026-12-25 at 10:30 → `holiday`, at 18:00 → `closed`, and on Thu 2026-12-24 at 18:00 its badge says it opens Mon 8:30 am
  - [ ] plain "24/7" and "24/7 hotline" on 2026-12-25 → `always` and `hotline`
  - [ ] Thanksgiving 2026 is November 26, Memorial Day 2027 is May 31, Labor Day 2027 is September 6; July 5, 2027 (Monday) and December 24, 2027 (Friday) count as observed
  - [ ] on the fixture at 2026-12-25 10:30 no weekday-hours record reads `open` or `closing`
  - [ ] the rendered badge and the takeaway's line for Swope that morning both read "Holiday: call first"
  - [ ] that morning Neighbor2Neighbor (id 11, no phone) reads "Holiday: may be closed"; id 234 on 2026-12-25 at 22:00 → `check` with `overnight: true`
  - [ ] a unit test renders one fixture record per row of the table above and compares the badge (B3c, which builds the "Open now" filter, adds the last two columns to this test)
- **A2 Takeaway keeps every tick** (`App.js:406-420`, `TakeawayView.js:10,124-143`, `ResourceList.js:94`, `ResourceDetail.js:35`). As built: `organizationLine` and `offersLine` are in `lib.js`, and the map popup drops the repeated organization too. The print CSS now sets the paper's margins (`@page { margin: 0.5in }`): `page.pdf()` prints with none and Chrome's dialog with about 0.4 in, so without it the measured count was lower than what a visitor prints. With it, 1, 5 and 12 places print on 1, 2 and 4 pages, and `estimatePages(n)` is `ceil((1.04 n + 1.7) / 4)`; over slices of the list for 1 to 80 places it was one page under on one slice in four at 13 and 25 places and otherwise right or one over. Unit checks in `client/src/takeaway.test.js`, the dialog and the page count in `e2e/checks/a2.py`.

  **Build.** The printed entry also says what the place offers, which it leaves out today: one line from `services` (filled in on 241 of 267 live records), or the category label when that is empty. The organization line is left out of the printout, list card and detail sheet when the name already holds it: the same words on 123 of the 267 live records, and the name's own beginning on 89 more ("Swope Health" under "Swope Health West") (`GET /api/resources`, 2026-12-12). `estimatePages` adds 1 to every count, so it says "about 2 pages" even for one place: measure with `page.pdf()` at Letter size for 1, 5 and 12 places and correct the estimate to match.

  "Start over" asks first when there is something to lose. With a place ticked or a location set, a tap opens the browser's own dialog (`window.confirm`, no new layout or code to load), "Clear your list, location and filters from this device?"; Cancel changes nothing. With neither it clears at once, as today (`App.js:234-238`). B4 gives the button its words on phones, above the filters, where it can be taken for "clear filters", and D1b makes the ticks worth keeping.

  **Check:**
  - [ ] with 2 ticked, "Start over" asks; Cancel keeps both ticks and the ZIP and loads nothing, OK clears them; with nothing ticked and no location no dialog shows
  - [ ] tick a Food place, choose Shelter, open takeaway → the Food place is listed
  - [ ] count on the button equals count in the view
  - [ ] a printed entry with `services` shows them, and one without shows its category
  - [ ] a fixture whose organization equals its name shows that name once in the printout, card and detail sheet, one whose name begins with it shows no organization line, and one with another organization still shows it
  - [ ] for 1, 5 and 12 places the stated page count equals the `page.pdf()` page count
- **A2b Who it's for, on the card** (`ResourceList.js:19-28,105-150`, `ResourceDetail.js:128-137`, `TakeawayView.js:140,157`, `MapView.js:127-140`, `App.js:498-501`, `client/src/lib.js`, `client/src/lib.test.js`). As built: `eligibilityNote`, `isUnconfirmed` and `confirmNote` are in `lib.js`; unit checks in `client/src/confirm.test.js`, the popup and the 360 px line in `e2e/checks/a2.py`. "Not confirmed" is wider than "Call first", and at 320 px it pushed A1f's "Closed · Mon 10 am" onto a second row on one card (Indian Heights, id 244), so below 360 px that badge drops its icon and 2 px of padding each side. 173 of the 267 live records say who a place serves or what to bring ("Women", "Photo ID", "One load per week"), and only the detail sheet and the printout show it (`ResourceDetail.js:116-121`, `TakeawayView.js:138`).

  **Build.**
  - The card gets one line under its badge row: a people icon, hidden words "Who it's for or what to bring:" for screen readers, and the text, clamped to one line.
  - No "For:" in front, because the field also holds documents and limits.
  - A pure `eligibilityNote(resource)` returns nothing when the field is empty or says exactly "Open to all", "Anyone" or "All are welcome" (46 of the 173).
  - C4a's card uses the same line.
  - The detail sheet's existing warning on unconfirmed places ("Call before you travel", 164 of 267 live records) gets a second sentence, because some visitors have no phone: "Can't call? Ask library or shelter staff to call for you." (`ResourceDetail.js:128-137`). It never says to just go: 13 of the 99 unconfirmed places with written times take people only by phone or appointment for some or all of them (ids 229 and 266, for example), and the hours themselves are what we couldn't confirm (S25).
  - 17 unconfirmed places have no phone number at all, yet today each carries the badge "Call first" (`ResourceList.js:19-28`). Without a number the badge reads "Not confirmed", and the sheet's warning reads "Not confirmed. We have no phone number for this place." plus, on the two that have a website (ids 108 and 109), "Check its website before you go."; the other 15 get "Ask library or shelter staff before you go." The printout's line (`TakeawayView.js:140`) drops "call before going" for them. `VerifiedWarning` takes the whole record for this. All these words come from one pure function in `lib.js`, `confirmNote(place)`, which A5's copied text uses too.
  - The map popup has its own copy of the badge (`MapView.js:129-140`), for single pins and for places that share one. It renders `VerifiedWarning` instead, so it reads "Not confirmed" on those 17 as well, and `confirmNote` is the only place in the code where "Call first" is written. C4a's card uses the same badge.
  - Two general lines tell everyone to call: "Call ahead — times can change." over Community (`App.js:500`) and "Hours change. Call before you travel." on the printout (`TakeawayView.js:157`). They become "Times can change. Call ahead if a number is listed." and "Hours change. If a number is listed, call before you travel."
  - The team gets a list of the ten of these whose hours say to call or book (ids 108 to 116 and 245), because only a number from the provider fixes them.

  **Why.** A wrong trip costs a bus fare. Under the badge row the card's eligibility line can't push the badge down, so B4's fold is unaffected. Shelters need no separate tag for beds: A1h's badge already says "Call about beds" on the ones whose hours say to call.

  **Check:**
  - [ ] "Can't call?" shows in the detail sheet of an unconfirmed place with a phone and not of a confirmed one, and no text on the page tells anyone to "go during the listed hours"
  - [ ] St. Mary's Food Kitchen (id 110, no phone, no website) reads "Not confirmed" on its card, and neither its card, its sheet's warning nor its printed line holds "Call first" or "call before"; id 109 names its website; id 229 keeps "Call first"
  - [ ] on desktop, the popup of St. Mary's Food Kitchen's pin reads "Not confirmed" and holds no "Call first"; a rendered popup of two places that share a pin, one with a phone and one without, reads "Call first" on the first only; over the fixture, no unconfirmed record without a phone renders "Call first" in card, sheet, popup or printout, and `grep -rn "Call first" client/src` finds `lib.js`, tests and the admin screens only (corrected 2026-12-12: `components/admin/` describes the badge to staff in four places, which this item leaves alone)
  - [ ] `CI=true npm test` passes: `eligibilityNote` for an empty field, "Open to all", "Women" and a 200-character text
  - [ ] a rendered card for "Photo ID" shows those words and no "For:"
  - [ ] at 360×640 the longest live text takes one line on the card and shows whole in the detail sheet and the printout
- **A3 Directions and the address rule** (`App.js:381`, `ResourceDetail.js:42,49-58`, `ResourceList.js:31`, `lib.js:25-31`, `MapView.js:144,194-198`, `EventsList.js:105,137-140,151`, `CrisisStrip.js:52,73`). As built: the rule is `isFindable(place)` in `lib.js`, beside `addressesInHours` and `FARES_URL`; an intersection needs a joining word ("&", "and", "at") and a street word or a numbered street. Below 360 px "In 66062 · distance not known" goes under the name, where it would otherwise leave the name 74 px. Unit checks in `client/src/directions.test.js`, browser checks in `e2e/checks/a3.py`.

  **Build.**
  - One rule decides whether a place has a findable address: it has coordinates, or its address starts with a street number, or it names an intersection ("Independence Ave & Monroe Ave", Food Not Bombs' meal).
  - Render Directions, in the detail sheet, list card, map popup and events list (`EventsList.js:105,137-140`), only for a findable address, and ask Google Maps for the bus route (`&travelmode=transit` on both URLs in `lib.js:25-31`), because many of the people this serves have no car (*Inferred, Medium*); driving and walking stay one tap away inside Google Maps; today 48 of 267 live places get a Google Maps search built from text such as "Confidential - call hotline" (`lib.js:25-31`, S8).
  - The detail sheet says under Directions what `TRANSIT_NOTICE` (`lib.js:71-72`) says only in Community and on the printout today: "KC buses are no longer fare-free. Fares: ridekc.org/fares", the address as a link. Someone about to open a bus route needs to know it first. The list card stays without it, so nothing on the first screen moves.
  - Hours can name a second address: "3rd Sat 12:00pm (at 1200 Energy Center Dr)" at Divine Mercy, whose record says 555 W Main Street (id 192, the only one today, S27). When a bracket in the hours reads "at" plus a street number, the list card and the popup show "Two addresses: see details" (it opens the sheet) in place of Directions. The sheet gives each address its own Directions link under the hours it belongs to: "2nd Thu 1:00pm · 555 W Main Street", "3rd Sat 12:00pm · 1200 Energy Center Dr". The second link searches Google Maps for that street address with the record's city and state, never the stored coordinates.
  - The same rule replaces `isPhoneOnly` (`ResourceList.js:31`), which today means only "no coordinates": five live walk-in places with a findable address and no coordinates (Food Not Bombs, New Hope Food Pantry, Hope Chapel Food Pantry, University Health LGBTQ Specialty Clinic, Health Partnership Clinic - Olathe; S8), and Swope Health in `data/resources.json`, show "Phone only" under "Call or text — no walk-in location". They move into the main list, after the places with a distance, without a pin.
  - We don't know how far these are, so the page says that instead of guessing: with a location set, the card reads "In 66062 · distance not known" where the distance would be, and they come after every place with a distance.
  - The radius only drops the ones that are clearly out of reach: a place stays when its ZIP's centre (all five ZIPs have one, `lib.js:44-59`) is within the radius plus 3 miles, because 95 % of the 214 mapped places lie within 2.1 miles of their ZIP's centre and 99 % within 3.3 (S23). So a place near by is rarely left out, and none claims to be near.
  - The cure is data: once the team adds coordinates to those five records, the line disappears.

  **Check:**
  - [ ] Divine Mercy's card (id 192) has no Directions link but "Two addresses: see details"; its sheet has two links, the one beside "3rd Sat" holding "1200 Energy Center Dr" and no coordinates, the other 555 W Main Street; on the frozen list no other record gets two
  - [ ] every Directions link's `href` contains `travelmode=transit` (A3b then makes the near ones walk)
  - [ ] the sheet of a place with Directions shows the fare line with its link, and Hope House's sheet, which has no Directions, doesn't
  - [ ] no `google.com/maps` link renders anywhere for a fixture record that has none of the three (coordinates, a street number, an intersection), Hope House checked by name
  - [ ] New Hope Food Pantry shows no "Phone only" badge, sits outside the phone-only group and has Directions
  - [ ] Food Not Bombs (id 125: no coordinates, "Independence Ave & Monroe Ave") has Directions to that corner
  - [ ] The events part uses a mocked events response, because the live API returns none (S6): one event with coordinates, and one with no coordinates, `address: ""`, `city: "Kansas City"`, `state: "MO"`, which renders no Directions link (today `googleMapsUrl` builds a search for "Kansas City, MO" from it, `lib.js:25-31`)
  - [ ] with ZIP 64127 and radius 1, none of the three Olathe places (ids 196, 203, 223, all in 66062, 18.7 miles away) is in the list or the count; with ZIP 66062 and radius 1 all three are, after the last place with a distance (corrected 2026-12-12: at 1 mile there is none, the nearest mapped place is 1.3 miles from that ZIP's centre, so the order is checked at 3 miles), each reading "In 66062 · distance not known" and no number of miles; with a device location 3.5 miles from that ZIP's centre and radius 1 they still are, and 4.5 miles from it they aren't
- **A3c Phone links and the website** (`client/src/lib.js`, `ResourceList.js:70,128`, `ResourceDetail.js:109`, `CrisisStrip.js:52,73`, `EventsList.js:151`). After A3. As built: the website pill is a row of the detail sheet (the card keeps its three actions), built by `websiteLink` in `lib.js` and showing the site's host; unit checks in `client/src/links.test.js`, the tap in `e2e/checks/a3.py`.

  **Build.** Every phone link is built by one `telHref(phone)` in `lib.js` (today `ResourceList.js:70` and `CrisisStrip.js:52,73` each strip the non-digits themselves, and `ResourceDetail.js:109` and `EventsList.js:151` put the raw text in the link). An extension follows a pause ("tel:8162310227,101") and a note such as "(option 2)" is left out of the number, though still shown; today the three live records with one dial a wrong, longer number (ids 169, 178, 202; S20). Render the website as a pill when present, as a link with `target="_blank" rel="noopener noreferrer"`, and only for `http:` or `https:` URLs; a Website tap records `website` with the resource id (the server already accepts that kind, `usageController.js:25`).

  **Check:**
  - [ ] `telHref` gives `tel:8162310227,101` for id 178, `tel:8168427425,2` for id 169, `tel:9134324141` for id 202, `tel:988` and `tel:211`, and no other code builds a `tel:` link
  - [ ] Veronica's Voice detail shows a Website link with that `rel`, and tapping it sends `website` with its id
  - [ ] a fixture record with a `javascript:` website renders no link
- **A3b Distances only from a real origin** (`App.js:171-183,362-365,381,528-529`, `ResourceDetail.js`, `MapView.js:144,194-198`, `EventsList.js:105`). As built: besides passing `showDistance` on, `App.js` gives a place no distance at all without a real origin, and marks it `walkable` when the walk applies, which `googleMapsUrl` reads; an event's Directions follow the same walk rule. A device position with no `accuracy` counts as rough. Swope Health West is 18.2 miles from C2's Olathe location, so the sheet check widens the radius to 25 miles to have its card to compare with. Unit checks in `client/src/origin.test.js`, browser checks in `e2e/checks/a3.py`.

  **Build.**
  - After A3.
  - Pass `showDistance` to the detail sheet, map and events (today `App.js:381` passes it to the list only), and show distances only when it is true (device or ZIP origin), so neither "not answered yet" nor "skipped" shows miles from downtown.
  - Draw the radius circle around the origin (`MapView.js:194-198`) under the same rule.
  - Directions follow the same rule: when the place is at most 1 mile from the device's own position, the link asks for the walk (`travelmode=walking`), otherwise for the bus route as A3 built it. A ZIP doesn't count here: its centre is the middle of the places listed in it, up to 4.2 miles from some of them (S23), so a "short walk" could be a long one.
  - A device position counts for the walk only when the browser gives its `accuracy` as 1 mile (1,609 m) or better; otherwise the origin is marked `rough`. Nothing reads that number today (`App.js:143-149`), yet an iPhone with Precise Location off, or a library computer placed by its network, can be miles out (*Inferred, High*: not measured here). Order and distances stay, and B2 says that they are rough.
  - One mile in a straight line is roughly a 20 to 30 minute walk (*Inferred, Medium*), about when a wait for the bus stops paying; the other modes stay one tap away inside Google Maps.
  - The detail sheet keeps the place's id, not a copy of the place: today `showDetail` stores the resource object with the distance it had when tapped (`App.js:362-365`, rendered from `detailResource` at `App.js:528-529`), so a GPS fix or ZIP that arrives while the sheet is open leaves the old distance on it, and once `showDistance` is passed a stale distance from downtown would show.
  - The sheet reads its place from `withDistance` (`App.js:173`) by that id, falling back to the stored copy only if the place has left the list.

  **Check:**
  - [ ] on a cold load without answering, and again after Skip, no text in the detail sheet, map popup or events matches `/\d+(\.\d+)?\s?mi\b|Less than 0\.1 mi/` (a plain "mi" would also match "Ministries"), and the map has no radius circle
  - [ ] after ZIP 64127, distances and the circle appear
  - [ ] start GPS, open Swope Health West's detail before the fix arrives, then let the fix arrive (C2's Olathe location): the sheet shows no distance before the fix, and after it the sheet's distance text equals that card's distance text in the list, not one measured from downtown
  - [ ] The events part uses A3's mocked event with coordinates
  - [ ] with the same device location given an `accuracy` of 5,000 m, every Directions link has `transit`
  - [ ] with C2's device location, a place under 1 mile has `travelmode=walking` on its card, sheet and popup and a farther one `travelmode=transit`; with ZIP 64127 and after Skip every link has `transit`
- **A4 Load error vs no match + stale GPS** (`App.js:107-156`, `lib.js:91-107`, `ResourceList.js:52`, `LocationBar.js`, `EventsList.js:45-50,94`, `CommunityPosts.js:23-29,50`). As built: one hook, `useServerList(key, fetcher)` in the new `client/src/serverList.js`, loads the places, the events and the posts under these rules, and `ListNotice` says the words; `saveOffline`, `loadOffline`, `capToRadius` and the 15 miles are gone from `lib.js`. The copy is saved under a new key (`saved:resources`), so a copy an earlier version cut to 15 miles is never shown as the whole list. Find's own notice reads "Couldn't refresh · saved X ago" with Retry in place of "Offline — showing saved data within 15 mi", and while the list is still on its way the page reads "Loading places..." where it read "No resources match" (B1a replaces that with skeletons). Unit checks in `client/src/loading.test.js`, a browser check in `e2e/checks/a4.py`.

  **Build.**
  - A failed fetch with no cache shows an error with Retry on Find and on both Community lists, never an empty-state sentence.
  - A Community list that falls back to its saved copy says so itself: "Couldn't refresh · saved X ago" with Retry above its rows, from the saved copy's `savedAt`. Today only the resources fetch sets `offlineSince` (`App.js:107-123`), and Community shows only that banner (`App.js:483`), so with resources loaded and the events request failing, saved events, perhaps one cancelled since, show with no notice (`EventsList.js:45-50`; posts the same, `CommunityPosts.js:23-29`).
  - The saved copy of the resources becomes the whole list. Today `saveOffline` keeps only the places within 15 miles of the last location (`lib.js:91-107`; 243 of 267 from downtown), so someone in ZIP 66062 would get 15 of the 33 places within 10 miles and not know it. The list is already on the phone and weighs about 172 KB as text, against a limit of about 5 MB, so this costs no download. Events and posts are saved whole too, so `capToRadius` and its 15 miles go: a visitor in Olathe would otherwise lose the events near them whenever the saved copy is from downtown.
  - It is written only when a server answer arrives, never because a saved copy was put on screen (`App.js:128-132` saves again on any change while `offlineSince` is empty), so `savedAt` always means "the server said so then".
  - The saved copy is only for a list that has nothing on screen. A refresh that fails never replaces rows that came from the server during this visit; today it does, on both Community lists (`EventsList.js:45-49`, `CommunityPosts.js:23-27`). The rows stay, under "Couldn't refresh · loaded X ago" with Retry, and the ones whose time has passed still drop out, by the same end-time rules.
  - A late GPS fix never overrides a later Skip or ZIP.

  **Check:**
  - [ ] with `/api/resources` blocked and no cache, the page shows the error text and a Retry button (not "No resources match")
  - [ ] with `/api/community/*` blocked and no cache, Events and Posts each show the error text and Retry (not "No upcoming events" / "No posts yet")
  - [ ] with `/api/resources` answering and `/api/community/events` returning 500 while a saved copy exists, Events shows the saved events under the "Couldn't refresh" notice with Retry, and the same for Posts
  - [ ] with one event downtown and one in Olathe loaded from the server and the next refresh (the list's `refresh()`) answering 500, both events are still on screen under "Couldn't refresh · loaded", also when `localStorage` throws; the same with two posts
  - [ ] after a load with a downtown location, the saved copy of the events holds the Olathe one too
  - [ ] start GPS, then Skip → origin stays "skipped" after the fix arrives
  - [ ] start GPS, then enter ZIP 64127 → origin stays the ZIP after the fix arrives
  - [ ] after one good load with a downtown location, the saved copy holds all 267 records of the fixture; with the API then blocked, ZIP 66062 at 10 miles lists the same places as online
  - [ ] `savedAt` is the same before and after a load that fell back to the saved copy, also after the location changes
- **A4b ZIP lookup** (`App.js:130-165`, `LocationBar.js`, `lib.js:44-59`). As built: the waiting ZIP is `zipCheck` in `App.js`; the table is loaded by `client/src/zipTable.js` as the chunk `kc-zips` (2.36 kB gzipped). Unit checks in `client/src/zip.test.js` hold the list and the table back with promises the test settles, in place of a 3 s delay; browser checks in `e2e/checks/a4.py`.

  **Build.**
  - After A4.
  - A ZIP submitted before the list has loaded waits for it: ZIP centres come from the loaded resources (`App.js:134`), so today a valid ZIP entered on a slow connection gets "No resources listed in 64127 yet" (`App.js:159-163`), and nothing retries it when the list arrives.
  - While resources load, the ZIP form keeps the ZIP, shows "Checking 64127…" and applies it once the list or its saved copy arrives; if the load fails with no saved copy, the form shows the load error with Retry, not "No resources listed".
  - The lookup becomes: the derived centre when the list has one; otherwise the table, loaded with a dynamic `import()` as its own chunk (2,286 B gzipped; webpack already splits it for the admin map, §4), so a cold page loads none of it; a ZIP in neither keeps today's sentence.
  - A waiting ZIP gives way to any later choice, by the same "latest request wins" id A4 uses for a late GPS fix: Back, Skip, "Use my location", another ZIP or "Start over" drops it, whether it waits for the list or for the table's chunk.
  - A ZIP is decided once: one submitted before the list has loaded waits under "Checking…" as above, and when the list or its saved copy arrives it takes the derived centre if there is one, else the table's, so the same ZIP gets the same centre whatever the network's timing (the saved copy holds the whole list since A4) and distances never jump under someone already reading the list.
  - If the table's chunk fails to load (offline), the form keeps the ZIP and says "Couldn't check 64102" with Retry, not "No resources listed".

  **Why.** A valid ZIP with no listed place in it is also rejected today: ZIP centres exist only for ZIPs that hold a mapped record (`lib.js:44-59`), which is 56 of the 275 ZIPs in the repo's Kansas City table (`components/admin/kcZips.json`), so 64102 (downtown, places within a mile) gets "No resources listed" (S8, `qa/scripts/zip-coverage.py`).

  **Check:**
  - [ ] with `/api/resources` delayed 3 s on a cold load, ZIP 64127 submitted at 1 s shows "Checking 64127…", the origin becomes ZIP 64127 when the list arrives, and "No resources listed" never appears
  - [ ] the first card's distance text read at 4 s equals the first card's distance text in a new page where 64127 is submitted after the list has loaded
  - [ ] during the same delay, ZIP 64102 submitted at 1 s shows "Checking 64102…" and then the table's centre
  - [ ] with `/api/resources` blocked and no cache, a submitted ZIP shows the load error with Retry
  - [ ] ZIP 64102 sets the origin to 64102 at the table's centre and distances show
  - [ ] a cold load requests no ZIP-table chunk, and ZIP 64127 (a derived centre) requests none either
  - [ ] with the table chunk's request blocked, ZIP 64102 shows "Couldn't check 64102" with Retry
  - [ ] with `/api/resources` delayed 3 s: submit 64127, then Back and Skip, and when the list arrives the bar still reads "No distances"; the same with 64102 and the table's chunk delayed; 64127 then 64102 ends on 64102
  - [ ] ZIP 99999 still shows "No resources listed in 99999"
- **A4c The rule for files loaded on demand** (new `client/src/loadChunk.js`, `client/public/sw.js:63-72`, `vercel.json`, the ZIP form). As built: `loadChunk(importer, { retry })` rejects with `stale: true` when a Retry fails while the browser is online. The worker's cache is renamed `kc-shell-v2`, which throws away any page already stored as a script on a visitor's device. `e2e/serve.js` follows `vercel.json` (a missing file under `/static/` is a 404) and can be told to answer one path with the page once, or with 404, because a service worker's own requests can't be intercepted from the test; the checks are in `e2e/checks/a4.py`, `client/src/loadChunk.test.js` and `client/src/zip.test.js`. With the worker's rule taken out the first check fails ("the worker stored the page as the script"). The preview-deploy part of the check waits for the release.

  **Build.** After A4b. Three small changes: the catch-all rewrite leaves out `/static/`, so a missing file is a 404; `sw.js` never stores a script or style response whose type is `text/html`; and `loadChunk(importer)` makes a fresh `import()` on each Retry (`React.lazy` alone remembers the failure). If a Retry fails while online, the sentence becomes "This page is out of date." with a Reload button; the page never reloads by itself.

  **Why.** A4b's ZIP table is the public page's first file loaded on demand, so the rule for all of them (B5, B6) comes right after it. Today `vercel.json` answers any unknown path with `index.html`, so a tab left open across a deploy asks for a file that is gone and gets `200 text/html` (checked on the live site, 2026-12-12), and `sw.js:66-68` would then store that page as the script, so no Retry could ever succeed.

  **Check:** in a production build with the service worker active and no copy of the table in its cache (delete any copy first; B3e, later, makes the worker store one), the table's URL answered once with `index.html` as `200 text/html` and then properly: 64102 shows "Couldn't check", and Retry sets it; with the URL answering 404 every time, Retry shows "This page is out of date." with Reload; on the preview deploy, `/static/js/none.js` returns 404 and `/admin` still returns the page.
- **A4d A request that never answers** (`App.js:107-123`, `EventsList.js:45-50`, `CommunityPosts.js:23-29`, `LocationBar.js`). After A4c. As built: the times and the rule live in `useServerList` (`client/src/serverList.js`: 4 s, 8 s, 60 s), so the places, the events and the posts share them; the hook hands each request an `AbortSignal` and aborts it on Retry, at 60 s and when the list leaves the screen. "Scrolled, tapped or typed" is counted from `scroll`, `wheel`, `pointerdown`, `touchstart` and `keydown` on the document, not timed. The age reads as the page writes it elsewhere ("loaded 5 min ago", not "5 minutes ago"). When the answer is held back, the copy on the device is already the new one; only the screen waits for the tap. A waiting ZIP says "Checking 64127… This is taking long." with Retry at 8 s. Unit checks in `client/src/slow.test.js` (fake timers); browser checks in `e2e/checks/a4.py`, with a route that holds the request and `page.clock.fast_forward()`. The list scrolls inside `.find-column` on a phone, so the scroll check moves that to 600 px, not the window.

  **Build.**
  - On a weak signal a request mostly hangs; it doesn't fail. A4's error and saved copy only act on a failure, and no request has a time limit today (`App.js:108`).
  - With a saved copy: after 4 s without an answer show it, under "Still loading · saved 2 hours ago" with Retry, in the place of the offline notice.
  - That is for a list with nothing on screen yet. A quiet refresh that hangs leaves the loaded rows where they are and adds only the line, "Still loading · loaded 5 minutes ago".
  - Without one: after 8 s the line "This is taking long." with Retry joins the loading state. From B1b on, the crisis numbers stand above both.
  - A saved copy on screen is never saved again (A4). The request keeps running behind both. When the answer comes and the visitor hasn't scrolled, tapped or typed since the saved copy appeared, the new list takes its place. If they have, nothing moves: the line becomes a button, "Show the updated list".
  - Retry drops the old request and sends a new one. After 60 s the request is dropped and counts as failed, so A4's notice takes over.
  - Events, Posts and a ZIP that waits for the list (A4b) follow the same times and words; a ZIP is looked up in the saved copy once that shows.

  **Why.** On the live site, with 243 places saved on the phone and a list request that never answers, the page still shows no card, no crisis number and "No resources match" after 5, 30 and 60 s (S24, `qa/scripts/hang.cjs`). It also helps on a line that is only slow: at 400 kbps the first card takes 5.5 s even with the list asked for early as in B1f (S23), while a dated list is already on the phone.

  **Check:** in Playwright, with a route that never answers
  - [ ] with a saved copy, its cards and "Still loading · saved" are on screen 5 s after the reload, and "No resources match" never shows
  - [ ] without one, "This is taking long." and Retry show at 9 s, and Retry sends a second request whose answer fills the list
  - [ ] an answer at 6 s with the page untouched replaces the saved list and the line goes; after a scroll to 600 px no card moves (± 1 px), the button shows, and a tap on it brings the new list
  - [ ] an answer at 1 s never shows the line
  - [ ] with `page.clock` forward 61 s, the wording is A4's "Couldn't refresh" with a saved copy and its error without one
  - [ ] Events and Posts with a hanging `/api/community/*` show the line and Retry at 9 s
  - [ ] ZIP 64127 sent while the list hangs is applied from the saved copy, and the form doesn't stay on "Checking 64127…"
  - [ ] while "Still loading · saved" shows, the stored `savedAt` doesn't change, and it does once the server's answer arrives
- **A6 Named pins, short keyboard path** (`MapView.js:38-58,199-210`, `App.js:446-453`). As built: `pinTitle(members)` in `MapView.js` gives the name; a pin for several places uses the street as the record writes it ("4 places at 717 E 31st Street"). "Skip the map" is a link inside `.map-container` that moves focus to the "Back to list" button, the first control after Leaflet's own; it covers the zoom buttons only while it has focus. Measured on the local build at 1280×800: 29 presses of Tab to the first card. With `keyboard={false}` alone Leaflet leaves a minimap pin a plain drawing: a screen reader has no button to name, and on a phone Chrome moved a tap on a pin beside the zoom buttons to "Zoom out" (C6's check caught it). So a minimap pin also gets `tabindex="-1"` and `role="button"` when it is added: out of the Tab order, still a named button, still the thing a tap lands on. The checks read the browser's accessibility tree in both maps. Unit checks in `client/src/pins.test.js`, browser checks in `e2e/checks/a6.py`.

  **Build.** Each marker gets a `title`, which Leaflet puts on the icon (`leaflet-src.js:7903-7904`), so it is the name a screen reader says and the tooltip a mouse shows: the place's name, or "3 places at 717 E 31st St". The minimap's markers get `keyboard={false}`, so Tab skips them: the list beside it holds the same places. In the expanded map, where pins are the content, a "Skip the map" link comes before the first pin and is visible while it has focus.

  **Why.** On desktop, which includes shared library computers, 195 map pins sit before the list in the Tab order: 224 presses of Tab on the live site from page load to the first card's first control, and 178 of the pins have no accessible name (Leaflet gives each `role=button` and `tabindex=0`, `leaflet-src.js:7914-7916`; the icon is a bare SVG) (S16). The map accessibility work adds a few hundred bytes and no library.

  **Check:** at 1280×800 on the live fixture, Tab reaches the first card's first control within 35 presses (224 − 195 = 29 today without the pins); every `.leaflet-marker-icon` has a non-empty accessible name, in the minimap and the expanded map, also after a filter change; in the expanded map, the skip link moves focus past the pins in one press.
- **A7 Search finds ordinary words** (`App.js:196-200`, `client/src/lib.js`, `client/src/lib.test.js`). As built: the matcher is the new `client/src/search.js`, not `lib.js`: `createSearch(records)` reads the records once and returns `run(text, rows)`, which gives the rows, `closest`, `askCost`, `otherTime`, `openNow` and `call911`. It follows `qa/scripts/search-words.py` function for function; on 1,574 queries (every query in the script, the 113 ways of saying when behind six searches, and the same-meaning keys and phrases letter by letter) it gives the script's own places, closest matches, price lines and time readings, with no difference. "Call 911 now" stands right under the search box, not above the results: on a phone the map lies between the two, and the line would be a scroll away. "Overdoses" shows it too. `openNow` is worked out and waits for B3c. Unit checks in `client/src/search.test.js` and `searchPage.test.js`, browser checks in `e2e/checks/a7.py`.

  **Build.**
  - A pure `matchesQuery(words, record)` splits the query into words, drops fillers ("a", "for", "in", "near", "me", "the", "with", "i", "need", "help", "find", "am", "we", "looking", "nearest", "walk" and the like, the whole list being `STOP` in the script, and the time words, which have their own rule below, and "homeless", "free", "tonight", "can", "get", "somewhere" and "place", which are true of nearly every place here and would only hide the ones whose record doesn't say so; when one of those last seven is all that was typed, it is searched as a word, unless no record has it, as with "tonight" or "sunday": that shows the full list), and asks that every remaining word match somewhere in the record; type, city, eligibility and the names in the hours ("Breakfast", "Clinic Mon-Fri") join the six fields.
  - "Free" still counts for the price: a place whose record names one ("$35 copay", La Clinica, id 30, the only one today) is left out, unless one of its services or sentences says "free", names no price and names what was typed (`names_free` in the script): a free pantry beside a clinic with a copay stays in "free food" and leaves "free clinic".
  - Words that say when find no place by themselves, because the records keep their times in the hours field: "sunday" as a word would leave 2 of the 123 food places, the two whose text happens to say it (S33). So every way of saying when is left out of the matching, wherever it stands and with the small words around it: "on sunday", "next week", "after 5pm", "every 2nd tuesday", "for tonight", "24/7", "until late", "on christmas" (`untimed` in the script). It stays where it is part of a place's name ("Morning Star", id 134). Then one of three things happens:
    - Words for this minute turn on B3c's filter: "now", "right now", "asap", "right away", "at the moment", and "open" alone, at the end or with "still" or "currently" ("food now", "what's open"; `open_now` in the script). Until B3c is live they change nothing but the words left out, and each card's badge says whether the place is open.
    - Any other time, a date such as "12/24" included, puts one line above the results: "Not filtered by day or time. Check the hours on each card." (`other_time`). The card already prints them (`ResourceList.js:117-118`). Filtering by a day to come is left for later: 127 of the 267 records have hours we can't read as open or closed (S22), so a list for "Sunday" would leave many places out or promise too much.
    - A question about the hours themselves ("when is food open", "what time does hope faith open", "food hours") does neither, because the cards answer it.
  - With "free" typed, and only then, some places get a price line (`ask_cost` in the script): a health place, or any place when a health word such as "clinic", "dentist" or "medicine" is typed too (`HEALTH`). One whose record doesn't say that it is free, or says "sliding scale", comes after the others and its card reads "Ask what it costs" (health words count with their plural ending and after the phrase swap too: "dentists", "urgent care"). "Clinic" alone changes neither the order nor the cards: 27 of its 33 cards would carry the line, and the person didn't ask about money.
  - What counts as saying so (`says_free` in the script): "free" in the place's name or eligibility, or standing alone in its services, speaks for everything there. "Free" in one service or one sentence speaks only for what that service or sentence names. The Beehive (id 21) lists "Free Medical;Dental", so it comes first for "free clinic" and reads "Ask what it costs" for "free dentist". With two services typed, each must be said to be free, health service or not: "free clinic dentist" and "free clinic housing" keep the line there, because only its medical care is listed as free. "Toll-free" and "judgement-free" don't count.
  - Food, shelter and the rest keep their order and get no such line.
  - A word matches the start of a word in the record, plural or not, and "-ies" and "-y" count as the same ending on both sides: "grocery" finds what "groceries" finds.
  - A word that has two or three letters once its plural "s" is cut matches only whole words when any record has that word, so "men" and "mens" aren't "mental" and "id" isn't "provide"; when none has it ("foo", on the way to "food"), it matches word starts, and so does a single letter, so the list never blinks empty while someone types.
  - Words for papers ("id", "photo", "license", "birth", "certificate", "social", "security", "ssn", "card", "proof"; `BRING` in the script) are never looked for in eligibility, because that field says what a place asks you to bring. "Id" then finds the three places that help people get one (ids 91, 92 and 93) instead of 21, of which 18 only ask for it.
  - A number of one or two digits is ignored, so "8" doesn't match street and phone numbers. Seven digits or more, typed with or without brackets, dots and dashes, are looked up in the phone field alone.
  - A hand-written list of same-meaning words covers what people type and the records don't say (the whole list is `SAME` in `qa/scripts/search-words.py`; copy it as it stands): dentist/dental, detox/recovery, doctor/clinic, clinic/medical (both ways) and "primary care" (one word, `primarycare`, in the record's words), bed/shelter, pantry/groceries (12 places say "grocery", 94 say one or the other), vet/veteran, clothes/clothing, lawyer/legal, hungry/food, medicine/medication/prescription/pharmacy, bill/utility, electric/utility, sleep/shelter, eat/meal, soup/meal, kids/child/youth, teen/youth, eviction/rent, coat/jacket/shirt/shoes/socks/pants/clothing, dog/pet, abuse/domestic, abuser/abuse, suicidal/suicide, kill/suicide, raped/rape, overdose/substance/suicide, panic/mental, anxiety/mental, depressed/mental, birth/vital, drug/substance/recovery, tooth/dental, toothache/dental, electricity/utility, power/utility, nowhere/shelter, overdosing/narcan/naloxone as "overdose", feed/food/meal, and "food stamps" for SNAP.
  - No pattern may use regex lookbehind (`(?<!` or `(?<=`): Safari reads it only from 16.4 on, and before that one such pattern stops the whole script, not only the search (*Inferred, High*: from the published browser support, not run on an old phone). The scripts in `qa/scripts/` hold none, so they can be copied as they stand; this goes for A1c, A1h and A7b too.
  - With "overdose", "overdosed", "overdosing", "narcan" or "naloxone" typed, one line stands above the results: "If someone won't wake up, call 911 now." with 911 as a phone link. No record covers an overdose as it happens. "Emergency room" lists the clinics under "In an emergency, call 911 now."
  - The list is looked up without the typed word's plural ending too, so "dentists", "lawyers" and "evictions" find what "dentist", "lawyer" and "eviction" find; after ch, sh, x and ss the ending is "-es" ("lunches" finds "lunch").
  - While the last word is still being typed (three letters or more, nothing after it, and not yet a word the lists know), it counts as every whole word it can become (`ends` in the script; the words are `WORDS`: the records' services, A7's list and the meals): "denti" finds the dentists and "clini" the same 33 places as "clinic". This one function also feeds the price line and A7b's hours, so a half-typed word never shows a place as open or free that the finished word doesn't.
  - A phrase from the swap list counts from the second letter of its last word ("urgent ca", "social secu"; from the first when that word has two letters, "lost i").
  - A half-typed filler is left out when no place has every word, so "clinic nea" and "food tonig" keep the list they had.
  - "Medical equipment" is not a clinic: those two words count as "equipment" alone, in the records and in the search.
  - "Women" also finds the records that say "domestic": the four confidential domestic-violence shelters (ids 55 to 58) never say whom they take in, and someone typing "women's shelter" may need exactly those. Their badge already says "Hotline 24/7" (A1c).
  - The one place whose service is "Pet Care" (id 102, a vet clinic whose text says "dental" and "urgent") shows only when a pet word was typed.
  - "Bathroom", "restroom" and "toilet" find the 7 places that list showers, because no record names a toilet; "toilet" matches only as a whole word, since as a word start it finds 11 pantries that hand out toiletries. "Pants" is whole-word too, or cutting its "s" would find 93 pantries.
  - Kansas City is two cities, and benefits and housing authorities differ by state, so each record also carries one word made from its city and state, `kck` or `kcmo`. "Kansas City Kansas", "Kansas City KS", "KCK" and "KCKS" are swapped for the first before the split, "Kansas City Missouri", "Kansas City MO", "KCMO" and "KC MO" for the second. "Kansas City" alone still finds both.
  - These phrases are swapped whole before the split, because their words on their own find nothing or the wrong places (`PHRASES` in the script): "food bank" and "food pantry" → pantry, "primary care" → clinic, "soup kitchen" → meal, "place to sleep" and "place to stay" → shelter, "urgent care" and "emergency room" → clinic (no record names urgent care for people), "light bill", "power bill", "gas bill" and "heating bill" → electric bill, "winter coat", "winter jacket" and "winter clothes" → coat, "nowhere to go", "nowhere to sleep" and "nowhere to stay" → shelter, "section 8" → housing authority, "photo id", "id card", "lost id" and "social security card" → id, and "kill myself", "hurt myself", "end my life" and "want to die" → suicide.
  - When no place matches every word, the list never just empties: it shows the places that match the most of the typed words, under "No place matches every word. Closest matches:" ("tooth pain" → the 11 dentists, "help paying rent" → 10). It looks inside the category, radius and "Open now" in force. Only when no word matches anything does B3a's empty state show. The usage record still says 0 found, so the admin's list of missing words keeps filling.
  - Each record's words are split once, when the records load, not on every keystroke (C5a measures typing).
  - Apart from that the order stays the list's own, distance or B3f's.

  **Why.** Today the whole query must appear as one phrase in the name, organization, services, description, ZIP or address. On the live list (267 records, S19 and S22 to S35, today → every word on its own):

    | Typed | Today | A7 | | Typed | Today | A7 |
    |---|---|---|---|---|---|---|
    | women's shelter | 0 | 11 | | dentist | 0 | 11 |
    | homeless shelter | 0 | 37 | | bathroom | 0 | 7 |
    | men shelter | 0 | 3 | | food stamps | 0 | 1 |
    | clothes | 2 | 20 | | lawyer | 0 | 2 |
    | food 64127 | 0 | 3 | | olathe | 9 | 17 |
    | free food | 2 | 123 | | hope house | 1 | 1 |
    | food bank | 0 | 94 | | electric bill | 0 | 15 |
    | soup kitchen | 0 | 30 | | medicine | 0 | 10 |
    | place to sleep | 0 | 37 | | i need food | 0 | 123 |
    | free clinic | 2 | 32 | | free dentist | 0 | 11 |
    | urgent care | 0 | 33 | | where can i eat | 0 | 30 |
    | teen shelter | 0 | 6 | | kids | 0 | 28 |
    | eviction | 0 | 10 | | coat | 0 | 20 |
    | groceries | 11 | 94 | | shoes | 0 | 20 |
    | kansas city kansas | 1 | 37 | | food kck | 0 | 16 |
    | domestic abuse | 0 | 5 | | abused women | 0 | 5 |
    | drug rehab | 0 | 22 | | feed my kids | 0 | 5 |
    | dentists | 0 | 11 | | i am hungry | 0 | 123 |
    | id | 54 | 3 | | section 8 | 0 | 4 |
    | doctor | 0 | 33 | | suicidal | 0 | 1 |
    | help with rent | 2 | 10 | | birth certificate | 3 | 4 |

  The same-meaning word list is about 1 KB, with no library; the admin's list of searches that found nothing (`UsagePage.js:264`) says what to add next.

  **Check:**
  - [ ] `CI=true npm test` passes: on A1a's fixture each query in the table finds the number in its A7 column, "women shelter" and "women's shelter" both include ids 48 and 55 to 58
  - [ ] "homeless shelter" includes ids 43, 44, 45, 47 and 160, and finds the same places as "shelter"; "bathroom" finds exactly ids 1, 2, 3, 4, 20, 84 and 233, and none of the toiletries-only places (ids 7, 14, 87)
  - [ ] "free clinic" doesn't find La Clinica (id 30), while "clinic" does; its first six places are ids 21, 24, 25, 26, 39 and 42 in the list's order, the other twenty-six read (Cherith Brook and Hope Faith, ids 1 and 20, among them: their records name a clinic but not its price) "Ask what it costs"; with "clinic" or "dentist" typed without "free" no card does, and the order is the list's own
  - [ ] id 102 (the vet clinic) is in "pet", "dog food" and "vet", and not in "dentist", "free dentist" or "urgent care"
  - [ ] "free dentist" starts with id 31 alone, and the other ten, The Beehive (id 21) among them, read "Ask what it costs"; "free dentists" gives the same order and the same ten, and "free clinics" and "free urgent care" those of "free clinic"
  - [ ] "free clinic dentist" and "free dentist clinic" read "Ask what it costs" on all 8 places they find, The Beehive (id 21) among them; "free clinic housing" finds The Beehive alone, with the line, and "free housing" shows no line there; "free denti" gives the order and the lines of "free dentist", and "free urgent ca" those of "free clinic"
  - [ ] two made-up records, because the list has no such place yet: services "Free Food Pantry;Medical" with "Medical visits have a $35 copay." is found by "free", "free food", "free groceries", "food" and "clinic", and not by "free clinic"; services "Food Pantry;Free Medical" with "Grocery boxes cost $5." by "free" and "free clinic", and not by "free food"
  - [ ] "mens" finds ids 44, 47 and 236 only; the matcher alone gives "food open now" the same 123 places as "food", and "open now" the full list (which of them show is B3c's check); `open_now` is true for "food now", "food open now", "food right now", "shelter asap", "open", "food open", "what's open" and "shelter currently open", and false for "the open table" (id 140), "food open today", "when is food open", "what time does hope faith open" and "food"
  - [ ] "food sunday", "food on sunday", "sunday food", "food tomorrow", "food next week", "food after 5pm", "food open late", "food 12/24" and "food 24/7" each find the 123 places of "food" under "Not filtered by day or time. Check the hours on each card."; "food", "food now", "food open now", "food hours", "morning star" (id 134) and "project 10/20" (its name holds the 10/20) show no such line
  - [ ] a test puts each of the script's 113 ways of saying when (`SAID`: 17 for now, 96 for another time) behind "food", "shelter", "clinic", "food pantry", "free food" and "shower": each finds what the search finds without it, and each is read as now or as another time, never as neither or both; no record's name, service, address or city loses a word to the rule
  - [ ] "grocery", "groceries", "pantry", "food pantry", "food pantries" and "food bank" find the same places, and so do "lunches" and "lunch", and "medical" and "clinic"; "pants" finds what "clothes" finds and no place that matches only through "pantry"
  - [ ] "kansas city kansas", "kansas city ks" and "kck" find the same 37 places, none of them in Missouri unless its own text says KCK; "kansas city mo" finds 139, and "kansas city" 181
  - [ ] "64127" alone finds every record today's rule finds
  - [ ] "men shelter" returns no record that matches only through "mental" or "women"
  - [ ] typing "food", "shelter" and every key of the same-meaning list ("dentist", "hungry", "bathroom", "eviction" and the rest) letter by letter never shows the empty state
  - [ ] "denti", "clini", "laund", "food pant", "food ba", "urgent ca" and "soup kit" find the same places as "dentist", "clinic", "laundry", "pantry", "pantry", "clinic" and "meal"; every phrase of the swap list, typed on from the second letter of its last word, finds at least one place
  - [ ] "food", "clinic" and "shelter" followed by "tonight", "near me", "nearest", "please", "somewhere", "open now" or "closest", letter by letter, never show "No place matches every word"; "homeless tonight" finds what "homeless" finds, and "tonight" alone the full list
  - [ ] "dentists", "doctors", "lawyers", "bathrooms", "restrooms" and "evictions" find the same places as the word without its "s"; "i am hungry", "im hungry" and "i'm hungry" the same as "hungry"; "we need food" and "looking for food" the same as "food"; "where is the nearest shelter" the same as "shelter"; "i am homeless" the same as "homeless"
  - [ ] "clinic", "urgent care" and "walk in clinic" each include Swope Independence (id 155) and Swope Health (id 35), and not AccessKC (id 31), whose "medical equipment" is no clinic; "medical equipment" does find id 31
  - [ ] these name places, not totals, so a wrong word list can't pass: "clinic", "doctor", "urgent care" and "free clinic" each include the primary-care places ids 28, 40, 41, 145, 151 and 156; "doctor" does not include 988 (id 59), 211 (id 71), Swope's showers (id 2) or SAVE (id 95)
  - [ ] "id", "photo id", "lost id", "id card" and "social security card" each find exactly ids 91, 92 and 93; "birth certificate" those and id 253
  - [ ] "suicidal", "kill myself" and "want to die" find 988 (id 59); "raped" finds id 65; "abuser" includes ids 55 to 58; "panic attack", "anxiety" and "depressed" each include ids 59 and 61; "overdose" includes id 59 and shows the 911 line, which only "narcan" and "overdosing" below show too
  - [ ] "toothache" finds the 11 places of "dentist", and "free toothache" those of "free dentist" in the same order with the same price lines; "electricity", "light bill", "power bill" and "gas bill" the 15 of "electric bill"; "winter coat" the 20 of "coat"; "nowhere to go" the 37 of "shelter"; "narcan" and "overdosing" what "overdose" finds, with its 911 line; "emergency room" the 33 of "clinic" under its own 911 line; none of them, typed letter by letter, shows the empty state
  - [ ] the built files in `client/build/static/js` hold no `(?<!` and no `(?<=`
  - [ ] "section 8" finds exactly the four housing authorities (ids 101, 238, 239 and 251); "food 2" finds what "food" finds; "(816) 474-4599" and "816-474-4599" find ids 43, 44 and 60 and nothing else
  - [ ] "for the" shows the full list, "homeless" alone finds 15 places, and "zzzz" the empty state
  - [ ] "domestic abuse", "abused women" and "domestic violence" find the same five places (ids 55 to 58 and 62)
  - [ ] "tooth pain" shows the sentence "No place matches every word. Closest matches:" and the same 11 places as "dentist"; "food blorple" the same sentence and the places "food" finds; "food" alone no sentence; each of the first two sends `search` with `n: 0`
  - [ ] on A1a's fixture "food bank", "food banks" and "pantry" find the same places, "food bank 64127" finds at least one, and "soup kitchen", "place to sleep", "medicine", "electric bill" and "i need food" each find at least one
- **A7b A searched service shows its own hours** (`client/src/lib.js`, `components/ResourceList.js`, `ResourceDetail.js`, `MapView.js` popup, `client/src/lib.test.js`). After A7. As built: `search.js` picks the segments (`segments`, `scoped`; on 218 queries and 577 place readings it picks what the script's `readings` picks), `hours.js` reads a text through picked segments (`pickSegments`, `readParsed`, `nextParsed`), and `placeStatus(place, clock, { search, text })` in `status.js` puts the rules together. The badges get the search through `SearchContext` (`clock.js`), so the card, the sheet and the popup follow with no prop of their own, and the printout and the admin screens, which stand outside it, keep the place's own status. Three things the checks decided: a segment with days and no time ("Laundry Tue-Thu") is closed on its other days even while the place is open, because its times are the place's own; a last word of one or two letters is left out after the phrase swap, so "urgent ca" is still the clinic; and whenever the search narrows a place's hours the badge starts with the service, also when no segment names it ("Laundry: opens Mon 12 pm" at Trinity UMC). With "women shower" typed the status of each place is its own, and the badge may start with "Showers:". With two different services that agree, the badge names neither. Unit checks in `client/src/service.test.js` and `searchPage.test.js`, browser checks in `e2e/checks/a7.py`.

  **Build.**
  - Some places list hours per service: The Beehive (id 21) is open on Tuesdays for housing help, but its dentist comes on Wednesdays only. While a search is on, `placeStatus(place, clock, words)` reads only the segments that name what was typed. Days are worked out first, for the whole text (A1b): a picked segment keeps the days it takes from an earlier one, so Neighbor2Neighbor's "Breakfast 9:00am-10:15am" (id 11) stays Mon-Fri.
  - A segment's name is its words outside brackets, days and times, plus two kinds of bracket when they hold a service's word: "(lunch only)" makes the segment that service's alone, and "(with pantry)" adds the pantry to a segment that stays a general one. Trinity UMC (id 14, "Mon 12:00pm-1:00pm (with pantry); Sat 12:00pm-1:00pm (lunch only)") is then closed for "pantry" on Saturday. Other brackets ("by phone only", "drive-thru only") name nothing here.
  - A bracket that gives a service its own time is a segment of its own on the same days: TLFRC Emancipation Station's "Mon-Fri 8:30am-2:30pm (lunch at 12pm)" (id 3, the only one today) reads as "Mon-Fri 8:30am-2:30pm" and "Mon-Fri lunch 12pm" (`segments` in `qa/scripts/search-words.py`, S34). "Meal", "lunch" and "food" then read the noon start, so the place is never "Open now" for a meal at nine in the morning. With the search empty nothing changes.
  - The typed text goes through A7's phrase swap first (`swap` in the script, one function for matching, prices and hours), so "urgent care" reads the same hours as "clinic". A typed word then picks a segment directly or through A7's same-meaning list, with its plural ending or without, except that bare "health" picks nothing ("Behavioral health" isn't a doctor). "Food", "hungry" and "feed" pick pantry, meal, breakfast, lunch and dinner alike; "meal", "eat", "soup" and "soup kitchen" pick all of those but the pantry (`kin` and `scoped` in `qa/scripts/search-words.py`). "Hot" picks nothing on its own.
  - A half-typed word reads the hours of the words it can become (A7's `ends`; `readings` in the script), counting only those that find the place. When two of them would give different statuses there, the status is `check` until the word is finished. On today's list that can happen at one place: "pan", on the way to "pantry" or "pants", at Abundant Life's Independence campus (id 119). One or two letters don't name a service yet, so the badge names none and shows the place's own status.
  - "Walk-in" on a food place counts as food, because it says how you get the food, not what else is there: Shawnee Community Services (id 211) and Hope Chapel (id 196) keep their own status for "food".
  - When the picked segments read closed, `appointment` or `phone` while a general one is open (no name, or "Drop-in", "Walk-in", "Campus", "Office"; these names are never picked themselves), the status is `check`, because we can't tell whether the service runs then.
  - When no segment names the service, the segments that name another one are left out, so a place never reads "Open now" for rent help because its food pantry is open. The segments that name no service decide, and the badge is the place's usual one: at Bishop Sullivan (ids 22 and 23) "rent" reads "Mon-Thu … (call for appointment)" and not the pantry's hours.
  - When only other services' hours are listed, the status is `check` and the badge names the service: "Dental: check hours" at Seton Center (id 139), whose hours are its food pantry's alone.
  - When no segment names the service but a sentence of the description or eligibility does and asks for an appointment, the status is `appointment` at every hour: "Rent: by appointment", "Utilities: by appointment" and "Clothes: by appointment" at Seton Center ("Clothing closet and rent/utility help by appointment"), and "Water: by appointment" at True Light (id 100), whose general hours would have read "Open now". Hours with an appointment note that names no service stay A1c's; a note that names another service ("Clothing Wed by appointment") changes nothing for this one (`service_note` in `qa/scripts/notes-outside-hours.py`, S32 and S35).
  - Two more kinds of sentence count when no segment names the service (`service_sign` and `service_time` in the same script, S34). One that asks people to sign up for it gives `appointment` with "Mail: sign up first" (Hope Faith, id 20). One that gives it a clock time gives `check` at every hour, because the place's general hours aren't that service's: "Meals: check hours" at Shelter KC (id 47, "4:30pm "Taste & See" meal", whose hours list only intake and check-in), "Clinic: check hours" at Hope Faith (a shuttle at 7:20 am and a mobile unit every other Thursday) and "Rent: check hours" at the Catholic Charities Welcome Center (id 86, calls taken "Mondays at 8:30am").
  - What counts as a service is `SERVICES` in the script: the words of the records' own services field and of A7's same-meaning list, without the ones that say who or how ("women", "youth", "free", "mobile", "shelter", "hotline"; `NOT_A_SERVICE`). Any other typed word (a name, a city, "women") changes nothing.
  - "Pantry" and "grocery" name the same service. At Center of Grace (id 187), which lists its meals alone, "food" reads the meals and "pantry" reads "Pantry: by appointment", as its description says.
  - A picked segment with days but no time (TLFRC, id 3, "Laundry Tue-Thu") takes the times of the place's own hours on those days: `open` on Tue at 10:00, `closed` on Mon with "Laundry: opens Tue 8:30 am".
  - With two services typed ("food clothes"), each word that names a segment is read on its own. When they agree, that is the status (two open ones agree, and the one that closes first says when); when they don't, it is `check` and the badge reads "Hours differ by service", so a place where only one of the two is open never counts as open for both.
  - Words that stand together in one entry of the place's own services, such as "HIV Testing" or "Rent Assistance", are one service, not two: the segments that name the most of them are read. An entry that joins two things ("and", "&", a comma) doesn't count as one.
  - The badge starts with the service, so it can't be read as the whole place: "Dental: open now", "Clinic: by appointment", "Dental: opens Wed 11 am" (A1f's "Closed ·" drops out, because the name takes its room) and "Dental: closed now" when no opening is known.
  - The name is Food, Meals, Pantry, Dental, Clinic, Clothes, Laundry, Rent or Utilities for those words and everything that means the same; any other picked word is shown as typed ("Lunch: opens Mon 12 pm").
  - Measured on all 121 cards closed on a Sunday at 22:00 (S28), "Breakfast: opens Mon 8:30 am" takes no more rows than A1f's own badge at 390, 375 and 360 px; at 320 px A1f's hidden "opens" keeps it on one row. With "closed · opens" kept in, 78 cards grew at 360 px.
  - Card, sheet, popup, and later C4a's map card and C4d's rows use it while the search is on; the printout and the copied text, which have no search, keep the place's own status.
  - "Open now", its count and B3f's order go through `placeStatus`, so they follow without code of their own.
  - Category chips don't do this: a chip stands for the kind of place, and the card's hours line shows the rest.

  **Why.** Without it, "dentist" with "Open now" on sends someone with a toothache to The Beehive on a Tuesday. It touches 4 places for "dentist", 7 for "clinic", 3 for "laundry", 8 for "clothes", 10 for "food", 12 for "pantry" and "food pantry", 11 for "meal", 3 for "rent" and 5 for "electric bill" (S29, S30); the sentences with a sign-up or a clock time add id 47 for "food" and "meal", id 86 for "rent" and "electric bill" and id 20 for "mail" (S34). On a Monday at 10:00 Seton Center and Bishop Sullivan on Troost would otherwise read "Open now" for rent help from their pantry hours.

  **Check:**
  - [ ] `CI=true npm test` passes: with "dentist" typed, id 21 at Tue 13:00 is `closed` and its badge reads "Dental: opens Wed 11 am", at Wed 13:00 `open`; with the search empty it is `open` at both times
  - [ ] with "denti" typed, id 21 is `closed` at Tue 13:00 and `open` at Wed 13:00, as with "dentist"
  - [ ] a test types "dentist", "clinic", "laundry", "clothing", "pantry", "food pantry" and "urgent care" from their third letter on: at Tue 13:00, Wed 13:00 and Sat 12:15 no place reads `open` that the finished word, or another word the letters can become, doesn't give as `open`
  - [ ] with "doctor" typed, Swope Independence (id 155) is read by "Clinic Mon-Fri 8:00am-5:00pm" alone (Mon 17:15 → `closed`, with the search empty → `closing`)
  - [ ] with "rent" and with "eviction" typed at Mon 10:00, id 139 is `appointment` with "Rent: by appointment", id 23 has the status its first segment alone gives, and neither is `open`; at Mon 14:00 the same for id 22; with the search empty, ids 23 and 139 are `open` at Mon 10:00
  - [ ] with "electric bill" typed ids 119 and 126, with "clothes" id 7, with "dentist" ids 27 and 139, and with "clinic" ids 1 and 27 are `check` at every hour of a week; with "electric bill" and "clothes" id 139, with "pantry" id 187 and with "water" id 100 are `appointment` at every hour, while id 100 with the search empty is `open` at Mon 10:30; a copy of id 100 with "; Clothing Wed by appointment" added to its hours still gives `appointment` for "water" at Mon 10:30
  - [ ] with "laundry" typed, id 3 at Mon 10:00 → `closed`, "Laundry: opens Tue 8:30 am"; at Tue 10:00 → `open`; id 20 is read by "Laundry Mon-Fri 9:00am-12:00pm" alone
  - [ ] with "meal", "lunch" and "somewhere to eat" typed, the list has id 3 and it is `check` at Mon 9:00, 12:30 and 14:15, and `closed` at Mon 15:00 with "opens Tue 12 pm"; with the search empty it is `open` at Mon 9:00 and 12:30, and with "shower" too
  - [ ] with "meal" typed id 47, with "rent" and "electric bill" id 86, and with "clinic" id 20 are `check` at every hour of a week and never shown as open; with "mail" typed id 20 is `appointment` at every hour and reads "Mail: sign up first"; with the search empty ids 20, 47 and 86 are `open` at Mon 10:00
  - [ ] Trinity UMC (id 14): with "pantry" and with "laundry" typed at Sat 12:15 → `closed`, "Pantry: opens Mon 12 pm" and "Laundry: opens Mon 12 pm", at Mon 12:15 → `closing`; with "lunch" typed at Sat 12:15 → `closing`, at Mon 12:15 → `check`; with the search empty or "food" typed, `closing` at both times
  - [ ] with "meal", "soup kitchen" and "somewhere to eat" typed, the places that list only one meal keep their own status (ids 6, 7, 8, 10, 13 and 18), Hope City (id 128) at Mon 12:15 → `closing` and at Wed 13:15, when only its pantry runs → `closed`
  - [ ] with "food pantry" typed, no place reads "Hours differ by service"; the places with both meals and a pantry (ids 12, 17, 128 and 138) are read by their pantry segment alone, and id 187 is `appointment`
  - [ ] with "medical" typed, id 155 at Mon 17:15 → `closed`; with "hiv testing" typed, id 27 keeps its own status; with "toiletries" typed, Linwood (id 132) is read by "Clothes, toiletries & housewares Sat 10:00am-12:00pm"
  - [ ] a test types every service each fixture record lists, in that record's own words, and the place is found and never reads "Hours differ by service"
  - [ ] with "hope house", "olathe" and "women shelter" typed no place's status changes
  - [ ] words that mean the same give every place the same status at every hour of a week: "urgent care", "walk in clinic", "clinics" and "doctors" as "clinic", "dentists" and "teeth" as "dentist", "food pantry", "food bank" and "groceries" as "pantry", "medical" and "primary care" as "clinic", "lunches" as "lunch", "soup kitchen", "eat" and "hot meals" as "meal", "evictions" as "rent"; with "urgent care" typed, id 155 at Mon 17:15 → `closed` while its dentist is open
  - [ ] with "food" typed, Westport Presbyterian (id 19, "Breakfast Sun …; Drop-In Thu …") at Thu 12:00 → `check`; LifeConnection (id 131) on the 1st Saturday at 10:00, when only its clothes closet is open → `closed`
  - [ ] with "food" typed, id 211 at Mon 11:00 and id 196 at 2nd Tue 12:30 → `open`; id 11 at Mon 9:05 → `open` with "Food: open now", and at Mon 10:20, between breakfast and lunch while the place itself is open → `check`
  - [ ] with "food clothes" typed, LifeConnection (id 131) on the 1st and the 3rd Saturday at 10:00 → `check`, "Hours differ by service"; Linwood (id 132) at Sat 11:05, when both run → `closing`, because the clothes end at 12
  - [ ] with "dentist" typed at Sun 22:00, no closed badge takes a row more than with the search empty, at 360×640 and 320×568
  - [ ] with "women shower" typed no place's status changes

**Group B — first paint holds still**
- **B1a Skeletons** (`ResourceList.js`, `EventsList.js:67`, `CommunityPosts.js:42`, `App.css`). As built: the rows are `client/src/components/Skeleton.js`, made from the real card's parts with blank text (class `skeleton-place`, never `resource-item`, so nothing counts them as cards), so a row is as tall as a plain card (name, badge, one line of address, one of hours, buttons: 178 px at 390 and 1280 px wide); the loading sentence stays for screen readers only (`role="status"`, visually hidden), and A4d's "This is taking long." now stands above the rows, not under them. Checks: `e2e/checks/b1.py`.

  **Build.** Skeleton rows the height of real cards while resources, events or posts load (until A4d's line or the saved copy takes over), in place of "No resources match" and the "Loading…" text. The first animation in the app ships here, so its off switch does too: one `@media (prefers-reduced-motion: reduce)` rule sets every CSS transition and animation duration to 0, later items included.

  **Check:**
  - [ ] with `/api/resources` delayed 3 s on a cold load, skeleton rows show and "No resources match" never appears
  - [ ] each skeleton row's height equals a real card's ± 2 px
  - [ ] Community's first visit, with `/api/community/*` delayed, shows skeleton rows for events and posts, not "Loading events…" / "Loading posts..."
  - [ ] with reduced motion emulated, no skeleton row has a computed animation-duration above 0
- **B1b Static crisis strip** (`CrisisStrip.js`, new `client/src/crisisLines.json`, `App.js:415`, `TakeawayView.js:86-89`, `App.css:1407-1422`). As built: `client/src/crisis.js` reads the file (`crisisLines`, `featuredLines`, `crisisLabel`); the file holds no ids, because a record and its bundled line are matched by name; the live crisis records on the day of the run equal the frozen list's 22. The short names stand under the numbers at every width (desktop keeps the words "Crisis lines" and loses the full names in the row, which B1d's opened list shows). On phones the row shares its spare room out (`justify-content: space-between`), "N more" breaks onto two lines under 390 px, not only under 360, and under 360 px the number is 14 px: at 13 px names and one-line "18 more" the three names stood 2 px apart at 360 px and read as one sentence. Measured: one 59 px row at 390, 375, 360 and 320 px, at least 6 px between a name and the next number, CLS 0.001 on the cold load. Tests: `client/src/crisisLines.test.js`, `e2e/checks/b1.py`.

  **Build.**
  - Crisis numbers are bundled from the live list on the day of the run (22 records on 2026-12-12, 3 of them missing from `data/resources.json`), so the strip renders on first paint; the API copy replaces them when it arrives.
  - Each number in the collapsed row gets a short name under it, inside the same 44 px tap target: "988 / Suicide, crisis", "211 / Any help", "(816) 474-4599 / Homeless hotline" (15 px number; the name in the text colour at 13 px, and at 11 px below 360 px wide, where 13 px would not fit).
  - The row may wrap (`flex-wrap: wrap`): with 130 % text, "18 more" drops to a second row (strip 103 px) instead of running 29 px off a 390 px screen, and below 360 px wide "N more" may break onto two lines (S18).
  - Each link also gets `aria-label` that starts with the words on screen, "<number>, <short name>: <full name>" ("988, Suicide, crisis: 988 Suicide & Crisis Lifeline"), so voice control finds it by what it shows (WCAG 2.5.3).
  - On phones the collapsed strip becomes one row: the words "Crisis lines" and their icon go (the names say it, and the section keeps `aria-label="Crisis lines"`), which leaves room for "N more" on the same row (today it wraps, and the strip is 65 px tall, S7); with D2b's 44 px numbers and "N more" the row is 59 px tall (S8, S15).
  - When the fetch fails and there is no cache, the bundled numbers are the only ones shown.

  **Why.** On phones the collapsed row hides names today (`App.css:1407-1409`, deliberate per `CrisisStrip.js:57-58`), so a person in crisis sees three bare numbers. At normal text size naming the numbers adds no height: the strip stays 59 px, one row down to 320 px (S15, S17).

  **Check:**
  - [ ] with `/api/resources` delayed 3 s, the strip and its numbers are on screen before the response
  - [ ] the QA suite's cold load has CLS in the first 8 s ≤ 0.02 (baseline 0.088, S3 §A; valid here because no input happens, and B1a's skeletons hold the list's height)
  - [ ] at 390×664 the collapsed strip is one row tall, the words "Suicide, crisis", "Any help" and "Homeless hotline" are visible, each inside its number's link, and each link's accessible name starts with its visible text and contains its line's full name
  - [ ] the collapsed strip is also one row at 360×560 and 320×568 (at 320: 10 px strip padding and 5 px in "N more", S15), and no two links' boxes overlap
- **B1f Crisis numbers and the list before the script runs** (`client/public/index.html`, `App.js:107-123`, `client/src/crisisLines.test.js`). After B1b. As built: the static numbers use the app's own classes (`header`, `crisis-strip`, `crisis-line`), so the stylesheet places them where the strip will stand, and the inline styles only keep them 44 px tall without it; three hidden fillers (the header's buttons, the label's icon, "18 more") hold the spacing, and the words "Crisis lines" show on desktop and are the section's `aria-label` on phones, as in B1b. On `/admin` the head script hides the numbers (`.is-admin`) and sends nothing. The early request is skipped when the build has `REACT_APP_API_URL` set, and `fetchResources` in `App.js` takes `window.firstList` once. The one-request check is in the suite in both engines (`e2e/checks/b1.py`; `run.sh` now installs WebKit too): 1 request in Chromium and in WebKit 27.2; the study's `one-request.cjs` gave 1 on five Chromium loads and could not start its own WebKit build. **Once**, run on 2026-12-12 against two local builds (this run and the commit before it, each on `e2e/serve.js`), not preview deploys: `first-paint.cjs` exit 0, median first card 2,632 → 2,107 ms (525 ms sooner), first paint 1,648 → 600 ms. Tests: `client/src/crisisLines.test.js`, `client/src/firstList.test.js`.

  **Build.**
  - Two small additions to the HTML page itself.
  - First, the three featured numbers stand inside `<div id="root">` as plain `tel:` links with B1b's short names, under the words "Crisis lines", with a few inline styles: 44 px tall, in the theme's colours, at the height where B1b's strip will stand.
  - React replaces them when it starts.
  - If the script never runs (blocked, failed, or a browser too old), they stay, and `<noscript>` reads "This page needs JavaScript to show the list. For help finding food or shelter, call 211." 
  - Second, the theme script in `<head>` also sends the list request itself, `window.firstList = fetch('/api/resources')…`, with a guard for browsers without `fetch` and not on `/admin`, which shares the page: the list is then asked for at once, not after the script has been downloaded and run.
  - The app's first load (`App.js:107-123`) waits for `window.firstList` when it is there and sends its own request when it isn't; Retry always sends a new one. An error in the early request is handled by the app like one of its own.
  - Not a `<link rel="preload">`: Safari's engine doesn't hand that answer to the app. It downloads the list a second time (31 KB on limited data) and gains nothing (S25).

  **Why.** Until the script has run, the page is white and the list hasn't been asked for (`client/public/index.html`: an empty `#root`). Measured on the live site with S3's throttling (S23): the first card shows after 2.6 to 3.1 s today and 2.0 s when the list is asked for early (3 runs each; S25 gives the same for the script used here: 2.60 → 2.00 s, 5 runs each); with the links as well, the first thing on screen comes after 0.6 s instead of 1.6 s. On a 400 kbps line (one run each): first thing 4.9 → 1.7 s, first card 8.5 → 5.6 s. The script, stylesheet and list weigh the same; the page grows by less than 1 KB. B5 and B6 make the script smaller, so the gain will shrink; not measured.

  **Check:**
  - [ ] with the main script held back 5 s, the three numbers are on screen within 1 s of the HTML's arrival, each at least 44 px tall, and the list request has already been sent
  - [ ] when the app takes over, the first number's link moves by at most 8 px at 390×664 and 1280×800
  - [ ] `node qa/scripts/one-request.cjs <playwright> <preview url>` exits 0: a cold load sends exactly one `GET /api/resources` in Chromium and in WebKit (Safari's engine); once by hand on an iPhone, the server log shows one too; `/admin` sends none from the head script
  - [ ] with the early request answering 500, the page shows A4's error with Retry, and Retry fills the list
  - [ ] with JavaScript off, the page shows the three numbers and the 211 sentence
  - [ ] `CI=true npm test` passes: the numbers and names in `index.html` equal the three featured ones in `crisisLines.json`
  - [ ] **Once:** `node qa/scripts/first-paint.cjs <playwright> <preview url> <preview url of the commit before this run>` exits 0: it changes nothing in flight, loads both builds five times in turn and asks for a median first card at least 0.4 s sooner than the older build (tried in round 30 on local copies of the live page, without and with the head script: 2,624 → 2,030 ms, S26). It refuses to run when the new build doesn't ask for the list in its HTML, or when the older one already does. What stays in the suite is the check above that the list request leaves while the main script is held back
- **B1d Expanded crisis list** (`CrisisStrip.js:40,73-78`, `App.css`). As built: each row is one link (number, name, hours), 44 px tall; on phones the name stands under the number in every row. "N more" still counts the lines not in the strip. Measured: the opened list ends at 454 at 390×664 (nav 603, seven whole rows) and 399 at 375×553 (nav 492, six). Checks: `e2e/checks/b1.py`.

  **Build.**
  - After B1b.
  - The expanded list starts with the three featured lines, each with its name and hours, then the rest.
  - Every number in the opened list is a crisis number, so its rows and links are 44 px tall like the three in the strip.
  - Opened, the list must stay inside the screen: with those rows it would end at y = 1278 at 390×664, under the nav (603), and the page would grow a second scroller (S17).
  - At ≤ 900 px the opened list gets `max-height: 50vh; max-height: 50dvh; overflow-y: auto; overscroll-behavior: contain`; measured with the cap, it ends at 468 at 390×664 and 413 at 375×553 (nav 492), about six rows show at 390×664, and its last row can be scrolled into view.

  **Why.** The expanded list ("N more") shows the name and hours only of the lines not featured: it renders `rest` (`CrisisStrip.js:40,73-78`), which leaves out the three featured numbers, so on a phone their full names and hours are never on screen.

  **Check:**
  - [ ] after "N more" at 390×664, the expanded list shows the name and hours of each of the three featured lines as well as the rest
  - [ ] at 390×664 and 375×553 the opened list ends above the nav's top, its last row scrolls fully into view, every link in it is at least 44 × 44 px, and the document is no taller than the screen
- **B1g Safe Place, and the six printed crisis lines** (`CrisisStrip.js:19`, `TakeawayView.js:86-89`, `ResourceList.js:125`, `data/resources.json:1723-1731`). After B1d. As built: how to text a line is a field of `crisisLines.json` (`text`: number, first word, the link's words and the provider's sentence), read by `textAction()` and `smsHref()` in `client/src/crisis.js`; the six printed lines are `printedLines()` there. In the opened list the whole Safe Place row is the `sms:` link ("Text 44357", the name, then the provider's sentence), not the five digits alone, so it is 44 px tall like every other row (B1d); "N more" now reads "19 more". The provider's page was read again on 2026-12-12 and still says "Text SAFE and your location (city, state, or ZIP) to 4HELP (44357)." The owner's edit of the live record (id 73, description) is still to be made; the app doesn't depend on it. Tests: `client/src/crisisLines.test.js`, `e2e/checks/b1.py`.

  **Build.**
  - A crisis record without a phone (Safe Place, `data/resources.json:1723`; live id 73, `phone: ''`) shows as a text row in the expanded list and the printout, and its list card carries an `sms:` link as its one action, text "Text SAFE and your ZIP to 44357", `href="sms:44357?&body=SAFE%20"`, so the message opens as "SAFE " with the cursor after it, ready for the ZIP, and the link says what to add; it never fills in the ZIP by itself, because the one set on the page may not be where the person is (the `?&` form is meant to pre-fill the message on both iOS and Android; *Inferred, Medium*, from common use, not tested here, so the link text carries what to send either way), recording `call` with its id; the card renders no description (`ResourceList.js:105-150`), so the link text carries the whole instruction, and the card's address line, "Text 4HELP", is not rendered, because the link now says the same thing better.
  - Only Safe Place's line goes: the other cards with no findable address keep theirs ("Confidential - call hotline" on four domestic-violence shelters, "Call for location" on 21 records), because that line tells the reader why no address is shown and what to do instead.
  - Its record says only "Text 4HELP" (`data/resources.json:1730-1731`), which leaves out what to send, so the row carries the provider's full instruction, "Text SAFE and your location (city, state, or ZIP) to 4HELP (44357)" (S9), with 44357 as an `sms:` link; the same words go into that record's description in `data/resources.json`.
  - The live record needs the same edit in the admin page; that takes an admin sign-in, so the owner makes it, and this run passes without it; the printout footer caps at 6 lines (`TakeawayView.js:86-89`) and fills the last three in the API's order, which today prints no domestic-violence line; the six are now chosen by name: 988, 211, Hotline for the Homeless, Domestic Violence Hotline (KC), Safe Place and Johnson County Street Outreach (for people sleeping outside), and one that is missing from the live data gives its place to the next line in the list.

  **Why.** Safe Place needs the link because it has no Call button (`ResourceList.js:125`) and A3 removes its Directions (no findable address), so after C5c shows the Crisis group open it would otherwise offer only "Details".

  **Check:**
  - [ ] the rendered expanded list and the printed takeaway both contain the Safe Place row, and its text contains "SAFE", "4HELP" and "44357"; the printed takeaway's six crisis lines are the six named above
  - [ ] Safe Place's list card has a link whose `href` is exactly `sms:44357?&body=SAFE%20` and whose text contains "SAFE" and "ZIP" (and once by hand, on one iPhone and one Android phone: a tap opens a message to 44357 reading "SAFE " to which a ZIP can be typed; if either opens it empty, record it and keep the link), and no `.address` element
  - [ ] Hope House's card still shows "Confidential - call hotline"
- **B1e Crisis list in groups** (`client/src/crisisLines.json`, `CrisisStrip.js`, `App.css`). As built: `groupedLines()`, `GROUPS` and `OTHER_GROUP` in `client/src/crisis.js`; a group's lines keep the file's order. On desktop the groups stand in columns, each kept whole, and the opened list is capped at 70vh there too: with headings it was 700 px tall on a 1280×800 screen (about 330 px now). Tests: `client/src/crisisLines.test.js`, `e2e/checks/b1.py`.

  **Build.** After B1d. The expanded crisis list keeps the three featured lines on top, and the other 19 stand under short headings: "Violence and abuse" (ids 62, 55, 56, 57, 58, 65, 63), "Mental health" (61), "Young people" (73, 64, 69, 118), "LGBTQ+" (117, 70), "Alcohol and drugs" (66, 67, 68), "A place to sleep" (182) and "Food help" (72). The group is a field in `crisisLines.json`, matched to the live records by name; a live line it doesn't know goes last, under "More lines". Headings are real `h3`s, so a screen reader can jump between them, and they scroll inside B1d's capped list.

  **Why.** Opened, the list is 22 rows in no order a reader can use.

  **Check:**
  - [ ] opened on A1a's fixture: the three featured lines, then seven headings, each with its lines, 22 lines in all and none twice
  - [ ] with a made-up crisis record added to the mocked response, it shows under "More lines"
  - [ ] B1d's checks still pass
- **B1h Text and chat with the crisis lines** (`client/src/crisisLines.json`, `CrisisStrip.js`, `ResourceList.js`, `ResourceDetail.js`, `TakeawayView.js`, `usage.js`). After B1e. As built: the four providers' pages were read again on 2026-12-12 and say what S36 recorded (988: "Text: 988", chat at `chat.988lifeline.org`; Trevor: text "START" to 678-678; trafficking hotline: text 233733; runaway line: text 1-800-786-2929). `isPhone()` lives in the new `client/src/device.js` with the device reading it shares with the usage report, and `usage.js` re-exports it; components import it from `device.js`, because the unit tests replace `usage.js` whole. `TextAndChat` in `CrisisStrip.js` draws the pair in the opened list and in the detail sheet (Safe Place's sheet gets its text link the same way); `chatLink()` and `callOrText()` are in `crisis.js`. A text or chat from the opened list while only the bundled copy is on screen records `call` with the line's name, since there is no id yet. Tests: `client/src/crisisLines.test.js`, `e2e/checks/b1.py`.

  **Build.**
  - Four of the 22 lines also take texts and online chats, by their own pages (S36): 988 (text 988; chat at `https://chat.988lifeline.org/`), The Trevor Project (text START to 678-678; chat from `https://www.thetrevorproject.org/get-help/`), the National Human Trafficking Hotline (text 233733; chat from `https://humantraffickinghotline.org/en/contact`) and the National Runaway Safeline (text 1-800-786-2929; chat from `https://www.1800runaway.org/youth-teens/get-help`).
  - They are two optional fields, `text` and `chat`, in `crisisLines.json`, matched to the live records by name as the groups are (B1e). The live records have no such fields, so B1c doesn't compare them.
  - In the opened crisis list and in the detail sheet each of the four gets "Text 988" (or "Text START to 678-678" and so on) and "Chat online", each 44 px tall.
  - On a phone the text is an `sms:` link; elsewhere the same words are plain text, because a library computer can't send one. The test is `isPhone()`, which this run exports from `usage.js` (A5 says what it is).
  - On a phone their list cards show the text link where Directions would stand (A3 gives these four no Directions), so it is also in the cards B3g opens at night, with 988 first.
  - The opened list starts with one sentence, "No phone service? 988 also has an online chat.", with the chat as its link: a chat needs only Wi-Fi, a text needs phone service (*Inferred, High*).
  - The printout's 988 line reads "988 · call or text".
  - The collapsed row stays as B1b has it: there is no room for a second action at 320 px (S15), and "Suicide, crisis" says more than "call or text" would.
  - Both links record `call` with the line's id, as B1g's does. Chat opens in a new tab with `rel="noopener noreferrer"`. The chat page stays in that browser's history, which we can't prevent on a shared computer; its address names the service, not the person.

  **Why.** Some visitors have Wi-Fi but no minutes, and some can't speak aloud where they are. The site's own record for 988 says "Call or text 988", but only in a description that no card shows, and no link sends the text.

  **Check:**
  - [ ] at 390×664 with a phone's user agent, the opened list has exactly four lines with a text link and a chat link, each at least 44 px tall, and 988's are `sms:988` and `https://chat.988lifeline.org/`
  - [ ] with a desktop user agent the same four show the text words without a link, and the chat link
  - [ ] under the Crisis chip 988's card shows Call and "Text 988" on a phone, and no card of the other 18 lines gains a button (Safe Place keeps B1g's)
  - [ ] the printed 988 line holds "call or text"
  - [ ] B1d's checks still pass: the opened list ends above the nav at 390×664 and 375×553
  - [ ] once by hand, on one iPhone and one Android phone: "Text 988" opens a message to 988 (don't send it), and the four chat links open the provider's page
- **B1c Crisis drift guard** (new `scripts/check-crisis.js`, a scheduled GitHub Action, a unit test). As built: one function, `compareCrisis(bundled, records)` in `scripts/check-crisis.js`, is run by the script and by the unit test (`client/src/crisisLines.test.js`, against `client/src/__fixtures__/crisisRecords.json`, the 22 live crisis records saved on 2026-12-12). It compares name, number and hours, and for the one line without a number the record's own text line (its address field, "Text 4HELP", kept in the bundled file for this). The script takes a URL or a saved response as its argument and exits 1 on a difference, 2 when the site can't be read; the Action is `.github/workflows/crisis-drift.yml` (daily, no secret). Run on 2026-12-12: exit 0 against the live API, exit 1 against a doctored copy (hours changed, one record removed, one added).

  **Build.** A unit test compares the bundled crisis set (name + number or text + hours) with a copy of the live crisis records saved in the same run (`crisisRecords.json`, a test file of its own, so A1a's frozen list stays frozen) in both directions, so a line added or removed on either side fails. `scripts/check-crisis.js` makes the same comparison against the live `/api/resources` and runs daily in a scheduled GitHub Action, because an admin edit changes the live data without a deploy; a red daily job is the signal to rebuild.

  **Check:** the unit test fails when one crisis record is deleted from a copy of that file, when one is added to it, and when one record's hours change from "24/7" to "Mon-Fri 9:00am-5:00pm" with its name and number unchanged, and when a bundled line has no group (B1e); `check-crisis.js` exits 0 against the live API and non-zero on a doctored response.
- **B2 Location row** (`LocationBar.js`, `App.css`, `App.js` radius row `:299-314` and `showDistance` `:171`). As built: the asking row is `.location-asking` in `LocationBar.js` (the 13 px line, hidden under 600 px tall and kept as the group's `aria-label`, over `.location-row`); "Enter a ZIP", "Skip" and "Back" are `.location-textlink` (underlined, 44 px). App passes `askZip`, a counter that opens the ZIP form after a failed fix (also for a browser with no geolocation). The settled words stay today's ("Distances from you" / "Distances from 64127" / "No distances"), and only a rough fix reads "Roughly here"; "Near you" waits for B4c. Measured at 390×664 with the frozen list: the question, the ZIP box and "Locating…" give a head of 496 px (514 before) and the first card's top at 630, 360 and 375 wide the same, 478 at 320×568 where the line is hidden, and at 1280×800 275 px (249 before, +26: 44 px controls and the line); the first card's top is 596 skipped, 639 with a ZIP, a precise device fix or a rough one (a row is added, B4c's to remove), 648 after a rejected ZIP and after a failed fix (head 514). Back clears a sentence left by a rejected ZIP, and the question state no longer shows an error row, since a failed fix now opens the form. Tests: `client/src/location.test.js`, `e2e/checks/b2.py`. The two error sentences now end "or go back to skip": the open form has Back, not Skip.

  **Build.**
  - No height is reserved for the tallest state, because the phone head is already 514 of 664 px (S8; S3 recorded 505; B4).
  - In the question and ZIP form states, a 13 px line above the controls asks "Show the closest places first?", so "Skip" has something to answer; it goes once a location is set or skipped, and on screens under 600 px tall, where the row's `aria-label` still carries it (S15).
  - To keep the first screen calm, "Use my location" is the only filled button in the head on a cold load; "Enter a ZIP" and "Skip" are underlined text links, still 44 px tall, at the same head height (320 px at 390 and 360 px wide, S18).
  - The ZIP box and the search box take 16 px text (today 15 and 14 px, `App.css:698,376`), on every screen: iPhone Safari zooms the whole page in when a field under 16 px is tapped (a test page in the iOS 27.2 simulator: 1.14× at 14 px, 1.07× at 15 px, none at 16; S21), which is the abrupt jump this plan is about, on the two fields most people use.
  - The search box's top and bottom padding goes from 11 to 10 px, so the head keeps its height; B4c's radius select is 16 px too, 6 px wider, and nothing wraps from 320 px up (S21).
  - The ZIP form's visible label shortens from "Your ZIP code" to "ZIP" (still a `<label for>`, `LocationBar.js:36`): measured under B4, the long label wraps the form to two rows (card top 540, badge bottom 644), the short one keeps it to one (S8). It stays visible rather than visually hidden, because it is the form's only visible label.
  - An error sentence takes its own row, in two states: a rejected ZIP (the form stays open with focus in the field; under B4 at 390×664 with ZIP 99999: card top 528, badge bottom 632, S8) and a failed GPS fix, which opens the ZIP form with focus in the field and the sentence under it (today the sentence shows under the question pills and focus stays behind, `LocationBar.js:69`; the form is LocationBar's own `typing` state, `LocationBar.js:15`, so App tells it to open; the layout is the rejected-ZIP state's, so it isn't measured separately).
  - Both are short-lived, so neither gets a height target.
  - A rough device position (A3b) settles as "Roughly here" instead of "Near you", as long as "No distances", with the button's accessible name "Change: your device gave only a rough location, a ZIP is closer". B4c keeps those words.

  **Check:**
  - [ ] on a cold load `.location-primary` is the only button in `.find-head` filled with the accent colour, besides the active category chip
  - [ ] the asking states (question, ZIP field open, "Locating…") give `.find-head` the same height ± 1 px
  - [ ] record the first card's top y in the question state and in each settled state (ZIP set, device location set, skipped); that the settled ones are no lower is B4c's to prove, because until its one-row radius control exists a set ZIP adds a row (488 → 575, S8)
  - [ ] in the rejected-ZIP state and after a failed GPS fix (geolocation permission denied), record the first card's top (no target)
  - [ ] a rejected ZIP shows one sentence with `role=alert` and keeps focus in the ZIP field
  - [ ] a device position with an `accuracy` of 5,000 m reads "Roughly here", one of 50 m "Near you"
  - [ ] a failed GPS fix shows the ZIP form open with `document.activeElement` on `#zip-input` and one sentence with `role=alert` under it
  - [ ] after a choice `document.activeElement` is the "Change" button, not `BODY` (baseline `BODY`, S3 §B)
  - [ ] every `input`, `select` and `textarea` on the public page computes a `font-size` of at least 16 px, and the head is as tall as with the old sizes (± 1 px); once by hand on an iPhone: a tap in the search box and in the ZIP box doesn't zoom the page (Chromium can't show this)
- **B3a Count, empty state, search Enter** (`App.js:277-333`, `ResourceList.js:52-58`). As built: the rules are the new `client/src/empty.js` (`within`, `outsideArea`, `widerOffer`, `leadFor`, `noneWithin`), and `ListLead` in `ResourceList.js` draws what they return above the search notes, so the order is offer, "Closest matches:", cards; `ResourceList` itself returns nothing for an empty list. The count in the offer is the places that can be walked into (mapped, or known by ZIP) at that radius, not the phone lines, which is what makes ZIP 66062 and Shelter read "Show 18 within 25 mi" (25 shelters, 7 phone-only); a closest match never counts as an offer. With words typed the sentence reads "No shelter matches within 10 mi." (the radius may not be the reason) and with no location "No resources match"; the sentence is written whole for each of the nine kinds ("No place for veterans listed within 1 mi."). Outside the area is judged on every mapped place whatever its category, for a device or a ZIP origin, and shows exactly "Show all places" and "Enter a ZIP" (no Clear filters); "Enter a ZIP" resets the origin and bumps B2's `askZip`. When Clear filters or the offer leaves the page, focus goes to the search box on computers; phones are left alone so the keyboard stays shut. Events' chips key on an upcoming event, not only a loaded one, so a list of ended events shows no chips either. `.found-count` is 72 × 20 px and empty while loading (the takeaway label beside it still changes width with the count, so its left edge moves, not the row's height); the status line is `.count-status`, 1 s after the last change. Measured with the frozen list: first card top 596 at 390×664 and 345 at 1280×800 (skipped, unchanged by Food, Health, All); 630 before and after Enter on "food" at 390×664 (ZIP unset). Unit checks in `client/src/empty.test.js`, browser checks in `e2e/checks/b3.py`. When phone lines are left and no wider radius has a place, no sentence stands over them: every crisis line is a phone line, and "No crisis place listed within 10 mi." above the hotlines would only be in the way.

  **Build.**
  - Chips keep wrapping (stage 2).
  - The count gets a reserved width and height so its text change can't reflow the row (B3b puts the offline line in the same slot).
  - Add a "Clear filters" button to the empty state that resets category, radius, the search text and, once B3c ships, "Open now".
  - When a wider radius would show matches, a second button in front of it offers the smallest one that does, with its count: "Show 4 within 25 mi".
  - A7's closest matches stand under these buttons: a search with no full match inside the radius offers the wider radius first, then "Closest matches:" and their cards.
  - The same offer stands above the phone-only entries when they are all that is left: phone lines have no distance, so they pass every radius (`App.js:194`), and after A3 Shelter (7), Support (7), Youth (6), Health (5) and Food (1) each hold some (S25), so their list is never empty. Then the list starts with "No shelter listed within 10 mi." and the button "Show 18 within 25 mi" (11 of the 56 ZIPs with a centre have no mapped shelter within 10 miles; S21).
  - When no mapped place of any kind lies within 25 miles of the origin (a device in Topeka or St. Joseph, or a library computer whose browser guesses the wrong city), a wider radius can't help and "Clear filters" keeps the location. Then the list starts with "That location is outside the Kansas City area." and two buttons: "Show all places", which does what Skip does, and "Enter a ZIP", which opens B2's field. The phone-only entries follow, because a hotline answers from anywhere.
  - The sentence is `No <category> place listed within <radius>`, each written whole.
  - The count is also told to screen readers: one visually hidden `role=status` line repeats it a second after the last change, so typing doesn't make it chatter.
  - On phones, pressing Enter in the search box blurs it, so the keyboard closes and the first result isn't left under it.
  - The pressed state is E1's.
  - In Community, Events' category chips (`EventsList.js:73`) show only when the loaded list holds at least one item, because today they filter an empty list (Posts has none); a chosen category with no match keeps them.

  **Check:**
  - [ ] with zero events loaded, Events shows its empty sentence and no chips, and with one event the chips show, also under a category it isn't in
  - [ ] record the first card's top y first (baseline; CLS can't see input-driven shifts)
  - [ ] tapping Food, Health, then All leaves it unchanged (± 1 px) at 390 px and 1280 px
  - [ ] after entering ZIP 64127 (the radius control, pills on desktop and B4c's select on phones, appears only once there is an origin, `App.js:299`) and a search with no matches at radius 5, the button "Clear filters" empties the search box, resets the category to All and the radius to 10, and shows the full count
  - [ ] with ZIP 64127, radius 1 and a search that matches only farther away, the first button names the smallest radius with a match and the right count, and a tap shows those cards; with no match at 25 mi only "Clear filters" shows
  - [ ] at 390×664, typing "food" and pressing Enter leaves focus off the search box and the first `.resource-item`'s top where it was before Enter (± 1 px)
  - [ ] Whether that card sits above the bottom nav is B4's to prove: before B4 the head doesn't fit (first card top y=654, nav top y=603, S8), so B4's check repeats the search
  - [ ] with ZIP 66062, Shelter and radius 10, the list starts with that sentence and a button naming the smallest radius with a mapped shelter and its count, the phone-only entries follow, and a tap shows the shelters; with ZIP 64127 and Shelter neither is there
  - [ ] after a chip tap the status line holds the new count within 1.5 s, and typing "shelter" at 100 ms a letter changes it once
  - [ ] with the device position set to Topeka (39.05, -95.68), the list starts with "That location is outside the Kansas City area." with All and with Food chosen; "Show all places" brings the full list with no distances, and "Enter a ZIP" puts the focus in the ZIP field; none of the 56 ZIPs with a centre shows it
- **B3b Offline line** (`App.js:114-123,399-404`). As built: the slot is `.found-count` itself, now a persistent `role=status` box 28 px tall (two 14 px lines; B3a's 72 × 20 became 72 × 28, which adds no height because every row it sits in already holds something that tall); its content is the count (`aria-hidden`, the hidden `.count-status` still speaks it) or, when `useListLine` (`serverList.js`) returns words, `.found-line` with Retry; the line grows into the free space of its row (`.found-count-line`, 140 px at least, dropping to the print button's row when less is left) and wraps inside its two lines, so the first card's top is unchanged ± 0 px at 360 and 1280 in the asking, skipped and ZIP states. `useOnline` (`client/src/online.js`) follows the browser's `online` and `offline` events; the line shows when the browser is offline or the list's request failed (a failed fetch with a saved copy reads "Offline · saved", as the spec's check says), and App keeps no `loadedAt`, because A4's `list.at` already is the last good answer's time ("list loaded" when `from` is the server, "saved" when it is the copy). The words are the snapshot of `useClock` and `relativeTime(then, now)` takes the clock's own reading, so the line re-renders only when its words change and reads "3 hours ago" with no input; `ListNotice` (A4's "Couldn't refresh", still the words for Events and Posts) reads its age the same way. Done by A4/A4d already and not built again: the saved copy as the whole list, the "within 15 mi" banner's removal, "Still loading · saved 2 hours ago" with Retry and "Show the updated list" (both now drawn in the slot, no longer in a row above the list, which is what "moves into the same slot" asks for). The offline banner Community was to keep (`App.js:483`) had been removed by A4, so Community now has its own one-line notice, "Offline · events and posts may be out of date" (`role=status`, browser offline only); each Community list keeps A4's own notice for a failed fetch. The map line is `.map-offline` over the small map and the expanded one, shown only when the browser is offline (a failed request alone doesn't say the tiles can't load). Retry's tap area hangs 15 px above and below its 14 px line (about 44 px) so the slot stays two lines; it is not a 44 px tall box. Unit checks in `client/src/offline.test.js`, browser checks in `e2e/checks/b3.py`; A4's and A4d's browser and unit checks for the places now read the slot (`.found-line`), and "Couldn't refresh · saved" for the places reads "Offline · saved".

  **Build.**
  - Listen for the browser's `offline` and `online` events as well as failed fetches, and show the offline state inside B3a's reserved count slot, so it moves nothing (A4d's "Still loading" line moves into the same slot): while offline one line takes the place of the count (`role=status`), with a Retry button at its end. It has two wordings, because the two lists differ in age.
  - Loaded first, then offline: the whole city is still in memory, so it reads "Offline · list loaded 2 hours ago".
  - Nothing loaded, so the saved copy shows: it reads "Offline · saved 2 hours ago" (since A4 that copy is the whole list, so the banner's "within 15 mi", `App.js:401`, goes). Today `offlineSince` is set only in the second case (`App.js:117-121`), so App also keeps a `loadedAt` time from the last good response.
  - Both times go through `relativeTime` and A1d's shared minute clock, with a snapshot that is the phrase itself, so the line re-renders only when its words change (today it is computed only at render, `App.js:402`, `lib.js:120-132`, and an offline page left alone for hours still says "just now").
  - A4's "Couldn't refresh · saved X ago" notices read the time the same way. The slot reserves two lines, because at 360 px the line may wrap.
  - Community keeps the offline banner (`App.js:483`), and A4 adds each Community list's own notice when it falls back to a saved copy.
  - While offline the map shows one plain line over it, "Map needs a connection. The list still works.", because map tiles come from another site and the service worker doesn't keep them (`sw.js:40`).

  **Check:**
  - [ ] offline, the map shows that line and it is gone once back online
  - [ ] with the browser context set offline after load, the offline line appears with `role=status` and contains "list loaded", fits the reserved slot at 360 px, and the first card's top y is unchanged (± 1 px) at 360 and 1280 px (B4 later rewrites the phone half of this assertion and says so in its own Check)
  - [ ] with a saved copy present and `/api/resources` failing on load, the line reads "Offline · saved …", and fits the same slot
  - [ ] on Community, offline, the offline notice shows
  - [ ] with Playwright's clock installed before load and the context set offline after it, the line ends "just now", and after `page.clock.fastForward` by 3 hours it reads "3 hours ago" with no input
  - [ ] back online, Retry sends a new `/api/resources` request and the count returns
- **B3e Offline start after one visit** (`client/public/sw.js:19-31,49-72`). As built: the cache stays `kc-shell-v2` (A4c already renamed it and nothing has shipped under that name, so a second rename would throw away nothing more); the old-cache drop on activate is unchanged. `sw.js` holds the pure rules as plain functions (`pagePaths`, `manifestPaths`, `zipTablePath`, `sameFiles`, `strayPaths`), unit-tested by reading the file in `client/src/serviceWorker.test.js`; install fetches `/` and stores its files before `/index.html`, `swap()` runs in `event.waitUntil` after a good (ok, `text/html`) navigation answer and is queued so two loads never race. The ZIP table's chunk is named `kc-zips` (not `zip-table`) and is found in `asset-manifest.json` by that name. The saved page is addressed as `/index.html` only (the old `/` entry is gone), and a swap that finds the same names but a missing file refills the file. Deletion needs both the new and the old manifest and the old HTML: when any is missing nothing is deleted. `e2e/serve.js` gained `/__e2e/release?as=b|a` (the same build under other file names, so two releases can be visited in one browser); its files are the same bytes, so the ZIP table can't be tested offline in release B. Checks: `e2e/checks/b3.py` "B3e ...". Baseline before the change (clean profile, HTTP cache cleared, offline reload): the static first-paint markup showed with the three crisis links, no app and no card.

  **Build.**
  - The fix is in `sw.js` alone and adds nothing to the page: at install, read the `/static/` script and stylesheet URLs from the fetched `index.html` and cache them with it, and rename the cache `kc-shell-v2` so `activate` drops the old one (`sw.js:19,27-31`). It also caches A4b's ZIP table (2.3 KB gzipped; the chunk is named `zip-table` and its URL read from the build's `asset-manifest.json`), so a ZIP works offline.
  - The page's files are required: if one fails, the install fails and the browser tries again on a later visit.
  - The table is best effort: it is fetched on its own after the required files are stored, never through the same `cache.addAll`, its failure is swallowed, and an answer that isn't JavaScript isn't stored, so a missing 2.3 KB file can't cost a visitor the whole offline start.
  - A new release must not undo this. Today every online page load overwrites the saved `index.html` at once (`sw.js:51-57`), so a connection that drops between the new HTML and its new script leaves HTML whose script was never stored, and the next offline start is blank.
  - So the page is answered from the network as today, and the saved copy is swapped afterwards, in `event.waitUntil`: read the script and stylesheet URLs from the new HTML, store the ones that are missing, and only when all are stored put the new `index.html`; if any fails, the old HTML and its files stay.
  - Only an `ok` HTML answer counts, and a script URL that answers with HTML counts as failed (A4c).
  - A swap happens only when the new HTML names other files than the saved one; a page load with the same names changes nothing. After a swap, `/static/` files that neither build names are deleted, and the new ZIP table is fetched, best effort. A build names what its HTML or its `asset-manifest.json` lists, so the map file, the admin file and the ZIP table of the current build, which the HTML never mentions, stay stored (the manifest is read only then, and saved with the HTML). When it can't be read, nothing is deleted.
  - The map file isn't in that set (B6), so offline the Map side shows B3b's line.

  **Why.** Opening the site offline after a single visit gives a blank page today. The service worker registers on `load` (`index.js:22-28`), after the page has fetched its JS and CSS, and its install caches only `/`, `/index.html` and `/manifest.json` (`sw.js:23`); scripts and styles enter its cache only when fetched through it (`sw.js:63-72`), that is, on a later visit. The live server sends them with `Cache-Control: public, max-age=0, must-revalidate` (`curl -sI` on the live `main.*.js`, 2026-12-11), so the HTTP cache can't serve them offline either. Someone who visited once and opens the site again with no connection gets the cached HTML and a blank page, and never sees the saved copy or the crisis numbers.

  **Check:** in a production build, after one online visit (wait until `navigator.serviceWorker.controller` is set), clear the HTTP cache (CDP `Network.clearBrowserCache`, keeping site storage), set the context offline and reload: the saved list and the crisis numbers render, and ZIP 64102 sets the origin (A4b's "no ZIP-table chunk on a cold load" counts the page's own requests, not the worker's); record the baseline first (today `#root` stays empty); with the table's URL answering 404, the worker still becomes active and the same offline reload shows the list and the crisis numbers. Then across a release, with the worker file unchanged and two builds A and B whose script names differ: after a full visit to A, load B's HTML with B's script URL failing, go offline and reload → A starts, with the list; back online, load B in full, wait for the swap, go offline and reload → B starts, and the cache holds no file that only a third, older build named.
- **B3i A page load that never answers** (`client/public/sw.js:49-60`). After B3e. As built: `answerPage()` in `sw.js` races the network fetch against a 4 s timer (`PAGE_WAIT_MS`); when it fires, `wholeSavedPage()` checks that `/index.html` and every file it names are stored (B3e's rule, `pageIsWhole`) and only then answers with it; `/admin` (`isAdminPath`) sets no timer. The fetch is never cancelled: its answer is cloned inside the same chain and goes through `swapLater` in `event.waitUntil`, as B3e's. A failed request still gets the saved page at once, as before. The page's own head script and A4d work unchanged: the saved page asks for `/api/resources` when it starts, so a dead signal measured 4.0 s to the saved page and crisis numbers and 8.4 s to "Still loading · saved" with the cards (unthrottled run). Unit tests run the real fetch handler against fakes (`client/src/serviceWorker.test.js`); browser checks "B3i ..." are in `e2e/checks/b3.py`, with `e2e/serve.js` extended by `/__e2e/answer?path=/&as=hold` and `as=delay:<ms>`. The "first visit" bullet is covered by the unit test (no saved page, no answer from a copy) and by the third check, which empties the saved copy step by step; the worker is not yet in control on a real first visit.

  **Build.**
  - The worker asks the network first for the page itself, with no time limit, so a stalled signal leaves a white page although a full copy is stored.
  - When the network hasn't answered in 4 s and the saved page and its files are all there (B3e's rule), answer with the saved page.
  - Let the network request go on, in `event.waitUntil`; its answer goes through B3e's swap, for the next visit.
  - With no complete saved page, wait for the network as today. `/admin` is never answered from the copy by this rule.

  **Check:** in a production build after one full visit
  - [ ] with the page's own request never answered, the list's saved copy and the crisis numbers are on screen within 10 s (4 s for the page, 4 s for A4d)
  - [ ] with the page answered after 1 s, the new page is used; after 6 s, the saved one shows, and the next load has the new one
  - [ ] on a first visit nothing is answered from a copy, and B3e's checks still pass
- **B3c "Open now" filter** (`App.js:187-208,277-294`, `ResourceList.js:155-168`, `client/src/lib.js`, `client/src/lib.test.js`). As built: the rules are the new `client/src/openNow.js` (`openNowGroup`, `splitOpenNow`, `countsAt`, `withoutOpenNow`, `useOpenCounts`), not `lib.js`; every group is read through `placeStatus(resource, clock, asked)`, the badge's own call with the search around it (A7b), so a kept card never shows a closed badge. `App.js` works the split out in one `useMemo` over (switch, found rows, search, "2 more" taps) with `currentClock()` at that moment, so a tick moves no card; `useOpenCounts` follows the clock for the count (`N open now`: shown cards still reading open) and the "N more" button (hidden places that now read open, in the count's slot, `aria-label` "N more open", focus to the count after the tap). The switch is `aria-pressed` (the spec's word, not `role=switch`), first before All, 44 px with negative margins so the head is no taller (462 px at 390x664 with and without it; at 375 and 360 the first row still holds All, Food and Shelter because padding is 8 px under 391 px and the clock icon goes at 360 px). B3a's `leadFor` still judges the places before the switch, so the radius lines mean what they did; the wider-radius offer counts what the switch keeps at that radius (ZIP 66062, Shelter, Mon 20:00: "Show 13 within 25 mi", not 18); "Nothing listed as open right now." yields to B3a's lines. The map, the takeaway button and "Take these N with me" use the kept cards; the search event's `n` stays the count before the switch. A tap that turns the switch off with typed words in the box takes them out (`withoutOpenNow`); "Show N closed places" does the same and moves focus to the list. Departure: "2 more" counts only hidden places that now read open (the shown group), not ones that became call-first.

  **Build.**
  - Needs A1b–A1d: a filter built on wrong labels hides open places.
  - One chip, "Open now", first in the chip row, with `aria-pressed`. It is a switch, not a tenth category, so it looks different: a clock icon and 8 px corners, in the chips' own grey border and text color while off, filled with the accent color when on; an accent outline while off would read as already on, beside the filled All (no gap before All, which would cost a fourth row at 360 px, S15); it combines with the category, radius and search.
  - A pure function `openNowGroup(place)` in `lib.js`, which takes `placeStatus`'s result (A1h), sorts each place three ways. *Shown:* `open`, `closing`, `always`, and `hotline` (it answers now). *Shown after them* under the heading "Check first: may be open, or by appointment (N)": `unknown`, `check`, `phone`, `appointment`, `holiday` (A1g), because a hidden place reads as a closed one and we don't know that; and `closed` with `hotline: true` (A1c), because its phone answers now. *Hidden:* every other `closed`.
  - Typing it does the same as the chip. While the search text asks for what is open now (A7's `open_now`), the filter is on and the chip looks pressed. The filter is `chip || open_now(text)`, worked out each time, so deleting the words turns it off again. A tap on the chip then takes those words out of the search box and leaves the rest ("food open now" → "food").
  - While the filter hides closed places that match, the list ends with a button that says how many: "Show 84 closed places". It turns the filter off the same way. So someone who types "is hope faith open" when it's closed still gets to its card and its opening time (A1f).
  - With the chip on, the list has three blocks in this order: the *shown* places you can go to; the *shown* phone-only entries under their usual heading ("Call or text — no walk-in location (N)"); then the call-first group, which holds both kinds, places you can go to first. So every card above the call-first heading is open or answers now, and at Sun 22:00 the list starts with the 17 lines that do.
  - The count says only what we know: "38 open now", never adding the call-first ones. It counts the shown cards of both blocks whose badge reads open at that minute, on A1d's clock, not the list's frozen membership, so it never claims more than the badges do.
  - Desktop's "Take these N with me" counts every place on screen, the call-first group included, because that is what it prints (`App.js:339-340`).
  - When nothing is shown, no phone line either, but some places are call-first, the list starts with one sentence, "Nothing listed as open right now.", then that group, if any, then the button for the closed ones; B3a's empty state shows only when no place matches at all, closed or not.
  - Membership is worked out when the filter, category, radius, search or origin changes; not on a minute tick, and not when the page becomes visible again, so a card never vanishes under someone's finger or while they are on a call; its badge still flips through A1d's clock.
  - The other direction matters more, because a place that opens must not stay hidden: when the clock finds hidden places that have opened since, the count becomes a button, "2 more" (`aria-label` "2 more open"; `role=status` says it once; the longer words don't fit the row at 360 px, S13), and a tap works the list out again. It takes the count's own slot, so nothing moves until the person asks.
  - A tap on the chip records `category` with the label `open_now`; typing the words records only the search, as any search. The number sent with a search (`App.js:215`) is how many places match before this filter, so "food open now" at night isn't listed among the searches that found nothing.
  - A ticked place that the filter hides stays ticked (A2).

  **Check:**
  - [ ] `CI=true npm test` passes: `openNowGroup` for each status A1b and A1c return
  - [ ] A1g's table test now also compares each row's "Open now" and group columns
  - [ ] with a search on (A7b): "rent" at Mon 10:00 puts ids 23, 86 and 139 and "meal" at Mon 9:00 puts ids 3 and 47 outside the shown group, and "food clothes" on a 1st Saturday at 10:00 puts LifeConnection (id 131) there too
  - [ ] with the fixture at Mon 10:00 Kansas City, no card above the call-first heading has a badge starting "Closed" (Relentless Pursuit sits under it with "Closed now · Hotline 24/7"), every `unknown` and `check` record in the fixture is under the call-first heading, the phone-only cards above it all read "Open now", "Closing soon", "Open 24/7" or "Hotline 24/7", and the count equals all the cards above that heading, both blocks together
  - [ ] at Sun 03:00 the 24/7 places still show
  - [ ] with fake timers, a shown place that closes at 12:00 is still in the list at 12:01 with a closed badge while the count has dropped by one, and it is gone after the category changes
  - [ ] at Sun 22:00 Relentless Pursuit and Sheffield Place are under the call-first heading, each with a Call button
  - [ ] on a fixture of one open walk-in place, one walk-in by appointment, one 24/7 phone line and one phone line with "Call for hours", the order is open place, phone-only heading with (1), 24/7 line, call-first heading with (2), appointment place, last line, and the count reads "2 open now"
  - [ ] on the live fixture with All at Sun 22:00 the list starts with the phone-only heading and its 17 cards, the count reads "17 open now", and "Nothing listed as open right now." isn't there
  - [ ] on a small fixture of five places where only Swope opens at 08:30 (on the live data 13 places do), with the filter on at Mon 08:29 Swope is hidden, at 08:31 the count's button reads "1 more" and is named "1 more open" with every card where it was, and a tap on it shows Swope's card
  - [ ] with the filter on, a tap on the third card's Call, then the page hidden and shown again (`visibilitychange`) 10 minutes later: the same cards in the same order at the same scrollTop
  - [ ] "Clear filters" turns the chip off
  - [ ] off, the chip's computed border and text colors equal the Food chip's; on, its background equals that of the chosen category
  - [ ] at Sun 22:00 and at Mon 10:00, "food open now" and "food now" typed each show the same cards in the same order as "food" with the chip on, the chip has `aria-pressed="true"`, no card above the call-first heading has a badge starting "Closed", and the cards shown plus the number on the last button make 123; the `search` event carries 123
  - [ ] with "food open now" or "food now" typed, a tap on the chip leaves "food" in the box and all 123 places in the list, and so does the last button; with "food" typed and the chip on, typing " open now" and deleting it again leaves the chip on
  - [ ] with "is hope faith open" typed at Sun 22:00, the list reads "Nothing listed as open right now." and "Show 1 closed place", and a tap shows Hope Faith (id 20)
  - [ ] in Playwright with the page's time fixed, Food + "Open now" shows only Food cards and sends `category` with `open_now`
  - [ ] with "dentist" typed and "Open now" on, The Beehive (id 21) is hidden at Tue 13:00 and shown at Wed 13:00 (A7b)
- **B3f List order with no location** (`App.js:187-208`, `client/src/lib.js`, `client/src/lib.test.js`). As built: the rules are the new `client/src/order.js` (`orderByOpen`, `closestAreClosed`), not `lib.js`; they read each place through `placeStatus(resource, clock, asked)` and group it with B3c's `openNowGroup`, so "open" has one meaning. `App.js` splits the old one memo into `scoped` (category and radius), `ordered` (distance order with a location, `orderByOpen` without; `currentClock()` is read there and nowhere else) and `found` (the search over `ordered`); `ordered` is recomputed when the places, category, radius, search, switch, origin or a "2 more" tap changes, never on the tick, so a minute moves no card; this also puts a place that has just opened in its right place when "2 more" is tapped. Closed places sort by minutes to `nextOpening` (a same-weekday opening that is not today counts as 7 days), those with no time (by appointment, by phone, closed for the season, nights) after every one that has one; a closed place with an answering hotline is call-first, as in B3c. With a location the order is unchanged. The row is `closest-closed` in `ResourceList.js` (a 48 px flex row: the sentence, and a 44 px `list-lead-button`), shown when the first three walk-in places that have a distance all read `closed` and a later walk-in place is in the shown group, with "Open now" off, not under Shelter, no B3a line and no closest-matches search; "Show open now" is `toggleOpenNow` plus focus on the switch (`preventScroll`). The takeaway still sorts ticked places A to Z (`inOrder`). Measured with the frozen list in the app (all 56 ZIPs, All, default radius, the row showing): Tue 14:00 5, Tue 18:30 15, Sun 14:00 19; with Food 22, 25, 10. S36 counted the first three closed by the old `openStatus` and without needing an open place later (4, 15, 15 and 13, 21, 22), so the numbers differ by the status labels of A1 and by that rule; the Tue 18:30 count agrees. Row height 48 px at 390x664 and 360x640, 8 px above the first card. The check "the first card's name still ends above the nav" can't be true before B4: at 390x664 no card clears the nav today (Q0), row or not, so the browser check measures the row's own cost and B4c repeats the rest. Tests: `client/src/order.test.js`, `e2e/checks/b3.py` ("B3f ...").

  **Build.**
  - After B3c.
  - The list draws places you can go to first and phone-only entries after them (`ResourceList.js:64-65,158-165`), and the sort works inside each of the two. With "Open now" on, B3c's three blocks stand instead, and the sort works inside each of those.
  - With no origin, sort by `openNowGroup`: shown first, then call-first, then closed; inside the first two, records with confirmed details before the "Call first" ones, then by name; the closed ones go by next opening (A1f), soonest first, then confirmed, then name, so at night the closed part of the list starts with what opens first in the morning.
  - With an origin, distance order stays: that is what the question offered, each card shows its badge and hours, and "Open now" is one tap.
  - But when the first three places you can go to all read `closed`, "Open now" is off, and another place in the list is open, one row stands above the first card: "The 3 closest are closed." and a button, "Show open now". It is at most 48 px tall, like B3g's line, and the two never show together, because B3g's needs every place closed. A tap turns the switch on and moves focus to it. The row is worked out at the same moments as the order. Under Shelter it doesn't show, because B3h's row stands there.
  - The order is worked out when the list first loads and when the category, radius, search, "Open now" or origin changes; never on the minute tick, a quiet refresh or the page becoming visible, so someone coming back from a phone call finds the same card in the same place.

  **Why.** With no location the list sorts by name (`App.js:203`), so a visitor who taps "Skip" at 9 pm starts on whatever begins with A, open or not. The first card now depends on the hour: at 390×664 and 375×667 every live card's badge would still clear the nav, at 360×640 all but 6 of 267, whose long names wrap too far (S15). With a ZIP set, the three closest places within 10 miles all read closed in 4 of 56 ZIPs on a Tuesday at 14:00, 15 at 18:30 and 15 on a Sunday at 14:00 (with Food chosen 13, 21 and 22); on that Tuesday evening the first open one is typically the 18th card (S36, today's labels).

  **Check:**
  - [ ] `CI=true npm test` passes: these read the rendered list, not the sort's result: with the fixture at Mon 10:00 Kansas City, among the cards above the phone-only heading no closed one comes before an open one, confirmed come before unconfirmed inside the open and the call-first group
  - [ ] at Sun 22:00 no closed card with an opening time comes after one that opens later, or after one with none
  - [ ] with fake timers, a place closing at 12:00 keeps its position at 12:01
  - [ ] after ZIP 64127 the cards are in distance order
  - [ ] on a fixture whose three closest places are closed and whose fourth is open, the row shows after the ZIP is set; a tap sets the switch's `aria-pressed` to true, puts focus on it, removes the row and brings the open place to the top; with the second one open, with no origin, with no open place at all, and under Shelter there is no row
  - [ ] at 390×664 and 360×640 the row is at most 48 px tall and the first card's name still ends above the nav (B4c's suite run repeats this)
- **B3g The line at night** (`ResourceList.js`, `App.js`, `client/src/lib.js`). As built: the rules are the new `client/src/night.js` (`nightLine`, `nightSentence`, `whoToCall`, `useNightStale`), not `lib.js`; they read every place through `placeStatus(resource, clock, asked)` and group it with B3c's `openNowGroup`, and `App.js` works the line out in one `useMemo` at the moments the order is (never on a tick; `useNightStale` only says that a walk-in place it judged has since opened, then the button reads "Places have opened. Update the list" and a tap bumps B3c's `openAgain` and moves focus to the list). It never meets B3c's "Nothing listed as open right now." (that needs the switch on, this needs it off) or B3f's row (that needs an open place further down, this needs none), so neither gave way; B3a's lines above it and the Crisis and Shelter chips (one list, `STANDS_ASIDE` in `night.js`) keep it off (if B3h is dropped, take 'shelter' out of that list). The bed pair is the crisis record named "Hotline for the Homeless" (by name, as `crisis.js` matches, since ids change) and any phone-only shelter that reads `check` with `overnight`; "Answering now" is every other phone-only entry in the list that reads open (always, open, closing, hotline), 988 then 211 then the list's order; with no one to call (Food) it is a plain sentence, not a button. Departure: with words typed in the search there is no line, because its four sentences name the category and radius only and would say "no walk-in place" of a search for "dental". Departure: the Check "on B3c's small fixture at 08:29" can't use that fixture (its Early Door is open from 6 am), so the checks use two places that open at 8:30 and a phone line. Measured with the frozen list: 48 px at 390, 375, 360 and 320 wide, with and without a radius (the 64 px at 320 did not happen, the radius sentence fits one line); with Veterans and 25 mi the line is the one sentence, no button, 48 px; the action is 800 weight 14 px in `--accent` against 600 weight 13 px in the text colour. Where it ends relative to the nav is left to B4 and B4c: today the head puts it at 600 to 648 px at 390x664 against a nav at 603, so it starts under the nav. Tests: `client/src/night.test.js`, `e2e/checks/b3.py` ("B3g ...").

  **Build.**
  - After B3f.
  - When the resource list holds at least one walk-in place, none of them is in the shown group and "Open now" is off, with or without an origin, the list starts with one line.
  - The line names the filter, so it never claims more than was searched: "No walk-in place is listed as open now." unfiltered, "No Veterans place is listed as open now." with a category, "No walk-in place listed open within 5 mi." with a radius, and "No Veterans place listed open within 5 mi." with both (four whole sentences, as decision 18 asks; the radius ones are shorter so they stay on one line, at most 43 characters).
  - Under the Crisis chip, which has no walk-in places, and under Shelter, where B3h's row stands, it doesn't show (if the owner says no to B3h, it does show under Shelter).
  - When phone-only entries in the list can help now, the whole line is one button (48 px tall, `aria-expanded`) that adds "See who to call now (19)" and opens those cards right under it. That action is bold and in the accent colour, so a scanning eye lands on it first.
  - First a pair headed "For a bed tonight, call first": the Hotline for the Homeless (id 60, "Directs people to available shelter beds", hours "Call for availability") and any phone-only shelter A1i marks `overnight` (Project 10/20, id 234, from December 1 to March 31 only: out of season A1b reads it as closed, and the line counts 18). Then, headed "Answering now", the 17 phone or text lines, with 988 and 211 first.
  - Willa Gill Center (id 237) is a walk-in address, so it stays in its place in the list. These cards move rather than repeat: the phone-only group further down leaves them out, and its count drops to match.
  - If a place opens while the line shows, its words change in place to "Places have opened. Update the list", and a tap works the order out again.
  - The line is worked out at the same moments as B3f's order.

  **Why.** On the live data no walk-in place is open after 8 pm; what answers then is 17 phone or text lines, which would sit at the very end. The night line is 48 px tall from 360 px wide, up to 64 px at 320 with a radius, and ends above the nav at 390×664, 375×667, 360×640 and 360×560 (S16).

  **Check:**
  - [ ] (every Sunday here is 2027-01-10, in id 234's season and not a holiday) at Sun 22:00 and at Sun 03:00 the list's first element is the line with "(19)"
  - [ ] on Sun 2027-07-11 at 22:00 the line reads "(18)", and id 234 is neither in what it opens nor above any open card
  - [ ] a tap on it shows ids 60 and 234 under "For a bed tonight, call first", then 17 cards starting with 988 and 211, Hope House among them, each of the 17 reading "Open 24/7" or "Hotline 24/7", and no card appears twice
  - [ ] at Sun 22:00 under the Crisis chip and under Shelter the line isn't there
  - [ ] at Mon 10:00 with ZIP 64127 and Veterans, 5 mi shows "No Veterans place listed open within 5 mi." and widening to 10 mi removes it
  - [ ] at Sun 22:00 with Food chosen the line has no button
  - [ ] at Sun 22:00 after ZIP 64127 the line still comes first
  - [ ] at Mon 08:29 on B3c's small fixture the line shows, and at 08:31 it reads "Places have opened" with every card where it was
  - [ ] at Sun 22:00 with ZIP 64127, Veterans and 25 mi, the line is at most 50 px tall at 375×667 and 360×640 (that it ends above the nav is B4c's to prove)
  - [ ] "See who to call now" computes a heavier weight and a different colour than the sentence before it
  - [ ] at Mon 10:00 with no filter the line isn't there
- **B3h One call for a bed** (`ResourceList.js`, `App.js`). As built: the rules are the new `client/src/bed.js` (`bedLinks`), the row is `BedRow` in `ResourceList.js`, drawn by `App.js` above `ListLead` (so it is the first thing under the head, before B3a's lines and the list), shown when the category is `shelter`, at any hour, and with words typed too. The links are found among the server's crisis records by name ("Hotline for the Homeless", `isBedHotline`, now exported from `night.js`, which still stands aside under Shelter) and by the number 211, never by id; the left label is the bundled file's short name ("Homeless hotline"), the right "No answer? 24/7" says 24/7 only when the record's hours do, and both numbers are the records' own text through `telHref`. Alone, the hotline keeps "For a bed: Homeless hotline" and 211 reads "Any help · 24/7" ("No answer?" would ask about a call nobody was told to make). "For a bed: " under 360 px is moved out of sight, not out of the page, so the link's name is still the whole line. Departure: under 390 px the label is 12 px and the side padding 10, because at 13 px the two labels need 330 px and a 360 px phone has 324; the row is 44 px at 390, 375, 360 and 320 with nothing cut. Measured with the frozen list: the first card's top is 596 without the row and 646 with it at 390x664 (44 px and 4 + 2 px of margin); the row stands at 596 to 640 against a nav at 603, so before B4 it is under the nav until the list is scrolled, and then it stands clear (B4 and B4c repeat this, as for B3f and B3g). Tests: `client/src/bed.test.js`, `e2e/checks/b3.py` ("B3h ..."); no earlier check needed a new truth.

  **Build.**
  - After B3g. 13 live shelters say "Call about beds" (A1h), so someone looking for a bed faces 13 calls, when one line exists to make the first: the Hotline for the Homeless, "Directs people to available shelter beds" (id 60).
  - Under the Shelter chip, at any hour, the list starts with one row of two phone links, each two lines and 44 px tall.
  - Left and wider: "For a bed: Homeless hotline" over "(816) 474-4599".
  - Right: "No answer? 24/7" over "211".
  - The second is there because nobody has told us the hotline's hours (its record says "Call for availability", and it isn't a 24-hour line, A1h), while 211 answers at any hour (id 71, "24/7").
  - Under 360 px the left one drops "For a bed: ". Both use A3c's `telHref` and record `call` with their id (60, 71); the numbers are text, so they can be read off a library computer. It takes the night line's place there, so there are never two.
  - The row always comes first. What B3a or B3c puts at the start of a list stands right under it, so this run changes B3a's ZIP 66062 check from "the list starts with that sentence" to "the sentence comes right after the bed row".
  - If one live record is missing, the other link takes the whole row; with neither there is no row.

  **Why.** The Hotline for the Homeless is a crisis record, so the Shelter chip doesn't show it.

  **What stands at the start of the list,** top to bottom, once B3h is built (at most two of these at a time):

  | When | First | Then |
  |---|---|---|
  | Shelter chosen | B3h's bed row | the line below that fits, if any |
  | The location is outside the area | B3a's "That location is outside the Kansas City area." | phone-only entries |
  | Only phone-only entries left within the radius | B3a's "No shelter listed within 10 mi." and its wider-radius button | phone-only entries |
  | "Open now" on, nothing open, some call-first | B3c's "Nothing listed as open right now." | the call-first group |
  | "Open now" off, walk-in places in the list, none open, not Shelter or Crisis | B3g's night line | the list in B3f's order |
  | Nothing matches at all | B3a's empty state | |

  If two of the last five are true, the one higher in the table shows and the other doesn't.

  **Check:**
  - [ ] with Shelter chosen at Mon 10:00 and at Sun 22:00, the list's first element is that row, its links `tel:8164744599` and `tel:211`, and B3g's line isn't there
  - [ ] with All, Food or Crisis chosen the row isn't there
  - [ ] it is one 44 px row at 390, 375, 360 and 320 px wide (± 2 px; S22) with no text cut, and its end is above the nav at 390×664
  - [ ] a tap on each sends `call` with its own id
  - [ ] with id 60 removed from the mocked response only the 211 link shows, and with both removed there is no row
  - [ ] with ZIP 66062, Shelter and 10 miles the order is bed row, "No shelter listed within 10 mi." with its button, then the phone-only entries; with Shelter and "Open now" at Sun 2027-01-10 22:00 it is bed row, "Nothing listed as open right now.", then the call-first group
- **B3d List/Map switch on phones** (`App.js:436-479`, `App.css:1346-1485`, `MapView.js:126-162`). As built: width is read by the new `client/src/narrow.js` (`useNarrow`, `matchMedia` on the same 900 px line, read once at start so a phone never mounts the map for a moment, and read as wide where `matchMedia` is missing, as in jsdom); `App.js` draws `viewRow` (switch, `countSlot`, `takeButton`) as the head's last row on narrow screens, the list in `.phone-list` (hidden, not unmounted) and `MapView` in `.phone-map` only on the Map side, and unmounts it again on List (its pan and zoom are not kept; this keeps a slow phone from redrawing 214 pins on every filter change while it is hidden). `MapGap` is the 44 px button; with nothing to draw it stands in the middle of the map, and with nothing listed at all it reads "No places to show · See the list". `scrollTop` is saved in `showMapSide` and put back in a layout effect; Map also clears `selectedResource`, so a card opened earlier does not fly the new map somewhere and open a popup. The `list` icon is new in `icons.js`. The count reads "N places" under All ("N Food", "N places open now"). Departures: (1) with "Open now" on, the Map side draws only the places that read open (`openSplit.shown`), not the call-first ones B3c keeps for the computers' map, because its count says "open now" and the spec's own check (Sun 22:00: count 0, the 17 open phone lines "aren't on the map") needs it; the call-first places stay on the list. (2) The offline line and the other long words of the count's slot (B3b, A4d) take a row of their own under the switch and "Take list" on a phone, so the first card moves down by that slot's 28 px when they appear (B3b's phone checks now say so); "N more" is short and stays beside the switch. (3) The map's popup is a dark card in the dark theme at last (Leaflet's stylesheet, read after ours, had kept it white), its words scroll inside what the phone map has room for while its three buttons never do (`.popup-info`, `max(120px, 100vh - 360px)`), and it opens at least 256 px wide so the buttons share one row; `autoPanPaddingTopLeft` keeps it off the zoom buttons. (4) The takeaway button is 44 px tall on phones (it was 34). Measured with the frozen list, location skipped, at 390x664, 375x553 and 360x560 (all three the same, as the head's rows do not depend on the width): the head is 280 px (462 before) and the first card's top 414 under All and 464 under Shelter (596 and 646 before); the Map side's map is 424 px tall at 390x664 (179 to 603, nav at 603); the view row's bottom is the map's top within 1 px. At scrollTop 250 the view row is partly in view (the head is 280 px tall and still scrolls away with the list; B4 or B4c may keep it), so the check taps the part that is. Tests: `client/src/phoneView.test.js`, `e2e/checks/b3d.py`; changed to the new truth: `q0.py` (one card now starts above the nav: it was none), `c6.py` (the pin is tapped on the Map side), `b3.py` ("B3b" offline line and saved copy: +28 px on a phone; offline map line: on the Map side; `UNDER_HEAD` looks inside `.phone-list`).

  **Build.**
  - At ≤ 900 px, where the minimap stacks above the list (`App.css:1346-1356`), the minimap goes.
  - In its place the head's last row, "the view row", holds a two-button switch "List | Map" (44 px tall, `role="group"`, `aria-label="View"`, `aria-pressed` on each; the chosen half is a pale tint, `--card-hover`, with text-coloured words and a 3 px accent line under them, not a second filled block), the count, visible, and the takeaway button, which reads "Take list" beside a list icon (not today's printer: most phone visitors have none, and A5 offers text) ("Take 2" with two ticked; `aria-label` "Take list with me" / "Take 2 with me", so the name starts with the words on screen).
  - Phones start on List, and `MapView` isn't mounted until Map is tapped, so no tile is requested.
  - On the Map side the search, chips and location rows are hidden, the view row stays at the top, and the map fills everything from there to the bottom nav (or the screen's bottom where there is none); the count is of the places the map draws, and names the active category ("14 Food", and with B3c's chip on "12 Food open now"), so a short map isn't read as the whole city.
  - When listed places aren't on the map (53 of the 267 have no coordinates, all 22 crisis records among them), a 44 px button lies over the map's bottom edge: "22 aren't on the map · See the list". It switches to List. With nothing to draw it is the one thing on the map, so an empty map is never left unexplained.
  - A pin tap on the phone map opens Leaflet's popup, as the expanded map does today (`compact={false}`), until C4a's card replaces it. This run gives the popup the two buttons it lacks, Call (when there is a phone) and Details, beside Directions, each 44 px tall on phones (`MapView.js:126-162`). Desktop's expanded map gets them too and keeps them. The hidden list isn't scrolled.
  - The takeaway button isn't shown on the Map side, where nothing can be ticked, which leaves the longest count room at 320 px (299 px with "12 Veterans open now", S13).
  - The switch never shrinks; narrow phones save the width elsewhere: under 390 px the row's gaps go from 10 to 8 px and its buttons' side padding from 12 to 9, and under 360 px the gaps are 6 px, "Take list" drops its icon and the list side's count reads "138 open", under a chip that already says "Open now".
  - The list stays mounted and hidden; `.find-column`'s scrollTop is saved on the way out and put back on the way in, by hand.
  - A tablet rotated across 900 px goes from either side to the desktop layout and back to List.
  - Tapping Map records `tab` with the label `map_view` (`map` is already the Find tab's label, `App.js:347-350`, `BottomNav.js:13`).
  - Above 900 px nothing else changes: the minimap, "Expand map" and "Back to list" stay.

  **Why.** The view row's layout below 390 px makes the widest list row 352 px at 360 and 314 at 320 (S13). Why not keep a small minimap: it costs four tiles and 148 KB on every cold visit (S12), traps vertical swipes (§3, stage 4), and at 90 px about 28 pins overlap on it (S11).

  **Check:**
  - [ ] at 390×664, a cold load requests no `tile.openstreetmap.org` URL and has no `.leaflet-container`
  - [ ] tapping Map shows a map whose top is at the view row's bottom and whose bottom is at the bottom nav's top (± 2 px), at least 350 px tall at 390×664, and requests tiles
  - [ ] at 390×664 a tap on a single place's pin opens a popup inside the map with its name, Directions, Call and Details; Call sends `call` with its id, and Details opens that place's sheet
  - [ ] list scrolled to 250 (the view row still in view) → Map → List gives scrollTop 250 ± 5 px
  - [ ] with Food chosen, the Map side's count contains "Food", and with "Open now" on too it reads "N Food open now" in full, both switch buttons at least 60 px wide, at 360×640
  - [ ] at 390×664 with Crisis chosen, the Map side's count is "0 Crisis" and the button reads "22 aren't on the map · See the list"; a tap on it shows the 22 cards; with Shelter the two numbers add up to the list's count; with "Open now" on at Sun 22:00 the count is 0, not the list's 17
  - [ ] with a filter whose places all have coordinates, there is no such button
  - [ ] at Mon 10:00 on the list side, at 320×568 and 360×640, with "Open now" off and on and with 12 ticked: the switch, the count and the takeaway button share one row, both switch buttons are at least 60 px wide, and the page doesn't scroll sideways
  - [ ] the same at 820×1180, where the map ends at the viewport's bottom
  - [ ] resizing 820×1180 → 1180×820 shows the minimap, and back shows List
  - [ ] at 1280×800 the minimap, "Expand map" and "Back to list" work as before
  - [ ] the Map tap sends `tab` with `map_view`
- **D1a History for sheets** (`App.js`, small `useHistorySheet` hook). As built: the rules are in `client/src/historySheet.js` (`createSheetHistory`, a controller that takes `window` and a `closeLayer` callback so it can be tested alone, and the `useHistorySheet` hook that makes one for the page); `App.js` only says what closing each layer means (`detail` clears the sheet, `takeaway` the takeaway page, `map` returns `phoneView` to List) and calls `sheets.open('detail' | 'takeaway' | 'map')` and `sheets.close([...], then)`. `LAYERS` already holds `card` (rank 2) and `leaveMap` closes `['card', 'map']`, so C4a's card needs only its own `open`/`close` calls. `ResourceDetail.js` and `TakeawayView.js` were not touched: their `onClose`/`onBack` are now `closeDetail` and `sheets.close(['takeaway'])`. Choices the rules leave open: an open or close asked while one `history.back()` is in flight is ignored (a tap lost for a few milliseconds, as a double tap on Done is); a 1.5 s watchdog ends a close whose `popstate` never comes, and a layer whose `pushState` threw (or a browser with no `pushState`) closes at once with no step back; a sheet entry found on load is marked plain with `replaceState(null, '')`; tapping Map while Map is already up pushes nothing; the tab tap, the tablet turning wide and "See the list" use the same `leaveMap(then)`; with a place's details open over the map on a tablet turned wide, `closeDetail` closes `['detail', 'card', 'map']` together, and a wide screen with the map layer open and nothing over it closes it from an effect. Unlike before, going to Community from the Map side leaves the phone on List when it returns to Find (the map is closed, not hidden). Tests: `client/src/historySheet.test.js` (jsdom's own `history`, 20 tests), `phoneView.test.js` (two new, and four that now wait for the close), `e2e/checks/d1a.py` (six checks with the real Back and Forward from an `about:blank` first entry); changed to the new truth: `q0.py` ("Back from a detail" now closes the sheet and the second Back leaves), `origin.test.js` (`closeSheet` waits for the sheet to go).

  **Build.** Built right after B3d, before the rest of group D, so Back is fixed in the same release as the first screen. This run builds the hook and wires the detail sheet, the takeaway and the Map side of B3d's switch; D1c adds the pin preview card, and the rules for all four are written here once. Until D1c a pin's popup, and later C4a's card, has no entry of its own: Back closes it together with the map. Until C3 the takeaway still replaces the list, so closing it brings the list back at the top, as today.

  1. Opening detail, takeaway, the Map side of the phone's switch (B3d) or its pin preview card (C4a) pushes a state (a pin tap while the preview card is already open swaps the card's place and leaves history unchanged, so browsing pins never stacks entries);
  2. Back (and the Android back gesture) closes the top one: the preview card first, then the map, which returns to the list at its saved spot (B3d);
  3. Done, Escape and a scrim click each close it with `history.back()`, so the entry is always popped.
  4. While one `history.back()` is in flight, further close calls are ignored until `popstate` arrives, so a double tap on Done can't go back twice and leave the site.
  5. On load, if the current entry is one of our sheet entries (a reload with a sheet open), mark it as a plain entry with `history.replaceState` and open no sheet.
  6. A sheet entry's state records only which layer it is (detail, takeaway, map, card), never the place: on a shared computer, history that names a place tells the next person which service was looked up, the same reason the URL stays free of places (§3, Stage 6), and why Back after "Start over" has nothing to show the next person, so a Forward press never reopens a sheet.
  7. A `popstate`, Back or Forward, that lands on a sheet entry whose sheet isn't open (left beneath by such a reload, or ahead after a Back) opens nothing.
  8. Layers have an order (map, then card, then detail or takeaway), and any `popstate` closes every open layer above the one it lands on, a plain entry counting as below them all. So after a reload that left a stale map entry beneath, one Back closes a detail opened from the list instead of leaving it up.
  9. Opening a sheet while the current entry is a sheet entry with no sheet open replaces that entry (`replaceState`) instead of pushing above it, so after one Forward no dead entry is left under an open sheet (after two, one is: named below).
  10. Every close (Done, Escape, a scrim click, the card's close, "Show in list", List on the switch) goes back until history is consistent, with no fixed count: it notes which layers it removes and calls `history.back()`; while that close is in flight, a `popstate` that lands on a sheet entry whose layer isn't open, or on the entry of a layer this close removed, calls `history.back()` again under the same guard, and the close ends on the first entry that is plain or belongs to a layer still open.
  11. Leaving the Map side any other way runs the same close: tapping Community, or rotating a tablet past 900 px, closes the card and the map through this routine first and switches the tab or layout once it ends, so no hidden layer keeps an entry. When a tablet is turned while a place's details are open over the card, the details stay, because someone is reading them: the card and map close when the details do, in the same routine. Find then shows the list at its saved spot, and C2's ref still holds the map's view for the next tap on Map.
  12. Back does not switch tabs: tabs aren't stacked pages, and history entries only for sheets avoid a Back trap.

  **Why.** (`history.back()` on load would navigate again and can reload the page.) (Without replacing the current stale sheet entry, open → Back → Forward → open → Done would leave a dead entry, and the next Back would stay on the page.) The page's first entry is always plain (fresh, or marked plain on load), so the loop never leaves the site. The close routine covers a close from a fresh entry (one step), closing two layers at once ("Show in list" on C4a's card, or List on the switch, closes the card and the map: two steps), and a close made while Forward has left any number of stale entries above the open layer (each popped in turn), so no close leaves a dead Back press, and it needs no place in `history.state`. Trade-off, accepted: Forward after closing a sheet is a dead press, and a Back right after such a Forward only undoes it (it lands on the open layer's own entry, so nothing on screen changes); and after two Forwards, opening a sheet replaces only the top stale entry, so the one below stays and a later Back on it is dead; all three are rare on phones (an edge swipe on iOS, the menu arrow in Chrome on Android) and on desktop. Also accepted: after a reload with a sheet open, the first Back press lands on the entry beneath, which shows the same page, so it looks like a dead press; the second leaves.

  **Check:**
  - [ ] open detail, press Back → sheet closed, URL still checkpointkc.com (baseline `about:blank`, S3 §D)
  - [ ] same for takeaway (S3 §G)
  - [ ] at 390×664, Map → Back returns to the list at its saved spot with the URL unchanged, and one more Back leaves the page; Map → pin → Back does the same until D1c, which changes this step
  - [ ] at 390×664, Map → Community → one Back leaves the page; at 820×1180, Map → resize to 1180×820 → one Back leaves the page
  - [ ] open → Done → one Back leaves the page (no dead entry)
  - [ ] open detail → Back → Forward → no sheet opens, and `history.state` holds no place id or name → open a detail → Done → one Back leaves the page
  - [ ] at every step of D1a's sequences, `history.state` holds no place id or name
  - [ ] same with Escape and with a scrim click
  - [ ] a double tap on Done calls `history.back()` once and the page stays
  - [ ] reload with the sheet open → no sheet shows, and two Backs leave the page (the first is the named dead press)
- **B4 First card above the fold on phones** (`App.css:651,668,1428-1431`, `LocationBar.js`, `App.js:296-342`, `index.css:15-16`, `App.css:41`). As built: by the time B4 ran, B1b, B1f, B2, B3c and B3d had already made the levers: before this run the head was 314 px at 390x664 and the first card's name and badge already ended above the nav (448 / 484 / 526 against 603 at 390x664; 448 / 484 / 526 against 606 at 375x667; 448 / 505 / 534 against 679 at 360x740 and 579 at 360x640; the same in the question, with the ZIP form open and with "Open now" on, which add no height; 414 skipped, 464 skipped under Shelter), so S8's 654 / 758 is long gone and the table above was beaten by 6 px. What B4 changed is small: `.location-secondary` is 44 px (no button wears it today, the check puts one on the page to measure it); under 390 px the chips have 9 px side padding (ten chips stay in three rows at 390, 375 and 360 with 8 to 40 px to spare per row, four at 320); "Start over" keeps its words on phones (the 768 px rule that hid the label and squared the button is gone; 11 px side padding and a 6 px gap, 9 and 5 under 360; the header is 65 px at 390, 375, 360 and 320, the title ends at 133 and the button starts at 153 at the narrowest, 20 px clear); `height: 100vh; height: 100dvh;` on `#root` and `.App`, which CRA's minifier keeps in that order (`#root{height:100vh;height:100dvh}`, `.App{display:flex;flex-direction:column;height:100vh;height:100dvh}`); `client/public/index.html` gains a hidden "Start over" filler beside the theme one, so the static header mirrors the real one's row (65 px, the strip at the same top within 1 px at 390x664 and 320x568). Departure: the check that ten chips take three rows is held at the four sizes the spec lists; at 320x568 they take four (the first card's top 471, below the 568 px screen's nav, which is B4c's under-600-px work). B3b's phone assertion is now exact (the line's own row stands under the switch and the first card moves down by that row's height, 28 px, ±1 px, at 390x664 and 360x740; 1280 unchanged), and B3a's Enter check keeps focus and position while its fold half lives in B4's. Tests: `e2e/checks/b4.py`; `e2e/checks/b3.py` ("B3b" offline line and saved copy).

  **Build.** Target: at 390×664 on a cold load, the first card's name and open badge sit fully above the bottom nav, whose top is at y=603 (S3 §F). Today (S8): header 65 px, crisis strip 65 px (two rows), `.find-head` 514 px, first card top y=654, badge bottom y=758. This run does the cold load; B4c does the settled location row and short screens. Levers, injected together with B4c's on the live page and measured (S15, `qa/scripts/b4-labels.cjs`; the same without the question line and the names in S12), with B3c's extra chip and B3d's view row already in:
  - B1b's one-row crisis strip, with named 44 px numbers and "N more" inside it: 59 px.
  - The location question as B2's 13 px line over one row of 44 px pills ("Use my location", "Enter a ZIP", "Skip"). The line costs 18 px and shows only while the question is open.
  - Below 390 px wide, chips get 9 px side padding instead of 11, which keeps the ten chips (nine plus "Open now") in three rows at 360 and 375; with 11 px they take four.
  - The header's "Start over" shows its words on phones down to 320 px, where today it is a bare refresh icon; the header stays 65 px (49 px on B4c's short screens). It clears everything the site saved about the visitor, ticks and ZIP included (`App.js:234`: localStorage, sessionStorage, reload); the service worker's cache holds only public files.
  - Result with the question or the ZIP form open (S15), first card's top / badge's end at the latest / nav's top:

    | Screen | Question or ZIP form | Nav |
    |---|---|---|
    | 390×664 | 454 / 558 | 603 |
    | 375×667 (no browser bars) | 454 / 574 | 606 |
    | 360×640 (no browser bars) | 454 / 574 | 579 |

    So at 390×664 the badge ends 45 px above the nav while the question is open, with `.find-head` at 320 px. At 360×640 the question state has 5 px to spare. The long labels ("Use my location", "Use this ZIP") fit at every width down to 320 px, and the count stays on screen, so neither has to be shortened or hidden.

  B4 itself makes the location pills (36 px today, `App.css:651,668`), the crisis numbers and "N more" 44 px tall, and these numbers include those heights; D2b later adds the 44 px widths and re-checks. Chips keep wrapping, and the Crisis chip stays visible without scrolling. While offline, on phones, B3b's offline line takes its own row (rare; the head grows by that row), so B4 owns one edit to an earlier check: B3b's phone assertion becomes "the offline line takes its own row and the first card moves down by that row's height (± 1 px)" at 390×664 and 360×740; its 1280 px assertion stays. B4 also takes over the fold half of B3a's search-Enter check, which can't pass before B4. Also here, because it is phone layout: `height: 100vh; height: 100dvh;` on `#root` and `.App` (`index.css:15-16`, `App.css:41`).

  **Why.** Today a phone visitor sees no place at all until they scroll. `100dvh` keeps the bottom nav and C4c's bar still as the mobile toolbar hides.

  **Check:**
  - [ ] record the baseline first (S8: card top y=654, badge bottom y=758)
  - [ ] with the page's time fixed at Mon 10:00, at 390×664, 375×667, 360×740 and 360×640, in each of the question (cold), ZIP form open and "Open now" on states, the first `.resource-item`'s `h3` and `.badge-row` each end above the bottom nav's top, the location controls share one row (same top ± 1 px), the chips take three rows, the count's text is visible, and the page doesn't scroll sideways
  - [ ] `.location-primary`, `.location-secondary`, both switch buttons, the "Take list" button, each `.crisis-line` and `.crisis-more` are each ≥ 44 px tall
  - [ ] at 390×664, typing "food" in the search box and pressing Enter leaves the first card's `h3` and `.badge-row` ending above the nav's top
  - [ ] the Crisis chip's rect is inside the viewport above the bottom nav
  - [ ] the CSSOM rules for `#root` and `.App` have `style.height` `100dvh`, and the built `main.css` keeps `height:100vh` before `height:100dvh` in both rules (the fallback for browsers without `dvh`; a minifier that merged them would drop it; comparing `#root`'s height with `window.innerHeight` proves nothing, because Chromium's mobile emulation has no collapsing toolbar, S11)
  - [ ] at 390×664 and 320×568 the header's button shows the words "Start over", and the header is 65 px at 390×664 (± 1 px)
- **B4c Settled location row and short screens** (`App.css`, `LocationBar.js`, `App.js:296-342`, `client/public/index.html`). After B4. As built: the select is `.radius-select` inside `.location-bar-settled` (`LocationBar.js` takes `radius` and `onRadius` and draws it first, from `RADII`; the old `.radius-pills` block in `App.js` and its CSS are gone), named "How far to look" (the visible words are the selected option's), pill-shaped in the card colour with a gradient arrow in `--muted` so the dark theme follows; the same select stands on computers. Skipped there is no select (a radius means nothing without an origin) and the row is "No distances" and "Change"; "Roughly here" and "Change: your device gave only a rough location..." are as before. Under 360 px the pin is hidden and the words never wrap, so "Within 10 mi / Near 64127 / Change" is one row at 320; "Change" is 44 px tall beside the select and, alone, keeps its 29 px with a 44 px hit area hanging into the row's padding. The short-screen rules are the last block of `App.css` (`max-height: 599px`: header and crisis strip 2 px, view row `margin-bottom: 4px`, `.resource-item` a flex column with `.badge-row { order: -1 }`, so the badge's 10 px margin sits under it) and `index.html`'s `<style>`. Measured with the frozen list at Mon 10:00 (first card top / badge end / name's end / nav; the name's first line ends 21 px under its top): 390x664 question 448 / 526 / 484 / 603, ZIP or device 430 / 508 / 466 / 603 (device: the first card then has a two-line name, badge 534, name 487), skipped 414 / 492 / 450 / 603; 375x667 the same against 606; 360x740 and 360x640 the same with badges at 534 (question), 508 (ZIP), 500 (skipped) against 679 and 579; 375x553 question, ZIP form, ZIP and device 408 / 444 / 475 (first line 475, name ends 496 with device against nav 492), skipped 392 / 428 / 459, nav 492; 360x560 the same with nav 499; 320x568 question to device 449 / 485 / name's first line 516 against nav 507, skipped 433 / 469 / 500. The header is 49 px at 320x568 (65 at 390x664) and the crisis strip 49; B1f's first number moves 0.0 px at 375x553 and 360x560 with the script held 5 s (the stylesheet is a `<link>`, so it also holds without the inline rule: the check reads that rule out of the page). At Sun 22:00 the first card's badge ends at 560 skipped and 568 with ZIP 64127 at 390x664 (nav 603). Departures: the first card stands 2 px lower than the table's 406 and 447 (the view row's 4 px); at 320x568 the badge clears the nav but the name's first line does not, as the spec said it would not need to. Changed to the new truth: `zip.test.js`, `slow.test.js`, `loading.test.js`, `empty.test.js`, `location.test.js` ("Near ..."), `directions.test.js`, `origin.test.js`, `night.test.js`, `empty.test.js` (the select instead of the pills), `e2e/checks/a4.py`, `b2.py` (words; the row's span), `b3.py` (`set_radius`, `radius`, words), `b4.py` (header 49 px under 600 px tall). Tests: `client/src/location.test.js` ("the settled row"), `e2e/checks/b4c.py`.

  **Build.**
  - Once the location is settled, still one row: the radius pills become one native `<select>`, 44 px tall, at the row's start ("Within 1 mi" … "Within 25 mi", `App.js:23`), and the label shortens to "Near 64127", "Near you", "Roughly here" or "No distances", with "Change" after it.
  - On screens under 600 px tall, the header and the crisis strip get 2 px of vertical padding and the view row a 4 px margin: both bars go to 49 px and every target stays 44 px. There the card's badge row also sits above its name, by CSS `order` alone, so a screen reader still hears the name first (S17).
  - B1f's numbers in the page itself move with them: a small `<style>` in `index.html` carries the same under-600-px rule (inline styles can't), so the links don't jump when the app takes over.
  - Target on those short screens: the badge must fit above the nav, with at least the name's first line.
  - Result (S15; the last three rows S17), first card's top / badge's end at the latest / nav's top:

    | Screen | Question or ZIP form | Location set or skipped | Nav |
    |---|---|---|---|
    | 390×664 | B4 | 436 / 540 | 603 |
    | 375×667 (no browser bars) | B4 | 436 / 556 | 606 |
    | 360×640 (no browser bars) | B4 | 436 / 560 | 579 |
    | 375×553 (iPhone, Safari bars) | 406 / 442 | 406 / 442 | 492 |
    | 360×560 | 406 / 442 | 406 / 442 | 499 |
    | 320×568 | 447 / 483 | 447 / 483 | 507 |

    At 390×664 the badge ends 63 px above the nav once the location is settled, with `.find-head` at 302 px. On the two short screens the badge ends 50 and 57 px above the nav, and it would for every live card if that card came first. The first card's whole name ends at 469 to 490 (375×553) and 469 to 510 (360×560), so only there, with device location, does the last line of a long name pass the nav's top. At 320×568 the first card's badge clears the nav by 24 px; 22 of the 267 live cards have badges that wrap to a lower line.

  **Why.** A 375×667 iPhone in a normal Safari tab shows about 375×553 of page, because the browser's bars take the rest (*Inferred, Medium*: from Apple's bar heights, not read off a device). With the badge under the name it fell 18 to 34 px below the nav there unless a ZIP was set.

  **Check:**
  - [ ] with the page's time fixed at Mon 10:00, at 390×664, 375×667, 360×740 and 360×640, in each of the ZIP 64127 set, device location set (geolocation emulated in Kansas City) and skipped states, the first `.resource-item`'s `h3` and `.badge-row` each end above the bottom nav's top, the location controls share one row (same top ± 1 px), the chips take three rows, the count's text is visible, and the page doesn't scroll sideways
  - [ ] the radius select is ≥ 44 px tall
  - [ ] at 375×553 and 360×560 the first card's `.badge-row` and the first line of its `h3` end above the nav's top in each of those states and the question and ZIP form states, the badge row's top is above the name's while the name still comes first in the DOM, and where the whole name ends is recorded
  - [ ] the header is 49 px at 320×568 (± 1 px)
  - [ ] with the main script held back 5 s, B1f's first number moves by at most 8 px when the app takes over, at 375×553 and 360×560
  - [ ] at 320×568 at normal text size, record the first card's top and its badge's end (no target)
  - [ ] in each settled state the first card's top is no lower than in the question state (B2 recorded the heights before B4)
  - [ ] at Sun 22:00 with ZIP 64127, Veterans and 25 mi, B3g's line ends above the nav's top at 375×667 and 360×640
  - [ ] at Sun 22:00, skipped and with ZIP 64127, record where the first card's badge ends at 390×664 (A1f's longer words add a badge row on 4 of 121 closed cards, S19)
  - [ ] B4's check still passes
- **B4b Phone on its side, larger text** (`App.css`, `client/public/index.html`, after B4c). As built: the rule is the last block of `App.css` and in `index.html`'s `<style>` (grid, header and strip cells, their side padding); the opened crisis list, the nav's one-line buttons and the shorter `padding-bottom` of the list are in `App.css` only. Measured with the frozen list: row 49 px at 667x375 and 740x360 (nav 45 px, top 330 and 315, both buttons 44 px); in the question state the switch ends at 303 and the first card's top is 318, skipped 287 and 302; at 667x331 the switch ends at 303 against a nav at 286 (recorded). Departures and additions: (1) the header has 10 px on its left and a 6 px gap beside its title, because the one-row header has no room to share out and the title touched "Start over" at 0 px; the strip has 6 px and 8 px of side padding and "N more" 6 px, so the row holds down to 640 px wide (a common Android width); at 568x320 and 480x320 the four numbers wrap to a second and third line (header 99 and 149 px, nothing cut or overlapping), as the spec's 480 px floor allows; (2) the opened "N more" list is a panel (`position: absolute` from the row's foot to the nav, full width, scrolling in itself, `z-index: 1100`) instead of growing the strip's cell, which in a 49 px row would have pushed the page down 190 px; "Hide" stays in the row; (3) the static-paint check holds the stylesheet as well as the script: the first number moved 1.9 px when the app took over, and with the stylesheet held the page's own `<style>` already puts the header and strip in one row (the number stands at 329, 10 there against 307, 2 styled; a browser never paints before the stylesheet arrives, since a stylesheet in the head blocks painting, so this is the layout for a slow or failed stylesheet, not a painted state). Larger text (every font size and px line height times 1.3, fields at 20.8 px; checked in the question, ZIP form, ZIP set and skipped states) failed in three places and was mended in CSS: the settled row ("Within 10 mi / Near 64127 / Change") ran past the edge at 360 and 320 px, so the words may now take two lines and the select and "Change" never shrink; at 320 px "Start over" wrapped to two lines and touched the title, so the header may wrap its buttons onto a row of their own (header 94 px instead of 49 there, nothing changes where they fit); and the search hint was cut mid-letter, so it ends in an ellipsis. Measured larger-text first card top (question / ZIP / skipped), switch end and nav: 390x664 569 / 547 / 535, switch 558 and 524 to 536, nav 603; 360x640 613 / 591 / 579, switch 558, nav 579; 375x553 525 / 525 / 513, switch 510, nav 492; 320x568 666 / 614 / 602, switch 607, nav 507. Nothing scrolls sideways, is cut or overlaps at any of the four sizes; the crisis numbers show whole (the strip is 109 px tall at 390 and 360, 99 at 375 and 320, "N more" on its own line). At 320 px the three names stand 8 px apart at 1.3 times and read close together. Tests: `e2e/checks/b4b.py` (six checks).

  **Build.** One CSS rule, `@media (min-width: 480px) and (max-width: 768px) and (max-height: 480px) and (orientation: landscape)`, puts the header and the crisis strip side by side in one 49 px row (a two-column grid on `.App`) and each bottom-nav icon beside its word at 44 px (nav 45 px instead of 61).

  Larger text needs the crisis row free to wrap (B1b) and nothing of a fixed height around text; this run proves both and mends what fails.

  **Why.** Without a rule of its own, the view row would end at 354 against a nav at 314 (667×375) or 299 (740×360), so neither the switch nor a card shows (S18). With it the view row ends at 305 against a nav at 330 and 315, and the first card's top edge (316) is at the fold, so a card takes one short scroll. With Safari's bars (667×331) the switch itself needs that scroll (305 against 286). At 844×390 there is no bottom nav (it stops at 768 px) and the view row ends at 363, so no rule is needed. The 480 px floor is there for upright phones: when the keyboard opens, Android can shrink a 360 px wide page to about 360×320, which counts as landscape, and without the floor the one-row header would run 272 px past the screen's edge (S19). With it the page stays 360 px wide, the header and strip stay stacked, and the ZIP form sits at 187 to 231, above the nav at 259.

  **Check:**
  - [ ] on its side, at 667×375 and 740×360: the header and the crisis strip share one row, the List/Map switch ends above the nav's top, every bottom-nav button is ≥ 44 px tall, and the page doesn't scroll sideways; at 667×331 record where the switch ends (no target)
  - [ ] with the main script held back 5 s at 667×375, B1f's first number moves by at most 8 px in either direction when the app takes over: the `<style>` in `index.html` carries the landscape rule too
  - [ ] at 360×320 with a ZIP being typed: the page doesn't scroll sideways, the header and the strip are stacked, and the ZIP field ends above the nav's top
  - [ ] larger text: the type sizes are px (`App.css:290,433,454`), so a larger root font size changes nothing and proves nothing; multiply every computed font size and px line height by 1.3 instead (`qa/scripts/b4-larger-text.cjs`, S18; with B2's 16 px fields, so 20.8 px, S22). At 390×664 and 360×640 the page doesn't scroll sideways and the crisis numbers and the List/Map switch end above the nav (injected: the switch ends at 559, nav 603 and 579); at 375×553 and 320×568 the page doesn't scroll sideways and the crisis numbers show whole, while the switch needs a short scroll (506 against 492, 552 against 507: recorded, no target). Record the first card's top
- **B5 Lazy admin** (`App.js:11`, `components/AdminApp.js`). As built: `AdminLoader` in `App.js` loads `components/AdminApp.js` through `loadChunk` in a plain effect rather than `React.lazy`, so a Retry is a fresh `import()`: a plain loading line ("Loading the admin page…"), "Couldn't load the admin page." with Retry, and "This page is out of date." with Reload, in the classes that stay in `App.css`. Measured in this run with plain `npm run build` before and after: `main.js` 638,567 → 517,895 B (120,672 B smaller, so the 110,000 B once-check passes; the console is the `admin` chunk, 73,874 B, and the workbook reader its own 47,966 B chunk), `main.css` 70,959 → 54,053 B, so `adminCss` is 16,906 B (the console's own stylesheet is now 16,958 B); `e2e/run.sh local` builds with `REACT_APP_USAGE_DEV=1` and gives 517,869 B and the same CSS. The spec's "at most Q0's `mainJs` + 20 KB" does not hold: `mainJsBeforeLazy` is 638,567 B, 79,765 B over Q0's 558,802 B (59,285 B over the cap), so groups A and B added about 80 KB; the suite does not assert it and prints the figure, for the owner to decide. The lasting checks are in `e2e/checks/b5.py` and `client/src/lazyAdmin.test.js`; the import screen is reached in the stand-in with `/api/auth/me` answered by the check itself (a stand-in editor, no password, nothing written) and a workbook made in memory.

  **Build.** `React.lazy` the admin console, so the public page no longer downloads and parses it. Then write the new `main.js` size to `e2e/baseline.json` as `mainJsLazyAdmin`, beside Q0's `mainJs`, which stays, because E1 compares the finished page with it. `mainCss` is not re-recorded either, because B1–B4 have added CSS by then; instead B5 records the admin stylesheet's built share as `adminCss`: the built `main.css` size just before this change minus the size just after it.

  **Why.** The source `admin/admin.css` is 21,692 B (`AdminApp.js:12`), but `main.css` ships it minified, about 16.7–16.9 KB in the live `main.0d92f928.css` (a local build gives the same file), so subtracting the source size would leave E1 about 5 KB less room than planned.

  **Check:**
  - [ ] in B5's own run, `npm run build` main.js is at least 110,000 B smaller than a build of the commit just before it, made in the same run (as `adminCss` is measured; code added by groups A and B would blur a comparison with Q0; raw, before gzip; a scratch build measured 561,727 → 438,738 B, S14), so moving only the workbook parser out (47,922 B) doesn't pass
  - [ ] the suite keeps, for every later run, only the parts that don't depend on that size: a cold load of the public page requests no admin chunk
  - [ ] `/admin` still loads and its import screen still parses a workbook
  - [ ] `e2e/baseline.json` holds Q0's `mainJs` and `mainCss` unchanged, plus `mainJsLazyAdmin`, `adminCss` and `mainJsBeforeLazy`, the built `main.js` just before this change, which is at most Q0's `mainJs` + 20 KB, so what groups A and B add is capped too
  - [ ] the built `main.css` has no `.adm {` rule and no selector starting `.adm-` (`admin.css`'s root class and prefix), while `App.css`'s `.admin-app`, `.admin-main` and `.admin-intro` (`App.css:1711-1730`) stay, so the test must not match a bare `.adm` substring
- **B6 Lazy map** (`App.js:6,93-97,387-396`, `lib.js`, `MapView.js`, `index.js`). As built: `components/LazyMap.js` (not `React.lazy`, like B5's `AdminLoader`: a plain effect and `loadChunk`, so a Retry is a fresh `import()`; the first try is shared by every map asking at once, and an arrived map is kept so a second visit to Map draws at once) asks for `components/MapView.js` as the chunk `map`; `App.js` draws `LazyMap` where it drew `MapView` and passes `words={narrow}`. `TILES` and `tilesNeedDarkFilter` moved to `lib.js`, and `components/admin/UsageMap.js` now takes `TILES` from there and imports Leaflet's stylesheet itself (it had it through `MapView`). `index.js` held no Leaflet and is unchanged. The box is `.map-holder` (App.css): placed over the whole of its parent as the map is, and in the map's own background (the same two rules as `.leaflet-container`), so it flashes no other colour and the map landing moves nothing (the first card and the box's edges, ±1 px at 1280x800 with the file held 3 s, and on a phone's Map side). "Loading map…" is words on a phone and `visually-hidden` on a computer (the minimap is 340 px wide and the list is the page); the failure sentence, Retry, and "This page is out of date." with Reload (A4c) sit in the upper part of the box so the map's own "See the list" button, which can stand in the middle, is never covered; offline none of these show and B3b's `.map-offline` line is the one thing said (back online the sentence and Retry appear). Measured with plain `npm run build`: `main.js` 517,895 → 358,592 B (159,303 B smaller; no Leaflet code is left in it, and only the tile settings in `lib.js` name `tile.openstreetmap.org`), `main.css` 54,053 → 39,781 B. The map is three files because webpack shares Leaflet between the map and the admin page's usage map: `map.*.chunk.js` 6,575 B, the shared `842.*.chunk.js` 154,201 B, and `map.*.chunk.css` 14,959 B (Leaflet's stylesheet); a phone's cold load is 160,776 B of script lighter than a 1280x800 one. The worker needed no change: a file the page asks for through the worker is stored by its static-asset rule and kept by `swap()`'s manifest list, so two online reloads with the same build keep it and ask for nothing. Tests: `client/src/lazyMap.test.js`, `e2e/checks/b6.py`; `phoneView.test.js` and `searchPage.test.js` now wait for the map to arrive.

  **Build.**
  - `React.lazy` the map component with Leaflet and its stylesheet, after B5, so B5's admin measurement stays clean.
  - `App.js:6` also imports the constant `tilesNeedDarkFilter` from `MapView.js` and uses it at `App.js:95`; it and the tile settings it reads move to `lib.js`, because that one import keeps Leaflet in `main.js` (scratch builds: 438,738 B with it, 278,347 B without, the map in its own 156,209 B + 4,785 B files, S14).
  - A phone downloads the map only when Map is tapped (B3d); desktop asks for it as soon as the page has rendered, into a placeholder the minimap's size, so nothing moves when it lands.
  - On phones the Map side shows "Loading map…" (`role=status`) while it arrives.
  - If the download fails, an error boundary shows "The map couldn't load. The list still works." with Retry, under A4c's rule for lazy files; offline, B3b's line shows instead.
  - Find's list never waits for it.

  **Check:**
  - [ ] on a production build at 390×664, a cold load requests no map chunk, and its script bytes before gzip are at least 140 KB lower than at 1280×800
  - [ ] tapping Map requests the chunk once and shows the map, and a second visit to Map requests nothing new
  - [ ] at 1280×800, with the chunk delayed 3 s, the list shows first and the first card's top doesn't move (± 1 px) when the map lands
  - [ ] with the chunk blocked, the sentence and Retry show, the list works, and Retry after unblocking shows the map
  - [ ] B3e's worker keeps the map file: open the Map side, reload twice online with the build unchanged → the file is still in the cache, and neither reload requests the ZIP table or `asset-manifest.json`

- **C5a Windowed list** (`ResourceList.js:46-50,156-167`, `App.js:187-208`). As built: `client/src/listWindow.js` (`useListWindow`) holds the count, tied to a key made of the category, radius, search, switch and origin, so another question is drawn from 40 in the same render and an earlier one's long window is forgotten; `ResourceList.js` draws the button ("Show 40 more places", at the end "Show 14 more places") after the placed cards, and a press puts focus on the first new card. `App.js` keeps what the box holds (`typed`) apart from what the list answers (`query`, deferred). A device fix that comes after the visitor has touched the page is held as `lateFix` only while the list is on screen: the map and Community take it at once, and "Use my location" applies it too. "Show nearest first" wraps inside the count's two lines at 360 px: as one line it pushed "Take list" and the cards 44 px down, which scroll anchoring hid from the card positions, so the check also reads the list's place in the page. Measured at 4x CPU, median of 5, the commit before → this run: longest task on clearing to All 95.6 → 48.6 ms, on a ZIP 75.9 → 46.2 ms; slowest letter of "shelter" from key to paint 56 → 16 ms (16 ms is the browser's floor). The tasks are read from Chromium's own trace: the Long Tasks API leaves out tasks that only lay out and paint, and said 0 for the ZIP even before this run. The 2 ms to spare are thin because the 48 phone-only cards are still drawn whole; C5c folds them. Not done: the React `<Profiler>` reading, which was there to trace a miss.

  **Build.**
  - It keeps its name but is built here, right after B6 and before the first-screen release: until then every phone builds all 267 cards before anyone can tap, and clearing to All or entering a ZIP blocks it for 87 to 131 ms at 4x CPU (S3 §H).
  - Window the list with no library.
  - Render the first 40 cards and end the list with a real button, "Show 40 more places"; an `IntersectionObserver` presses it when it comes within 600 px of view, and without one the button still works.
  - The observer's `root` is the list's scroller: `.resource-list` in the desktop's split layout, `.find-column` in every other, desktop's opening layout included (`App.css:48-55`). It is chosen by the layout in use, not by a width, and made again when the layout changes.
  - The window resets to the first 40 whenever the category, radius, search, "Open now" or origin changes, and the list's scroller returns to its top (on phones `.find-column`, head included), so the first matches are in view instead of the old offset clamped to the new window's end (today the list scrolls only when the selected place changes, `ResourceList.js:46-50`).
  - One exception: a location from the device can take up to 8 s (`App.js:155`). When it arrives after the visitor has scrolled, tapped or typed since asking for it, the cards stay where they are, in their order, and a button "Show nearest first" stands in B3a's count slot; a tap on it sorts, resets the window and goes to the top. A ZIP and a fix that arrives before any of that apply at once, because the visitor is waiting for them.
  - B3g's night line and the cards it opens come before the placed cards and aren't windowed (19 on the live data).
  - Nor are the phone-only group (`ResourceList.js:158-167`) and B3c's call-first group: each renders whole after the placed cards, as before this run; C5c moves them.
  - Typing: `useDeferredValue` on the search query.
  - A selected place whose card isn't drawn yet (a tap on a desktop pin) first grows the window in steps of 40 up to that card, then scrolls to it as today. Without this the scroll at `ResourceList.js:48` finds no card and does nothing, for 174 of the 214 mapped places with All chosen, and desktop's minimap has no popup to fall back on (`MapView.js:210-212`). C5b replaces it with a window that starts near the card; this release goes live before that.

  This run also owns two edits to earlier checks, as B4 does. B3c's "count equals all the cards above that heading" now runs with Food chosen, because with All more than 40 places are open on a Monday at 10:00 and the count stays the number of places, not of cards drawn so far. And with no origin the list comes in B3f's order, which depends on the hour, so Swope, Veronica's Voice and the phone-only group (New Hope, Food Not Bombs, Hope House) may not be rendered after C5a and C5c, and jsdom has no `IntersectionObserver`. A1d's badge test, A3's named-card checks and, once it is built, C4a (i) each reach their card through the search box (a name search leaves 40 or fewer placed matches, so the phone-only group renders open), and these searched checks each first assert that the card is in the DOM, so A3's "no `google.com/maps` link for Hope House" can't pass because Hope House isn't rendered. C5b's far card is the exception, because a search would render it and prove nothing: its check keeps the unfiltered list and first asserts the card is not in the DOM.

  **Why.** With the default root, `rootMargin` doesn't reach inside a nested scroller, so the button would load only on arrival. No `React.memo` promise for a ZIP change: a new ZIP changes every card's distance (`App.js:173-183`), so memo would skip nothing there. Known cost: the browser's find-in-page only sees rendered cards (§7, decision 8).

  **Check:**
  - [ ] with the page's time fixed at Mon 10:00 throughout, and once more at Sun 22:00, where the night line comes first, its 19 cards open whole and no card appears twice: on a cold load, after clearing to All and after a ZIP submit, at most 40 placed `.resource-item` nodes (cards outside the phone-only and call-first groups) are in the DOM; with "Open now" on, at most 40 placed cards stand above the phone-only heading
  - [ ] scrolling the list to its end repeatedly grows the count 40 → 80 → 120 … until every match is shown and the "Show more" button is gone
  - [ ] with the button held 400 px below the scroller's visible bottom, the count grows within 500 ms without further scrolling (pre-load, not only on arrival)
  - [ ] the same at 1280×800 in the opening layout, again after "Expand map", and again after "Back to list"
  - [ ] with `window.IntersectionObserver` removed before load, pressing the button adds 40
  - [ ] after scrolling to 200 cards, choosing Food leaves at most 40, the scroller's `scrollTop` is 0 and the first Food card is in view
  - [ ] with the device's location answering after 5 s: scrolled to 600 px before it, no card moves (± 1 px) and "Show nearest first" shows, and a tap on it puts the nearest place first at `scrollTop` 0; untouched, the list is sorted at once and the button never shows
  - [ ] in Chromium at 4× CPU, the median over 5 runs of the longest task on clear-to-All and on ZIP submit is ≤ 50 ms (baseline 87–131 ms, S3 §H; pass/fail), and a React `<Profiler>` around the list in a development build, with the page's time fixed as in C2, reports the list's commit time in the same runs, so a miss can be traced to the list or the map
  - [ ] at 1280×800, with All, no search, no origin and the time fixed at Mon 10:00, a tap on the pin of a mapped place past the 40th, first asserted absent from the DOM, brings its card into view (C5b's check later adds the time limit and the 41-card limit)
  - [ ] typing "shelter" one key at a time, each key's keypress-to-paint is < 100 ms (record a baseline first: not measured in S3)
- **C5c Where the phone-only and call-first groups sit** (`ResourceList.js:156-167`, `App.js:187-208`). After C5a. As built: `ResourceList.js` draws a group as its heading over its cards, or, with more than 40 placed matches, as an `h2` holding one 48 px button (`.group-fold`, the night line's row in sentence case, with a chevron) that opens the cards in a box under it; a second press closes it, and another category, radius, search, switch or location closes it again, as it resets the window. "More places" is drawn only once there are cards under it, and only when a group stands above it. Measured at 4x CPU, median of 5, C5a → this run: longest task on clearing to All 48.6 → 25.2 ms, on a ZIP 46.2 → 30.2 ms. Tests and checks that took "above the first heading" for "a place you can go to" now use `placedCards` and `groupCards` (`client/src/testList.js`) or the same rule in the browser; `showAll` / `show_all` open the folded groups too.

  **Build.**
  - The phone-only group (`ResourceList.js:158-167`) is not windowed: when shown, it renders whole.
  - When the placed matches fit in the first window (40 or fewer), the group renders open after them, as today.
  - When more than 40 placed cards match, the group's heading stays put: "Call or text — no walk-in location (N)" renders right after the first 40 placed cards, as a button that shows the group in place, and later windows of placed cards load below it under a "More places" subheading, ahead of "Show 40 more places".
  - With "Open now" on, B3c's order stands and the same two rules hold for both groups: when 40 or fewer open places match, the phone-only lines that answer now and then the call-first group render open after them; else two buttons with their counts follow the first 40, the phone-only one first.
  - B3c's "Show N closed places" is always the last thing in the list, after both groups and after "Show 40 more places".

  **Why.** The phone-only group is 48 live records after A3 (S8), and it skips the radius filter (`App.js:194` drops only records with a distance), so a second load control inside the list would only be one more thing to miss. With few matches a fold there can hide every result: the Crisis chip matches 0 placed and 22 phone-only records and Youth 5 and 6 (S8, `qa/scripts/live-counts.py`), a search for a hotline by name matches only phone-only records, and B3a's empty state wouldn't show because the match count isn't 0. With many matches, a heading placed after the whole placed list would recede: each automatic load would insert 40 more cards ahead of it. Where it sits, it is reached after at most 40 cards however far the list loads.

  **Check:**
  - [ ] when 40 or fewer placed cards match, the phone-only group renders open and whole after them, so a narrow radius renders more than 40 cards in all, as the rule above intends: with ZIP 64127, radius 1 mi and All, every phone-only record is in the DOM (48 on the live data) and no "Show more" button is present
  - [ ] on a cold load the phone-only heading with its count follows the 40th `.resource-item`, and pressing it renders the group's cards
  - [ ] with "Open now" on at Mon 10:00 and All, the phone-only button and then the call-first button follow the 40th card, and the count is the same as before either is pressed; with Food chosen both groups that have cards render open, and the call-first heading comes after every open card
  - [ ] after two automatic loads (120 cards) it still follows the 40th card and its offset from the list's top is unchanged (± 1 px)
  - [ ] choosing Crisis renders all 22 cards and no fold button: 21 with a Call button and Safe Place (no phone) with B1g's `sms:44357` link whose text contains "SAFE" and no `.address` on that card
  - [ ] searching "Hope House" renders its card with no button press
  - [ ] C5a's check still passes

**Two small additions, once the first screen is right**

- **A5 Copy the list as text** (`TakeawayView.js:92-97`, `client/src/lib.js`, `client/src/lib.test.js`). As built: `takeawayText` has its own file, `client/src/takeawayText.js` (`lib.js` can't import `crisis.js`, which imports it), and the button, the success line and the box are `components/CopyList.js`, in the bar of both the takeaway and the long-list warning; with no places to copy there is no button. Where a place has no phone, the part of its hours or eligibility that says to call is left out ("Walk-in - call to confirm hours" reads "Walk-in"; St. Mary's gets no hours line), and its website is named. With the box, `copy` is recorded when the visitor copies from it, not when it opens. Unit checks in `client/src/copyList.test.js` and `client/src/usagePage.test.js`, browser checks in `e2e/checks/a5.py`.

  **Build.**
  - On phones the takeaway's bar gets "Copy as text" beside "Print this page": most phone visitors have no printer.
  - A pure function `takeawayText(places, crisisLines, now)` writes plain text: the title and date, then per place its name, services or category (A2), "Who it's for or what to bring: …" where A2b shows it, address, phone, "Hours: …" and, on an unconfirmed place, A2b's `confirmNote` ("Not confirmed, call before going", or "Not confirmed. We have no phone number for this place." when it has none), then the crisis lines, A2b's "Hours change. If a number is listed, call before you travel." and the printout's bus fare notice (`TRANSIT_NOTICE`, already in its footer). It leaves out the open/closed status, because text is read later and "Open now" would be wrong by then.
  - It uses `navigator.clipboard.writeText`; where that is missing or refused, it shows the text in a selected read-only box under "Press and hold to copy".
  - Success reads "Copied. Paste it into a text or a note." (`role=status`). It isn't offered on anything else, because a library's computer, tablet or touchscreen kiosk is shared and the list would stay on its clipboard for the next person.
  - "Phone" is `isPhone()`, exported from `usage.js` (by B1h) as `deviceType() === 'mobile'` (`usage.js:61-69`), not `(pointer: coarse)`, which a touchscreen kiosk also matches; when in doubt it answers no, the safe side.
  - D1b and D2 use the same test.
  - Nothing is sent anywhere; it records a kind of its own, `copy` (added to the server's list, `usageController.js:25`, and to the admin's labels as "Lists copied", `UsagePage.js:20-24`), so copies don't count as printouts.
  - The long-list warning (`TakeawayView.js:47`) stays for printing only, so the warning page offers "Copy as text" too.

  **Check:**
  - [ ] `CI=true npm test` passes: `takeawayText` for two fixture places holds both names, phones and addresses, 988, the fare notice, the eligibility text of the one that has it, and no "Open now" or "Closed"
  - [ ] in Playwright with a phone's user agent, tick 2 → takeaway → Copy puts text with both names on the clipboard and shows the success line
  - [ ] with `navigator.clipboard` removed, the box holds the same text, selected
  - [ ] Copy sends `copy` and no `print`, and `/admin/usage` shows "Lists copied"
  - [ ] at 1280×800 there is no Copy button with a desktop user agent, with or without touch (`hasTouch: true`, the kiosk case), nor with an iPad's
  - [ ] with print media emulated the button computes `display: none`
  - Note: Needs only A2 and A2b, so it doesn't wait for the map work.
  - [ ] the text for St. Mary's Food Kitchen (id 110, no phone, no website) says "Not confirmed" and "Ask library or shelter staff before you go.", and its own lines hold no "call"; id 109's names its website; id 229's says "call before going"
- **A8 "Something wrong here?"** (`components/ResourceDetail.js`, `client/src/usage.js`, `server/usageFunnel.js` (the list of kinds, moved there by C6), `server/controllers/usageController.js:57-86` and its summary, `components/admin/UsagePage.js`). As built: the row is `components/ReportRow.js`, after the footer, and the reasons are checked in `server/usageFunnel.js` (`isReport`). "Once per visit" also survives a reload while storage works; a second try just thanks. The server answers 201 only when a report row was stored: a report dropped for its reason gets 503 even when other events in its batch were kept. On localhost, where tracking is off, nothing is sent and the row says it didn't go through. The admin table counts distinct visits and shows the 100 newest.

  **Build.**
  - After A5.
  - The last line of a place's details is a quiet text button, 44 px tall: "Something wrong here?".
  - A tap opens three buttons in its place: "It was closed", "The phone number is wrong", "It moved or is gone".
  - One tap sends the usage kind `report` with the place's id as label and the reason in `ref` (`closed`, `phone`, `moved`; the server drops any other), and the row then reads "Thanks. The team will see this." with `role=status`, but only once the server has said it is stored.
  - So a report doesn't go through `track()`, which hands events to `sendBeacon` and never hears back (`usage.js:79-92,133-139`): a small `sendReport()` posts it alone with `fetch`, under the session's id, or a fresh random one kept in memory when storage is blocked.
  - For a batch that holds a `report`, the server answers 201 after the insert, and 503 when the insert fails, the limit is hit or nothing valid was sent; every other batch keeps its 204 (`usageController.js:79-107`).
  - Until the answer the row reads "Sending…"; after 8 s or any answer but 201 it reads "That didn't go through. Please try again later." with the three buttons back.
  - Nothing is typed, so nobody can leave a name or a story, and it is stored with the anonymous counts that already run.
  - The same place and reason is stored once per visit.
  - With no connection the row says "You're offline. Please try again later." and sends nothing.
  - The admin's usage page gets a table "Reported as wrong": place, reason, how many visits, last date, newest first.
  - A report never changes what visitors see: one tap isn't proof, and a closed badge set by a stranger could turn people away from an open shelter.

  **Why.** Every label in this plan is only as right as the record behind it, and the person at a locked door is the first to know. Today the site has no way to say so. No new table, page or library.

  **Check:**
  - [ ] on Swope's details, a tap on the line and then on "It was closed" sends one `report` with its id and `ref: "closed"`, shows the thanks, and a second try in the same visit sends nothing
  - [ ] the server stores the three reasons and drops a `report` with any other `ref` or with no label (`node --test`)
  - [ ] the admin table shows the place's name, the reason and the count, and no session id
  - [ ] offline it shows the offline sentence and queues nothing
  - [ ] the three buttons are 44 px tall, focus moves to the first when they open, and no list card shows the line
  - [ ] with `sessionStorage` throwing, a report is still posted and thanked; with a mocked 503, a mocked 204 and a request that never answers, the row says it didn't go through and never thanks; `node --test`: a failing insert gives 503 for a report and 204 for a `visit`

**Group C — nothing resets behind your back**
- **C1 Keep tabs mounted** (`App.js:436-496,511-515`, `EventsList.js:34-35`, `CommunityPosts.js`).

  **Build.**
  - Mount Community on its first visit, then keep both tabs mounted and hide the inactive one with a class that sets `display: none !important` (the `hidden` attribute loses to `.main-container { display: flex }`, `App.css:123-124`).
  - Inside Community, keep Events and Posts both mounted, Events with its chosen category (Posts has no chips, `CommunityPosts.js:47-70`).
  - Call `invalidateSize` when Find shows again.
  - On each Community visit, and on each switch between Events and Posts inside it, show the data already loaded at once and refetch quietly, so a change made since a list was last shown appears (today each switch remounts the list and refetches, `App.js:511-515`, `CommunityPosts.js:33-35`).
  - A refetch that fails or hangs leaves those rows on screen under A4's or A4d's line, never an older or shorter saved copy.
  - Posts also drops any post whose `expiresAt` has passed each time it is shown, as its saved-copy path already does (`CommunityPosts.js:26`), because the server drops expired posts only when asked (`communityController.js:268-272`) and the refetch can fail.
  - A cancelled event is kept and shows its "Cancelled" banner (`EventsList.js:123-127`; the API always returns cancelled events, with their status, `communityController.js:47,74-77`), so the refetch must re-render changed rows, not only add and drop them.
  - On phones this keeps no hidden map in memory: leaving the Map side unmounts `MapView`, and only its centre and zoom are kept (C2, D1c).

  **Check:**
  - [ ] (regression guard; this passes today) a cold load that stays on Find makes no request to `/community/*`
  - [ ] Find → Community → Find keeps list scrollTop within 5 px at 390×664 and 1280×800, and at 1280×800 the same map centre and zoom (the phone's map unmounts, so its view is C2's check)
  - [ ] resizing the window while on Community and then returning leaves 0 blank tiles
  - [ ] the second Community visit shows no "Loading" text and still sends one request
  - [ ] with a mocked events response, an event shown on the first visit and returned as cancelled on the second shows its "Cancelled" banner after the second visit's refetch
  - [ ] pick an Events category → Posts → Events keeps that category and shows no "Loading" text
  - [ ] with fake time and a mocked posts response, a post expiring at 12:00 shows at 11:59, and after switching to Events, setting 12:01 and returning to Posts it is gone and one new `/community/posts` request was sent
  - [ ] with that refetch failing, it is gone too
  - [ ] with an event downtown and one in Olathe shown on the first visit, leave Community, make `/api/community/events` answer 500 and come back: both events are there under "Couldn't refresh · loaded"; with the request never answering they are there after 5 s too
- **C2 Map keeps its view** (`App.js:243-259,436-479`, `MapView.js:88-94,201-210`).

  **Build.**
  - Save centre and zoom on `moveend` into a ref in App, not state, so a pan re-renders nothing outside the map (state would re-render all 224–267 cards on every pan: the same full-list re-render that cost 87–131 ms on filter and ZIP changes in S3 §H); pass the ref's value as the initial view when the map mounts, so the desktop's Mini↔split, the phone's List/Map switch and tab switches restore the view.
  - The ref also holds the origin the view was saved under (kind, latitude, longitude): when the map mounts under a different origin, the saved view is dropped and the map opens on the origin at zoom 12.
  - `RecentreOnOrigin` (`MapView.js:88-94`) and fly-to-selection skip their first run on mount.
  - On desktop the list keeps its place as well. "Expand map" and "Back to list" each build a new list with its own scroller (`App.js:436-479`), so today both send it to the top: from scrollTop 3000, the 17th card, to 0, and back to 0 again (S28). App notes the first card fully in view before the switch and, after it, scrolls that card to the top of the new scroller at once, with no animation. It goes by card, not by pixels, because cards are narrower in the split view. A list that was at its top stays at its top. Focus moves to the button that takes the pressed one's place, because the pressed one is gone.
  - Fly-to-selection also runs only when the selected place changes, not when `clusterFor` does: today a new origin or filter rebuilds `filtered`, so `clusterFor` (`MapView.js:173`) changes and `FlyToSelection` reruns (`MapView.js:121`) in the same commit as `RecentreOnOrigin`, after it (`MapView.js:185-187`), so the old selection's flight overrides the recentre: with a downtown card selected, a device fix in Olathe returns the map downtown.
  - Keep the last flown id in a ref and read `clusterFor` through a ref; when the selected place drops out of `filtered`, App clears the selection (`App.js:78`), which closes its popup and outline.
  - Reparenting one Leaflet instance is skipped: the container resizes and tiles reload either way, and it is the riskier run; revisit it with F1.

  **Why.** Without dropping a saved view when the origin changes, a phone visitor who sees downtown, goes back to List, types a ZIP and taps Map again would get downtown a second time, because B3d hides the location row on the Map side and the mount skips the recentre.

  **Check:**
  - [ ] at 390×664, Map → pan → List → Map keeps the panned centre (± 1 px), and Map → pan → List → ZIP 64127 → Map is centred within 1 km of that ZIP's centre at zoom 12
  - [ ] after the user zooms to 13 and pans, Expand → back and a tab switch both keep zoom 13 and the same centre (baseline: remount to zoom 12, S3 §E)
  - [ ] at 1280×800, list at scrollTop 3000: after "Expand map" the same card is the first one fully in view (± 8 px from the scroller's visible top, below the sticky head), and after scrolling on and "Back to list" the new one is (baseline: 0 both times, S28); `document.activeElement` is the new button; from scrollTop 0 both switches stay at 0
  - [ ] in a development build, with the page's time fixed (Playwright `page.clock.setFixedTime`, so A1d's minute tick can't flip a badge inside the window), a React `<Profiler>` around the list records 0 commits during a 2 s pan
  - [ ] with a downtown Food card selected, a device fix in Olathe (Playwright `setGeolocation` 38.8814, −94.8191, then "Use my location") leaves the map centred within 1 km of that fix 1 s later (today it returns downtown), and if the card is no longer listed no card is outlined
  - [ ] with an origin set and a selected card still listed, pan the map 200 px, then widen the radius, and separately choose All: each time the map centre stays where the pan left it (± 1 px)
  - Note: baseline: today it flies back to the card
- **C2b You are here, and a quieter map** (`MapView.js:194,201-210`, `App.js:243-259`, `App.css`). After C2.

  **Build.**
  - On every screen, desktop's maps included, a small dot marks the location the visitor gave, named "You are here" or "ZIP 64127" (a `divIcon` that takes no taps and no Tab stop); with none there is no dot, because downtown is only a starting view.
  - Because a kept view can be far from where the person stands, on phones a 44 px button, "Back to me" (or "Back to 64127"), shows at the map's top right once the dot is off screen, and a tap recentres at zoom 12; with no location there is neither dot nor button.
  - Desktop gets the dot but not the button: its map's top right holds "Expand map" (`.map-mode-toggle`), and the list beside it already says what is near.
  - `React.memo(MapView)` with stable handlers; each marker's `ref` callback and `eventHandlers` object are created once per cluster id instead of on every render (`MapView.js:205,208`).
  - Divider updates via `requestAnimationFrame` and calls `invalidateSize` (cheap insurance; no gaps were seen).

  **Check:**
  - [ ] at 390×664 with ZIP 64127, "Back to 64127" isn't there when Map opens, shows after a pan that takes the dot off screen, is at least 44 × 44 px, and a tap centres the map within 1 km of the ZIP's centre and removes it; after Skip no pan shows it
  - [ ] a desktop 200 px divider drag still leaves 0 blank tiles (baseline 0, S3 §F)
  - [ ] with ZIP 64127 the Map side holds one `.origin-dot` named "ZIP 64127", within 2 px of that ZIP's centre on the map, with device location one named "You are here", and after Skip none; a tap on a pin under the dot still selects the pin
  - [ ] C2's checks still pass
- **C3 Takeaway as overlay** (`App.js:406-420`, `TakeawayView.js`, `App.css:1622-1655`).

  **Build.**
  - The app stays mounted under the takeaway; print CSS hides everything but the takeaway.
  - While it is open, focus moves to the takeaway's heading, a keydown handler keeps Tab and Shift-Tab cycling inside the takeaway, and closing returns focus to the button that opened it.
  - Under `@media print` the takeaway is `position: static; overflow: visible; height: auto`: a fixed, scrolling overlay prints only its first page (Chromium `page.pdf()`: 1 page fixed vs 4 static for the same content, S11).
  - The app beneath also gets `inert` and `aria-hidden` as a second layer for screen readers (`aria-hidden` alone doesn't stop focus, and `inert` is ignored by browsers older than Safari 15.5 / Chrome 102 / Firefox 112 (S10), so the trap is the part that must work everywhere).

  **Why.** Today the takeaway replaces the app (`App.js:406`), so nothing else on the page can take focus; the trap keeps that true now that the app stays mounted beneath.

  **Check:**
  - [ ] open and close takeaway → list scrollTop unchanged (baseline 2000→0, S3 §G) and map unchanged
  - [ ] with the takeaway open, 30 presses of Tab and 30 of Shift-Tab never put focus outside it, also with `inert` removed from the page beneath (standing in for an old browser)
  - [ ] after close, `document.activeElement` is the takeaway button that opened it
  - [ ] with print media emulated and takeaway open, the results list, map, chips and location row all compute `display: none` and only the chosen places print
  - [ ] with 12 places ticked, `page.pdf()` contains all 12 names and has at least `estimatePages(12) − 1` pages (not cut to the first page)
  - [ ] for the 12 fixture places with the longest printed text (name, address, hours, eligibility), the PDF has no more pages than the estimate the takeaway shows, because the estimate exists to stop someone paying for more pages than it said (`TakeawayView.js:4-10`)
  - [ ] if it does, C3 changes `estimatePages` to weigh each entry by its text length until both cases pass
- **C4a Phone pin preview on the map** (`App.js:457-479`, `App.css:1346+`, `MapView.js:113-153,201-210`).

  **Build.**
  - On the Map side of B3d's switch, a pin tap shows that place's preview card in a strip at the bottom of the screen, above the bottom nav where there is one (≤ 768 px, `App.css:1359,1433`); the list isn't scrolled.
  - On phones a pin tap no longer flies to zoom 14 or opens a Leaflet popup (`MapView.js:113,117`); the card replaces both.
  - B3d's "aren't on the map" button steps aside while the card shows.
  - The map pans so the selected marker sits in the visible part of the map above the card (`panInside` with bottom padding equal to the card's height), so the card never covers it.
  - On a phone on its side (B4b's landscape rule) the map is only about 220 px tall (the nav's top, 330, minus the view row's end, about 109; *Inferred, Medium*), so there the card docks at the map's right side instead: 300 px wide, at most as tall as the map, scrolling inside, with the marker panned into the part left of it.
  - The card holds name, open status (the searched service's while a search is on, A7b), A2b's line and its "Call first" or "Not confirmed" badge, Directions (when A3 allows it), Call (when there is a phone), Details, "Show in list" and a close × (each ≥ 44 px).
  - Directions and Call record `directions` / `call` with the resource id, like the detail sheet's (`ResourceDetail.js:55,109`), so §6's M sees them.
  - The card closes on ×, on a tap on empty map, and on Escape, and the map stays.
  - Focus follows the taps, because each of these removes the control that was pressed: opening the card moves focus to its heading, so a screen reader says the place's name; × and Escape return it to the pin, or to the group marker that holds the place; "Show in list" puts it on that card's Details button.
  - "Show in list" switches to List and brings the place's card into view (C5b covers a card outside the rendered window).

  **Check:**
  - [ ] at 390×664, (a) Map, then a tap on a single place's pin shows the preview card fully visible above the bottom nav, and the selected marker's rect is inside the map and doesn't overlap the card's rect (baseline: a minimap pin tap scrolls the column 1,577 ms to scrollTop 14,182, carrying the map out of view, S3 §F)
  - [ ] (b) a second pin tap does the same for that pin
  - [ ] with "dentist" typed, at Tue 13:00, The Beehive's map card reads "Dental: opens Wed 11 am", as its list card does
  - [ ] (c) ×, a tap on empty map and Escape each close the card and leave the map showing
  - [ ] (d) the card's Directions sends `directions` with the resource id in the `/api/usage` payload
  - [ ] (e) at 820×1180 (no bottom nav) the card's bottom is inside the viewport
  - [ ] (f) with print media emulated, the card computes `display: none`
  - [ ] (g) at 360×560 the card and the selected marker are both fully visible above the bottom nav
  - [ ] (h) after a pin tap no `.leaflet-popup` is in the DOM and the zoom is unchanged
  - [ ] (i) "Show in list" for a place among the first 40 cards shows the list with its card in view above the bottom nav
  - [ ] (j) a drag on the map pans it
  - [ ] (l) at 667×375 the card and the selected marker are both fully visible above the bottom nav and don't overlap
  - [ ] (k) `document.activeElement` is the card's heading after a pin tap, the pin after ×, and the listed card's Details after "Show in list", never `body`
- **C4c Phone bottom bar** (`App.js:335-342`, `App.css:1495-1535`).

  **Build.**
  - At ≤ 900 px a bar fixed at the screen's bottom appears on the list when `.find-head` has scrolled fully out of view; where there is a bottom nav (≤ 768 px) the bar takes its place at the same height, instead of two stacked bars taking 120 px of a small screen.
  - The nav comes back when the head does, so "Search & filters" or "Map" is the one tap back to Community, and it isn't swapped out while it holds keyboard focus (on phones the head isn't sticky, `App.css:1346-1348`).
  - It holds "Search & filters", which jumps the column to the top at once and remembers where the list was: Community and back then returns to that card, as C1 promises, unless a filter, the search or the location changed, or the person scrolled the list again, since; "Map", which opens B3d's Map side and saves the list's place first, so List returns to the same card from any depth (the references float the same button over their lists: TheFork and DICE, S1 §2, §8); and, with at least one tick, "Take N" (`aria-label` "Take N with me").
  - All three fit one row: with "Take 12" they need 330 px at 360 (9 px side padding) and 292 at 320, where the bar's buttons drop their icons as the view row's does (S13).
  - A tick while the head is still in view shows no bar; the view row's button carries the count instead ("Take 2", B3d).
  - The bar never shows on the Map side. Both buttons leave with the bar, so focus moves with them: "Search & filters" focuses the search row's container, not the field, so no keyboard pops up; "Map" focuses the switch's Map button.
  - The column gets bottom padding equal to the bar's height, so the last card isn't hidden.
  - The in-flow takeaway button in the controls (`App.js:335-342`) stays, so the whole list can still be printed with nothing ticked.

  **Why.** One condition is enough: the view row with the takeaway button is the head's last row (B3d), so the button is on screen until the bar takes over. The fixed bottom bar is the cheap fix for search and chips scrolling away on phones (`App.css:1347-1348`).

  **Check:**
  - [ ] this run rewrites C1's 390×664 step, because the nav it taps is hidden that deep: scrollTop 3000 → "Search & filters" → Community → Find ends at 3000 ± 5 px with the bar showing, and the same with Food chosen before Community ends at the top; C1's 1280×800 step stays
  - [ ] at 390×664, scrolled to scrollTop 3000 with 0 ticks → the bar shows "Search & filters" and "Map" only, the bottom nav computes `display: none`, and tapping it puts `.find-head` and the bottom nav back in the viewport within 100 ms
  - [ ] tick 2 → the bar also reads "Take 2"
  - [ ] at scrollTop 0 with 0 ticks there is no bar and the in-flow button is present
  - [ ] at scrollTop 0, ticking the first card shows no bar, that card's `.badge-row` stays fully above the bottom nav, and the view row's button reads "Take 1"
  - [ ] at scrollTop 400, ticking the first visible card shows the bar with "Take 1", and that card's `.badge-row` doesn't overlap the bar
  - [ ] at scrollTop 3000, the bar's "Map" opens the Map side, where there is no bar, and List returns to scrollTop 3000 ± 5 px with the bar showing
  - [ ] at 320×568 with 12 ticked, the three buttons share one row and the page doesn't scroll sideways
  - [ ] scrolled to the end, the last card is fully above the bar
  - [ ] after "Search & filters" and after "Map", `document.activeElement` is the search row and the switch's Map button
  - [ ] every bar button is ≥ 44 px tall
  - [ ] at 360×560 scrolled to scrollTop 3000, at least 350 px of list shows (98, S17, to the nav's top at 499: 401 px) between the crisis strip's bottom and the bar's top
  - [ ] with print media emulated, the bar computes `display: none`
- **C4d Shared-address rows in the preview** (`MapView.js:201-210`, the C4a card, `App.css`).

  **Build.** When a pin stands for several services at one address (today a tap selects only the first, `MapView.js:208`), the card lists each one as a row (name + status, A7b's while a search is on), capped at 40 % of the viewport height and scrolling inside. A tap on such a pin, or on one of C4e's groups, records nothing, because no place has been chosen yet; the row tap shows that service in the card and records `pin` with its id, so §6 joins the later `detail` / `call` / `directions` to the right place.

  **Check:**
  - [ ] at 390×664, a pin for an address with three services lists three rows
  - [ ] the pin tap itself sends no `pin`, and tapping the second row shows its name and sends `pin` with its id in the `/api/usage` payload
  - [ ] with more rows than fit, the card's height is ≤ 40 % of the viewport and its list scrolls
  - [ ] C4a's checks still pass
- **C4e Group pins that would overlap** (`MapView.js:38-77,167-225`, `client/src/lib.js`, `client/src/lib.test.js`).

  **Build.**
  - A pure `groupPins(spots, project, gap = 40)` takes the spots in id order and adds each to the first group whose first pin is less than 40 px away both across and down at the current zoom (the larger of the two distances, because markers are 32 px squares: two pins 30 px apart each way are 42 px apart in a straight line and still overlap), or starts a group there.
  - Every marker sits on a real pin at least 40 px from the next across or down, so no two 32 px markers overlap, and those 91 pins become 22 markers (S13).
  - Working it out for every spot on the map takes under 0.5 ms on a Mac, even the first time (S21), so a phone many times slower still does it inside one frame. It runs when the listed places or the zoom change (`zoomend`), never on a pan.
  - A group's name is its count and what a tap does, "12 places, zoom in" (A6 names the single pins).
  - A group of one category keeps that colour; a mixed group is neutral, with its number in place of an icon.
  - A tap on a group fits its places in the clear part of the map (`fitBounds`); it selects nothing and records nothing.
  - Enter does the same as a tap, and because the group's marker is gone after the zoom, focus moves to the marker that now holds the group's first place, never to `body`.
  - When its places share one spot, or the map is at its closest zoom, it lists them as rows instead (C4d).
  - The selected place is always drawn as its own marker, so E1's larger pin and the desktop's popup have one to attach to.
  - Desktop's map and minimap group the same way; on the minimap a group tap zooms the minimap.
  - No library: `leaflet.markercluster` would be a new dependency for what about 40 lines do: one pure function, tested at every zoom, run once per zoom change, with no animation and no fanning out, the parts of a grouping library that stutter on old phones.
  - If a zoom level fails its check in a way 40 lines can't mend, the fallback is that library behind the same function: a change to `MapView.js` alone, loaded with the map. It ships before §6's after-reading, because pins nobody can hit would hold M/N down.

  **Why.** At the default zoom 12, 87 of the 91 pins in a 390×450 px view of downtown overlap another pin, and 83 have a centre within 24 px of another's (S13), so a tap often picks the wrong place. Today `buildClusters` merges only places at the same spot (`MapView.js:60-77`).

  **Check:**
  - [ ] `CI=true npm test` passes: on A1a's fixture at zooms 11 to 18, every place is in exactly one group, no two groups' anchors are less than 40 px apart both across and down (with one case at 30 px each way, which must group), and the result is the same with the places shuffled
  - [ ] at 390×664 on the Map side at zoom 12, no two `.marker-dot` rects overlap except the selected one's
  - [ ] a tap on a group of different addresses raises the zoom, shows no card and sends no `pin`
  - [ ] repeated taps on the densest group end at a single place or a list of rows within four taps
  - [ ] with a place selected from a group, its own marker shows and the group's number drops by one
  - [ ] with the keyboard at 1280×800, Enter on a focused group raises the zoom, and `document.activeElement` is then a marker that holds one of its places
  - [ ] a pan changes no marker
  - [ ] every marker has a non-empty accessible name
  - Note: Earlier pin checks (C4a, C4d, C2) tap markers that hold one address.
- **C5b Jump to a far card** (`ResourceList.js`, `App.js`, `App.css:65-68`).

  **Build.**
  - When a pin tap on desktop, or "Show in list" on any screen (C4a's card on phones), or C2's return to the same card after "Expand map" and "Back to list", targets a card outside the current window, render a 40-card window that starts 10 cards before the target, with a "Show earlier places" button at the top, instead of rendering every card from the first to the target.
  - Pressing "Show earlier places" prepends 40 and keeps what's on screen still by restoring the scroll position by hand (measure the first visible card's offset before the prepend, restore it after), because Safari added CSS scroll anchoring only in version 27 (S10), so older iPhones have none.
  - In such a window, which doesn't start at the first card, the phone-only heading (C5c) sits after the window's last card.
  - `scroll-margin-top` on `.resource-item` so a scrolled-to card clears the z-500 sticky head (`App.css:65-68`).
  - A jump to a card more than one screen away is instant; only a near card smooth-scrolls.

  **Check:**
  - [ ] on desktop, with All, no search, no origin and the page's time fixed at Mon 10:00, pick a mapped place past the 40th in B3f's order whose pin stands alone at zoom 14, and zoom the map to it
  - [ ] after first asserting its card is not in the DOM, a tap on its pin brings its card into view in < 100 ms (baseline 1,510 ms, S3 §F) with at most 41 cards in the DOM, and `document.elementFromPoint` at the card's centre returns the card, not the sticky head
  - [ ] at 390×664, "Show in list" from the preview card for a place past the 40th card (asserted absent from the DOM first) puts that card in view, above the bottom nav, with at most 41 cards in the DOM
  - [ ] pressing "Show earlier places" keeps the first visible card's top within 5 px of where it was, in Chromium and in WebKit
  - [ ] at 1280×800, with 120 cards shown and the 90th the first in view, "Expand map" and then "Back to list" each keep that card first in view, with at most 41 cards in the DOM

**Group D — Back does what people expect**
- **D1c Back on the phone's map** (`App.js`, `MapView.js`).

  **Build.** After D1a and C5b. Wire the pin card (C4a) into D1a's hook as the last layer, by the rules written there: the card closes first, then the map, and leaving the Map side by tapping Community or by rotating past 900 px closes both.

  **Check:**
  - [ ] reload with the preview card open → Back → open a place's detail from the list → Done → one Back leaves the page (the stale entry was replaced, not stacked on)
  - [ ] at 390×664, Map → pin → Details → reload → Back → open a detail from the list → one Back closes it (the entry under it is the stale map one, and no map opens) → two more leave the page
  - [ ] at 390×664, Map → pin tap → Back closes the preview card with the map still showing → Back returns to the same list spot, and the URL is still checkpointkc.com
  - [ ] Map → pin tap → "Show in list" → the list shows and one Back leaves the page
  - [ ] reload with the preview card open → no map or card opens, and Back presses change nothing on screen until the third leaves the page (the named dead presses)
  - [ ] preview card → Details → Back shows the preview card again
  - [ ] Escape with the detail sheet open over the preview card closes only the detail sheet
  - [ ] at 390×664, Map → pin → Details → Back → Forward (no detail opens) → one tap on the card's close closes the card → one Back returns to the list → one Back leaves the page, and the same with Escape in place of the close tap
  - [ ] at 390×664, Map → pin → Details → Back → Forward → "Show in list" → the list shows, and one Back leaves the page
  - [ ] at 390×664, Map → pin → a second pin → a third pin → Back closes the card with the map still showing → Back returns to the list → Back leaves the page
  - [ ] Map → pin → Details → Back → Back → Forward → Forward (no card or detail opens) → List on the switch → the list shows at the saved spot, and one Back leaves the page
  - [ ] at 390×664, Map → pin → Community → one Back leaves the page, and instead of that Back, Find shows the list at its saved spot
  - [ ] at 820×1180, Map → pin → resize to 1180×820 → one Back leaves the page
  - [ ] at every step of these sequences, `history.state` holds no place id or name
  - [ ] D1a's checks still pass
  - [ ] at 820×1180, Map → pin → Details → resize to 1180×820: the details stay open; Done closes them with the split layout showing, and one Back leaves the page
- **D1b Remember the ZIP, category and radius for the tab** (`App.js:66-69,134`, `LocationBar.js`).

  **Build.**
  - The category, radius and "Open now" go in `sessionStorage` too ("Open now" when the chip was tapped, not when it was typed; worked out again at load, with the time then); the search text doesn't (decision under §2, stage 2).
  - Keep a ZIP origin in `sessionStorage` together with its coordinates (`{kind: 'zip', zip, lat, lng}`), because `zipCentroids` is empty until resources load (`App.js:134`) and an origin without coordinates would measure from downtown (`App.js:69`).
  - Never restore a device origin: it has no stored coordinates, so a returning visitor is asked again.
  - Ticked places are kept in `sessionStorage` on phones only (`isPhone()`, the line A5 draws), because a phone often drops the tab while its owner is in the dialer or in Maps, and the list they were building would be gone.
  - Computers and tablets keep no ticks, so a reopened tab in a library never lists the last person's shelters.
  - "Start over" clears them with the rest.
  - The search and ZIP inputs get `autocomplete="off"` (neither has it today, `App.js:268-271`, `LocationBar.js:37-43`), so a shared browser is asked not to offer the last person's entries.

  **Why.** Trade-off, accepted: `sessionStorage` lasts as long as the tab, so on a shared library computer the next person in the same tab sees the last ZIP (never a device location); a ZIP is coarse, and "Change" clears it.

  **Check:**
  - [ ] both inputs have `autocomplete="off"`
  - [ ] enter ZIP 64127, note the first card's distance text, reload → the location bar shows 64127 and the same card shows the same distance
  - [ ] after "Use my location", reload → the location question shows
  - [ ] after "Change", reload → the location question shows
  - [ ] with ZIP 64127 set (the radius control shows only once there is an origin, `App.js:296-299`), choose Food, "Open now" and radius 5, type "shelter", reload → ZIP 64127, Food, "Open now" and 5 are restored and the search box is empty
  - [ ] with a phone's user agent, tick 2 places, reload → "Take 2" and both places are in the takeaway, and after "Start over" none is
  - [ ] at 1280×800 with a desktop user agent, with and without touch, tick 2, reload → nothing is ticked and `sessionStorage` holds no place id
- **D2 Dialog semantics and one main action** (`ResourceDetail.js:49-58,103-114`, `App.css:53-55,385-389`).

  **Build.**
  - `role=dialog aria-modal`, focus into the sheet and back to the button that opened it, and scroll lock on whichever element scrolls the list (`overflow: hidden` while the sheet is open): `.find-column` in the mini layout (`App.css:53-55`) and `.resource-list` in the split layout (`App.css:385-389`, S3 §F); a lock on `body` would do nothing.
  - At most one filled primary action in the detail sheet: on a phone (A5's `isPhone()`), Call when the place has a phone number, else Directions; on a computer or tablet (where a `tel:` link usually can't call), Directions when the place has a findable address (A3's rule), with the phone number as large text.
  - A place without one, such as the 988 Lifeline ("Phone only", no coordinates, S8), gets no filled action there, only its number as large text, because A3 renders no Directions for it and a `tel:` link can't call; on a phone, a place with neither a phone nor a findable address gets none either.
  - The list card keeps its three equal actions (`ResourceList.js:121-123`), because there ranking routes on every card ranked nothing.
  - The sheet gets the card's tick as a 44 px row, "Add to my list", sharing its state (`onTogglePrint`). From D3 on a tap on a card opens the sheet, so whoever decides there shouldn't have to close it and find the card again.

  **Why.** Moving focus into the sheet matters as much as locking the list's scroll: a wheel over the sheet didn't scroll the list in S3 §D, but keys such as PageDown scroll whatever holds focus, and today focus stays on the Details button behind the sheet. The choice of Call as the primary action on phones departs from S1 §6 (Directions) on purpose: people without a car usually phone first to ask about beds, hours or what to bring (*Inferred, Medium*: from the services listed, not measured; the team can confirm), and the sheet is for one place already chosen.

  **Check:**
  - [ ] Tab from inside the open sheet never reaches list controls
  - [ ] after close, `document.activeElement` is the Details button that opened it (cards are `div`s and can't take focus, S2)
  - [ ] with the sheet open, three PageDown presses and a wheel over the sheet leave `.find-column` scrollTop unchanged, and in the split layout leave `.resource-list` scrollTop unchanged (record a baseline first: the key presses should move it today)
  - [ ] exactly one filled action renders: Call at 390×664 with a phone's user agent, Directions at 1280×800 with a desktop one, with or without touch
  - [ ] "Add to my list" in the sheet ticks the card behind it and the "Take" count goes up by one; unticking does the reverse
  - [ ] for the 988 Lifeline at 1280×800 with a desktop user agent, no filled action and no Directions render, and its number shows as large text
- **D2b Tap targets** (`ResourceList.js:80-87,121-123`, `App.css:725,1422,1495-1499`).

  **Build.**
  - Primary actions reach 44 × 44 px: detail actions, the list card's three actions, and `.takeaway-button` (34 px today, `App.css:1499`).
  - The tick box is today an 18 px `<input>` with an `aria-label` (`ResourceList.js:86`) but no `<label>` element or larger hit area (`ResourceList.js:80-87`, `App.css:725`). Wrap it in a `<label>` at least 44 × 44 px that stops click propagation, so a tap on it ticks the place and doesn't open the card; negative margins keep the card's height (S15).
  - The 18 px box stays inside, with the word "Add" under it at 11 px, "Added" once ticked, because a bare box doesn't say what it is for. Its accessible name starts with the word shown ("Add Hope House to the printed list", "Added: Hope House, on the printed list").
  - Each crisis number's link `.crisis-line` (16 px tall today, S8: the highest-stakes taps in the app) and `.crisis-more` (28 px, `App.css:1422`) reach 44 px too; B4 counts both inside its measured strip.
  - Every other public target (chips, radius pills, Skip / Change) meets WCAG 2.2 AA 2.5.8: at least 24 × 24 px, or spaced so a 24 px circle centred on it overlaps no other target.

  **Why.** Growing the chips to 44 px would add a chip row on phones and undo B4.

  **Check:** a tap on a tick label ticks the place, changes "Add" to "Added" and opens no detail sheet; at 390×664, every detail action, each card action, `.takeaway-button`, each tick label, each `.crisis-line`, every link in the opened `.crisis-all` and `.crisis-more` has a bounding box ≥ 44 × 44 px, and a sweep of every other visible public button, link and input finds none under 24 × 24 px without that spacing; B1d's check on the opened crisis list and B4's check still pass.

- **D3 Card tap opens the place on phones** (`ResourceList.js:76,80-87,121-123`, `App.js:357-364`).

  **Build.**
  - At ≤ 900 px a tap on the card body opens the detail sheet, recording `open` and `detail` as select and Details do today.
  - The card's buttons and the tick label stop propagation, so they keep their own action.
  - Desktop keeps select-and-outline, because the split map shows the selection.
  - With the minimap gone (B3d), the phone's detail sheet also gets "Show on map" for a place with coordinates, so "is it near me?" doesn't need Google Maps and a new tab: it closes the sheet and opens the Map side with that place's C4a card and its marker centred at zoom 14 or closer.
  - In history the map's entry replaces the sheet's and the card's is pushed above it, so Back goes card, map, list. It doesn't show when the sheet was opened from the map's card, where the map is already underneath.

  **Why.** Today a card tap only selects the place (`ResourceList.js:76` → `App.js:357-360`): a 1 px accent border (`App.css:405-407`) and a pan of a minimap that has usually scrolled off screen, so on a phone nothing seems to happen; only "Details" opens it.

  **Check:**
  - [ ] at 390×664, card → sheet → "Show on map" shows that place's card with its marker in the clear part of the map, then Back shows the map, Back the list at its saved spot, and Back leaves the page
  - [ ] a phone-only place's sheet has no such button
  - [ ] a tap on a card's hours line (the card renders no description, `ResourceList.js:105-150`) opens the detail sheet and sends `detail` with that id
  - [ ] taps on Call, Directions and the tick label don't open it
  - [ ] at 1280×800 a card tap outlines the card and opens no sheet
  - [ ] D1a's Back check passes for a sheet opened this way

**Group E — motion, small and optional for the user**
- **E1 Motion tokens** (`App.css`, `ResourceList.js:48`, `MapView.js:49,92,105-113,182`).

  **Build.**
  - `--dur-fast 120ms`, `--dur 200ms`, one ease-out curve, on `transform` and `opacity` only: the sheet slides up and the scrim fades; chips and buttons get an `:active` press; the selected card gets an outline, and the selected pin swaps to a larger marker (a selected variant of the existing `divIcon`, `MapView.js:49`, with the selected state in its `iconCache` key, `MapView.js:41-57`: the cache shares one icon per type and count, so a class on the shared icon would enlarge every pin of that type; S1 §4), made larger by scaling the inner `.marker-dot`, never the `divIcon` element itself, which Leaflet positions with its own `transform`.
  - The crisis list's expand does **not** animate height, which would re-lay out the page every frame on old phones; it snaps open and its rows fade in.
  - Under `prefers-reduced-motion: reduce`, B1a's CSS rule already sets transition and animation durations to 0, and here every map move goes through one helper, `moveMap(map, method, ...args)` in `MapView.js`, which adds `animate: false`: `panTo`, `flyTo`, `panBy`, C4a's `panInside`, `RecentreOnOrigin`'s `setView` (`MapView.js:92`), C2b's "Back to me" and C4e's `fitBounds`. `zoomAnimation: false` alone doesn't stop those last two from sliding when the zoom stays the same (`leaflet-src.js:3307-3309`); `MapContainer` gets `zoomAnimation`, `fadeAnimation` and `markerZoomAnimation` false (`MapView.js:182`); `scrollIntoView` uses `behavior: 'auto'`.

  **Check:**
  - [ ] with reduced motion emulated and `/api/resources` delayed so skeletons show, no element has a computed transition-duration or animation-duration > 0
  - [ ] spies on the Leaflet map's `panTo`, `flyTo`, `panBy`, `panInside`, `fitBounds` and `setView` count only outermost calls (a depth counter ignores Leaflet's own nested calls: `panTo(c, {animate: false})` calls `setView(c, z, {pan: {animate: false}})` inside), and every outermost call has `animate: false`, across a desktop minimap pin tap, a phone map pin tap, a tap on a group, "Back to 64127" after a pan, and a new ZIP
  - [ ] the map's `options.zoomAnimation` is false
  - [ ] on desktop, a pin tap whose card is within one screen calls `scrollIntoView` with `behavior: 'auto'` (on phones C4a removed that scroll, and far cards already jump, C5b)
  - [ ] after a pin tap, the selected marker's icon has the `selected` class and a larger box than an unselected marker of the same type, every other marker of that type keeps its size, and its centre stays within 2 px of `map.latLngToContainerPoint` for its place
  - [ ] with reduced motion off, the sheet open completes ≤ 250 ms
  - [ ] the CSS a cold public page loads (every stylesheet response, summed before gzip) is at most Q0's `main.css` − `adminCss` (the built admin share B5 measured) + 7 KB, so CSS added by every item from A to E counts against the same 7 KB (§4)
  - [ ] the JS a cold public page loads (at 1280×800, so B6's map chunk counts; every script the page itself asks for, summed before gzip; the page doesn't ask for the ZIP table, the service worker does, see the next line) is at most `mainJsLazyAdmin` + 10 KB and below Q0's `mainJs`, so JS added by C to E counts too, and the page ends lighter than today
  - [ ] the whole first visit at 390×664 on a production build with a fresh profile, page and service worker together (until the worker is active and the network is quiet), transfers less than the live site did for Q0, which records the same sum as `firstVisitBytes`; the worker's part, with the 2.3 KB ZIP table (B3e), is written down on its own


**Group F — the bottom sheet (paused until the §6 test says yes)**, four runs, one check each (new `BottomSheet.js`, `App.js`, `App.css`):
- **F1a Sheet shell + snap heights** (static peek / half / full).

  **Check:** at 390×844, each snap state puts the sheet top at its set height ± 2 px and the map controls stay above the sheet edge.
- **F1b Pointer drag** with CSS snap.

  **Check:** a pointer drag from peek to full leaves the sheet top at F1a's full height ± 2 px, and the drag back leaves it at peek ± 2 px; neither drag has a long task > 50 ms in Chromium at 4× CPU.
- **F1c Pin raises the sheet**.

  **Check:** a pin tap at peek raises the sheet to half with that card fully visible.
- **F1d Keyboard handle + reduced motion**.

  **Check:** the handle is focusable, arrow keys change the snap state, and under reduced motion the snap has transition-duration 0.
- **F2** folded into C4a and C4d (pin preview card).

---

## 6. What we can't copy cheaply, and the test that decides the bottom sheet

**Not copyable in a web app at reasonable cost.** Native-feel momentum and rubber-banding on a draggable sheet, haptics on snap, and native map gestures (Apple/Google Maps' vector maps). Our map is made of ready-drawn picture tiles, one set per whole zoom level; between two levels Leaflet can only scale the pictures it has (S20), where those maps redraw the streets. *Inferred, Medium.*

**The open bet is F1 (the bottom sheet), ≈ 4 runs.** Groups A–E fix things every visitor hits; F1 only pays off if phone users actually use the map. Today's log accepts 14 kinds per session id (`usageController.js:23-26`): `visit`, `tab`, `category`, `search`, `open`, `detail`, `call`, `directions`, `website`, `crisis`, `event_call`, `event_directions`, `print`, `location`, with `device` on the session's `visit` row only. None of them tells a pin open from a list open; C6 adds `pin` and A5 adds `copy`.

**Test (free).** One definition, used everywhere:
- **N** = phone sessions (`device = 'mobile'`, C6) that opened a place by any route: an `open`, a `detail` (list "Details" records only this, `ResourceList.js:147` → `App.js:362-364`) or a `pin`.
- **M** = those of the N in which one resource id has a `pin` and at least one `detail`, `call` or `directions`, in any order (all four carry the id as their label: `App.js:363`, `ResourceDetail.js:55,109`, `MapView.js:153`, and C4a's card). Order isn't used because the log can't give it reliably (C6). A pin tap with nothing else on that place counts in N but not in M, so accidental pin taps lower the share instead of raising it.
- **The gate:** M/N, read over 4 weeks.

**Before and after.** C6 is released on its own first, so `/admin/usage` has a reading of today's layout. That reading ends when the release after A8 changes the phone layout; two weeks of it are enough, and if the building goes faster than that, the release doesn't wait: a shorter reading is only weaker context. On phones today the minimap sits above the list, so the pin share partly reflects layout, and B3d and C4a change that layout. The before-reading is there to show how much the layout change alone moves the share; the gate is judged on the after-reading only, taken 4 weeks after A–E ship. B3d puts the map one tap away, which likely lowers the pin share, and C4a makes a pin tap more useful, which likely raises it (*Inferred, Low*); that's why the before-reading is context, not a baseline to beat.
- Context, not a gate: the share of phone sessions that reach `call` or `directions`, before vs after A–E.
- Also context: the share of phone sessions that tap Map at all (`tab` with `map_view`, B3d). The bar is harder to reach with the map behind a tap, and that is accepted: a sheet over the map helps only people who open the map.
- **Minimum sample:** N ≥ 100. At 25 %, the 95 % margin is 1.96 × √(0.25 × 0.75 / 100) ≈ ±8.5 points, so a reading of 25 % can't be confused with the 10 % floor below (25 − 8.5 = 16.5 > 10). The rule accepts the other side of that margin: a reading of exactly 25 % may come from a true share near 16.5 %, and F1 would still be built. Phone volume per 4 weeks is unknown; below N = 100, keep reading in 4-week steps.
- **Decision rule** (*Implication, Low*: thresholds are my choice): build F1 only if **M/N ≥ 25 %**. If it is built, the sheet replaces the Map side of the switch; List stays the first screen. Below 10 %, drop F1 for good and keep the switch. In between, keep C4a's pin preview and re-read in 4 weeks.

---

## 7. Decisions (accepted 2026-12-11)

1. **Phone "Expand map": replaced on 2026-12-12** by the List/Map switch (B3d, decision 19). Desktop keeps it.
2. **Back closes sheets, and on phones the map (D1a) and its pin preview (D1c).** It adds history entries without changing the URL; today Back takes people out of the app (S3 §D, §G).
3. **Hours labels change (A1b, A1c).** A drop-in center whose 24/7 item is only its hotline shows "Closed" outside drop-in hours, with "Hotline: 24/7" as its own line in the detail sheet. Places whose only hours are a 24/7 hotline (four confidential DV shelters and The LIGHT House, S8) read "Hotline 24/7" instead of "Open 24/7"; hours marked "by phone only" or "by appointment" read "By phone" or "By appointment", never "Open now".
4. **`client/src/App.test.js` is replaced** with a render smoke test in A1a, so each later item has a working `npm test`.
5. **How much of the public `main.js` is admin?** About 123 KB before gzip (of 561,727 B, S8; 174,243 B transferred, S3), measured in a scratch build (S14); B5's check measures it.
6. **Bottom sheet (F1)** waits for the §6 rule (M/N ≥ 25 % with N ≥ 100), which needs C6 shipped first.
7. **Events:** zero events are scheduled through 2027-01-01 (S6). Today/Tomorrow headers already exist (`EventsList.js:16-17`); the loading skeleton rides in B1a and the error state in A4.
8. **List windowing vs find-in-page (C5a): accept it.** With the list windowed, the browser's Ctrl-F can't find a place that isn't rendered yet. The search box filters all 267 places and is the way people look for a name. The alternative, rendering all 267 with `content-visibility: auto`, keeps find-in-page but doesn't cut the cost that hurts: React still creates and diffs all 267 cards on each filter change, and `content-visibility` only lets the browser skip layout and paint for cards off screen (*Inferred, Medium*: not measured here); Safari added it only in version 18 (S10), so older iPhones get no benefit at all.
9. **The advisor's DESIGN.md entry stays**, updated so a card tap opens the place on phones (D3), Back also closes the phone's map, tap targets are 44 px for primary actions and 24 px for the rest, C2 keeps the map view in a ref, C5b's far-card window starts near the card, the phone's map sits behind the List/Map switch (B3d), and lazy admin and lazy map are B5 and B6.
10. **A pin tap on the phone's map shows the preview card under it (C4a)**, and the list keeps its place. (Until 2026-12-12 this said a minimap pin opens the expanded map; phones no longer have a minimap.)
11. **A card tap opens the place on phones (D3).** The reference apps open a place on a row tap (S1 stages 3 and 5), and today a phone tap shows only a 1 px border. Desktop keeps select-and-outline, because the split map shows it.
12. **Tap targets: 44 px for primary actions, WCAG 2.2 AA's 24 px for the rest (D2b).** 44 px chips would wrap into another row on phones and undo B4. The crisis numbers count as primary, in the opened list too (B1d).
13. **C4a's preview card carries more than S1's "name + one primary action" (S1 §4, Trip.com).** On a phone the card is the only step between a pin and the place, and the people this serves often phone first (D2), so Call and Directions are one tap each; Details, "Show in list" and × complete it. At 360×560 its controls take two 44 px rows, and C4a's check (g) proves the selected marker stays visible above it.
14. **On phones the radius pills become one native select once a location is set, and its label shortens ("Near 64127") (B4c).** With the minimap gone, the count stays visible, the takeaway button keeps a word ("Take list"), and the location labels stay long: measured, the first card's badge ends 45 px above the nav at 390×664 while the question is open and 63 px once it is settled (S15). On a screen under 600 px tall, such as an iPhone 8 in Safari, the badge sits above the card's name, so it still fits (S17). Desktop is unchanged.
15. **The ZIP form's label shortens to a visible "ZIP" (B2)** rather than being visually hidden: the form keeps its only visible label and still fits one row (S8).
16. **"Open now" filter: yes (B3c)**, accepted 2026-12-12. It hides only places we know are closed. Worth knowing: the hours of 127 of the 267 live records can't be read as open or closed today (S22; 52 say only "Call for hours"); A1j makes 24 of them readable, which leaves 103, so the call-first group is often longer than the open one. Better hours from the team help more here than any code.
17. **"Copy as text" on the takeaway: yes, on phones (A5)**, accepted 2026-12-12. Not on computers, tablets or kiosks: a shared device's clipboard would keep the list.
18. **Spanish: a separate project**, accepted 2026-12-12. The live records' hours, services and descriptions are free text in English, and wrong hours or crisis wording does harm, so it needs human translation and someone to keep it current, not only translated buttons. New strings from this plan stay short and whole (no sentences glued from pieces), so they can be translated later.
19. **Phones open on the list, with the map behind a List/Map switch (B3d)**, accepted 2026-12-12, in place of a 90 px minimap. It frees 52 px, drops 148 KB of tiles from the first visit and removes the swipe trap; the cost is one tap for people who want the map.
20. **Overlapping pins share one numbered marker (C4e)**, 2026-12-12, in our own code rather than a library. Both outside reviewers asked for it, and the overlap was measured (S13). The cost is one more tap to reach a place in a crowded area.

**Added after outside review on 2026-12-12; accepted by the product owner the same day:**

21. **Crisis numbers show a short name on phones (B1b)**, 13 px. This reverses a deliberate choice in today's code (`CrisisStrip.js:57-58`), made to save height; under the number, the name costs none (S15).
22. **With no location, open places come first (B3f)** instead of A to Z; at night (B3g), when no walk-in place is open, one line says so and opens who to call now: first those that can find a bed tonight (two from December to March, one otherwise), then the 17 phone lines that answer. With a location the order stays by distance, and when the three closest are closed a row says so and offers "Show open now". The cost: the list starts differently at different hours.
23. **The phone's bottom bar replaces the bottom nav while the head is scrolled away (C4c)** rather than stacking on it. The cost: Community is two taps away from deep in the list instead of one; coming back still lands on the same card.
24. **Cards show who a place serves or what to bring (A2b)**, one clamped line, only where the record says something other than "everyone".
25. **"Copy as text" comes right after the first screen (A5)**, before the map work: it needs only the takeaway fixes.
26. **No fix for a wrong device clock.** This is a judgement: we don't know how many visitors' devices have a wrong clock, and a check against the server's time would add a state to every badge.
27. **Directions ask Google Maps for the bus route first (A3), or the walk when the visitor shared their location and the place is within a mile (A3b).** The cost: a driver taps once more.
28. **Ticked places survive a dropped tab on phones, never on a computer or tablet (D1b).** The cost: someone handed a phone with the same tab open sees the ticks until "Start over".
29. **Shelters that say to call read "Call about beds" (A1h)** instead of "Check hours", on 16 records. It never says a bed is free.
30. **Search matches every word on its own, with a short list of same-meaning words (A7), a searched service shows its own hours (A7b), typing "open now" works like the chip (A7, B3c), and a closed place says when it opens next (A1f).** The cost: a search can show more places than before ("food" 107 → 123, S25).
31. **On six holidays, places with weekday hours read "Holiday: call first" (A1g)**, never "Open now" or "Closed". The cost: a place that does open that day looks less sure than it is.
32. **Under Shelter, the list starts with the number that finds beds, and 211 beside it for when nobody answers (B3h), and the opened crisis list has headings (B1e).** The cost: the first shelter card sits one row lower, and the crisis list is seven short headings longer. For the team to ask: (816) 474-4599 is also the number on both City Union Mission shelters (ids 43, 44), so who answers it at night, and do they know of beds elsewhere?
33. **Visitors can say a listing is wrong (A8)**, with three fixed reasons and no typing. The cost: someone on the team has to look at the table, and some reports will be mistaken; that is why a report never changes a label by itself.
34. **Four crisis lines show how to text or chat (B1h)**: 988, The Trevor Project, the National Human Trafficking Hotline and the National Runaway Safeline, with the details from their own pages. The cost: someone has to re-read those four pages now and then, because our daily check can't see a change there.

**Follow-up after the 68 runs, accepted 2026-12-12:** a QR code on the desktop print list, so someone at a library computer can carry the list on their own phone without printing. The code holds a link with the ticked places' ids after a `#`, which is never sent to our server; the phone opens the site on that list. Email was looked at and left out: it needs a mail server, costs money and collects addresses, and a library computer has no mail app set up. It would be the first new dependency in the browser, loaded only when the button is tapped (A4c's rule), and about one run. Two things to settle first: the link names places in the phone's own history, and the library computer must not keep it.

**For the team, outside this plan:** who re-confirms hours, and how often (the labels can only be as right as the records); who owns the Spanish version, and by when; whether the records can say which places have wheelchair access (none does today, S20); who sets holiday hours, if the team wants more than "call first"; and the date someone last confirmed each place. A visitor would trust "Confirmed Nov 2026" more than a yes or no, but no record holds it: `updated_at` has two dates for all 267 (110 on 2026-07-24, 157 on 2026-10-14), so it marks imports, and showing it as a check would be untrue. It takes one new date field that the team fills in after each call.

---

## Sources
- **S1** `MOBBIN-REFS.md` (this folder), Mobbin searches on 2026-12-11; each reference carries its `mobbin.com/screens/…` URL. Hero images in `refs/`.
- **S2** `CODE-MAP.md` (this folder), code at commit `435a12c`.
- **S3** `qa/QA-REPORT.md` (this folder), Playwright on https://checkpointkc.com, 2026-12-11; scripts copied to `qa/scripts/`.
- **S4** Codex (GPT Sol) read-only review, `~/.claude/reports/codex/20261211-095847-review.md`, 2026-12-11.
- **S5** Hand re-check of S4 #1, #2, #4, #6 against `lib.js:208-230`, `App.js:406-410`, `ResourceDetail.js` (grep: no `website`), 2026-12-11.
- **S6** `GET https://checkpointkc.com/api/community/events?to=2027-01-01` → `{"count":0,"events":[]}`, 2026-12-11.
- **S7** Playwright Chromium on https://checkpointkc.com at 390×664 and 360×560, cold load with `/api/usage` aborted, 2026-12-11 (council review re-measure): header 65 px, crisis strip 65 px in two rows, `.find-head` 514 px, first card at y=654, bottom nav at y=603.
- **S8** My live re-measure, 2026-12-11. `GET /api/resources`: 267 records; 53 without coordinates, 4 of them with a street address (ids 223, 203, 196, 157); 48 without coordinates, street number or intersection; 22 `type: crisis` records, 1,709 B as compact JSON of name, phone and hours, all 22 without coordinates (Crisis: 0 placed, 22 phone-only; Youth 5 and 6) (`qa/scripts/live-counts.py`); 56 ZIPs with a derived centre against the 275 in `kcZips.json`, 219 without, 64102 among them (`qa/scripts/zip-coverage.py`). Live `static/js/main.3d8f7a3d.js`: 561,727 B before gzip. Hours strings for ids 76, 84, 220, 265, 266. B4's levers injected as CSS at 390×664 and 360×560 on a cold load with `/api/usage` aborted (`qa/scripts/b4-levers.cjs`, `qa/scripts/b4-pill-row.cjs`): first card's badge row ends 104 px into the card; one-row strip with 44 px targets 59 px; all four levers → card top y=488, badge bottom y=592. S3 recorded the phone head as 505 px; S7 and S8 measured 514 px later the same day; B4's numbers and checks use S8. Added the same day: the settled states with the same levers (`qa/scripts/b4-settled-before.cjs`: card top / badge bottom 575 / 658 with ZIP 64127, 532 / 636 skipped) and with B4c's settled row (`qa/scripts/b4-settled.cjs`: question, ZIP form with the short label, ZIP set, device set and skipped all 488, badges 592 or 571; long label 540 / 644; rejected ZIP (99999) 528 / 632; at 360×560 the settled states also give card top 488). At 360 px wide the asking states wrap the row with the long labels (card top 542, badge bottom 662, at 360×740 and 360×640) and fit one row with "My location" and "Use ZIP" (488 / 608), `qa/scripts/b4-360.cjs`. The "skipped" step of `b4-settled-before.cjs` now goes Change → Back → Skip and asserts "No distances"; it gives the same 532 / 636.
- **S9** National Safe Place, https://www.nationalsafeplace.org/txt-4-help, read 2026-12-11: "Text SAFE and your location (city, state, or ZIP) to 4HELP (44357)."
- **S10** caniuse, read 2026-12-11: https://caniuse.com/css-content-visibility (Safari and iOS Safari 18.0) and https://caniuse.com/mdn-html_global_attributes_inert (Chrome 102, Safari 15.5, Firefox 112); https://caniuse.com/css-overflow-anchor (Chrome 56, Firefox 66, Safari and iOS Safari 27; no Safari through 26.x).
- **S11** Council reviews by Opus, 2026-12-11 (round 10, `opus-r10.md`: `s11-intl.cjs`, `s11-flush.cjs`, copied to `qa/scripts/` and re-run: 5.58 vs 0.23 ms; print saw "Open now" without `flushSync`, "Closed (as of printing)" with it), in `~/.claude/reports/council/20261211-smoothness/`: round 6 (`opus-r6.md:27`), a Chromium `page.pdf()` probe in which a fixed, scrolling overlay of 12 × 300 px items printed 1 page and the same page with `position: static; overflow: visible` printed 4; round 8 (`opus-r8.md`, probes `mini.cjs` and `vh.cjs`), at 390×664 with B4's levers, the minimap's overlays (zoom control 34 × 64, "Expand map" 131 × 44, attribution 237 × 17, about 37 % of 362 × 90) and about 28 overlapping pins, and on the live site today `#root` 664 px = `innerHeight` 664; round 9 (`opus-r9.md`, probe `empty.cjs`): on the 90 px minimap with B4's levers, the best point for C4b's tap-away is 61–69 px from every marker centre (390×664 cold and with ZIP 64127, 360×740 cold), and React commits a store update made inside a click handler only after the handler returns (read from React's scheduling, not measured). The probes are copied to `qa/scripts/` (`s11-print-pages.cjs`, rewritten from the round-6 description; `s11-minimap.cjs`, `s11-vh.cjs`, `s11-minimap-empty.cjs`) and re-run on 2026-12-11 with the same results: 1 page vs 4, 28 pins and the same overlay boxes, 664 = 664, best point 61 px.
- **S12** List/Map switch layout, the "Open now" chip and the phone's first-visit transfer, measured on the live page 2026-12-12 at 390×664, 375×667, 360×740, 360×640, 360×560 and 320×568 (`qa/scripts/b4-switch.cjs`); tile and total bytes from CDP `Network.loadingFinished` on a cold 390×664 load at 2× pixel density (`qa/scripts/first-visit-bytes.cjs`; a re-run gave 369,752 B and the same 147,881 B of tiles); the probe's button text was declared wrongly, so browsers used a smaller font; fixed and re-run in round 24, every figure cited here unchanged; Leaflet's size from `client/node_modules/leaflet/dist/leaflet.js`.
- **S13** Pin overlap and grouping at each zoom, computed from the live `GET /api/resources` on 2026-12-12 with Leaflet's projection, spots taken in id order as C4e does (`qa/scripts/pin-groups.py`: 214 places on the map at 195 spots), and the widths of C4c's bar and B3d's view row injected on the live page (`qa/scripts/c4c-bar.cjs`). Button text was declared wrongly in the probe (browsers ignored it and used a smaller font); fixed and re-run in round 24, which made the bar 20 px wider than first written, so narrow phones got the rules in B3d and C4c.
- **S14** Scratch production builds by Opus, outside the repo, 2026-12-12 (round 19, `opus-r19.md`): `main.js` with admin lazy, and with the map lazy with and without the `tilesNeedDarkFilter` import. To repeat it: copy the repo to a scratch folder, `npm ci` in `client/`, put `React.lazy(() => import(…))` with a `Suspense` around `AdminApp` (`App.js:11`) and then `MapView` (`App.js:6`), move `tilesNeedDarkFilter` and the tile settings it reads to `lib.js`, run `npm run build` after each step and read the sizes in `build/static/js/`. The current live size is S8's.
- **S15** Phone layout with named crisis numbers, the question line, the "Open now" switch, "Add" under the tick box and "Start over" in words, injected together on the live page 2026-12-12 at 390×664, 375×667, 360×640, 360×560 and 320×568 (`qa/scripts/b4-labels.cjs`); how far below each live card's top its badge row ends at 390, 375 and 360 px wide (`qa/scripts/card-badge-depth.cjs`: 83–140 px, 83–140 px, 83–156 px). The button text was declared wrongly, so browsers used a smaller font; fixed and re-run in round 24: widths moved by 6 to 7 px, no height or card position changed. Eligibility counts are from the live `GET /api/resources` the same day.
- **S16** Night line above the first card, injected with S15's layout on the live page with the time fixed at Sun 22:00 Kansas City, 2026-12-12 (`qa/scripts/night-line.cjs`): 48 px tall at 390, 375, 360 and 320 px wide, and with "No Veterans place listed open within 25 mi." 48 px from 360 px wide and 64 px at 320; it ends at 502 (nav 603), 502 (606), 502 (579) and 484 (499) in the question state at 390×664, 375×667, 360×640 and 360×560, and at 525 against a nav at 507 at 320×568. Below it, at 390×664, the first card's badge ends at 614 while the location question is open and at 575 to 596 once it is settled. Re-run in round 24 with the button text declared properly; only the 64 changed. The line opens 19 cards: the 17 that answer at that hour, the Hotline for the Homeless (id 60) and Project 10/20 (id 234). Which live records are open at which hour, and the 224 Tab presses and 178 unnamed pins at 1280×800: Opus, round 20, 2026-12-12 (`qa/scripts/tab-count.cjs`); the hours were re-checked against `GET /api/resources` (no range ends after 8 pm; 12 phone-only records read "24/7" and 5 "24/7 hotline").
- **S17** Short screens and the opened crisis list, injected on the live page 2026-12-12: `qa/scripts/b4-short.cjs` (S15's layout with 13 px crisis names and the tighter head under 600 px tall; 390×664, 375×667 and 360×640 match S15's rows; 375×553, 360×560 and 320×568 have the same card tops as B4c's table), `qa/scripts/b4-short-badge.cjs` (round 24: the same with the badge above the name under 600 px tall, the short rows of B4c's table, and how deep the badge and the name of every live card go) and `qa/scripts/crisis-open.cjs` (B1d's opened list at 44 px rows: it ends at 1278, 1290, 1314 and 1374 at 390×664, 375×553, 360×640 and 320×568 against a nav at 603, 492, 579 and 507; with the 50dvh cap at 468, 413, 456 and 420, last row reachable, document height equal to the screen). All three re-run in round 24 with the button text declared properly: no height changed.
- **S18** Phone on its side and larger text, injected on the live page 2026-12-12: `qa/scripts/b4-landscape.cjs` (B4b's landscape rule at 667×375, 740×360 and 667×331) and `qa/scripts/b4-larger-text.cjs` (every computed font size and px line height × 1.3, the crisis row free to wrap, at 390×664, 375×553, 360×640 and 320×568). The figures without the landscape rule, the 29 px overflow of the one-row strip at 390 and the quieter head's 320 px come from variants of the same scripts run the same day. The larger-text script stopped scaling line heights after its first state; fixed and re-run in round 23 at all four sizes, with every figure cited here unchanged. Both were re-run in round 24 with the button text declared properly: widths moved by a few px, no height cited here changed.
- **S19** Round 23 probes, 2026-12-12, on the live page and the live `GET /api/resources` (267 records): `qa/scripts/search-words.py` (hits per query, today's rule against A7's), `qa/scripts/card-opens-badge.cjs` (A1f's longest words on all 121 closed cards at Sun 22:00, at 390×664, 375×667, 360×640 and 320×568) and `qa/scripts/b4-landscape.cjs` with the 480 px floor (667×375 and 740×360 unchanged; 360×320 as in B4b).
- **S20** Round 24 checks, 2026-12-12: today's `openStatus` (`lib.js:208-236`) run over the live `GET /api/resources` with the clock at Fri 2026-12-25 10:30 (57 open, 6 closing soon); the same records searched for "holiday", "Christmas", "Thanksgiving", "wheelchair" and "accessible" (none) and for phone numbers with an extension or a note (ids 169, 178, 202); "clothes" and "lawyer" added to `qa/scripts/search-words.py`; Leaflet's own guide to zoom levels, https://leafletjs.com/examples/zoom-levels/ ("Leaflet will only load the tiles for zoom levels 0 or 1, and will scale them as needed").
- **S21** Round 25 checks, 2026-12-12: field sizes against page zoom, on a local test page with the site's viewport tag in Safari on an iPhone 18 Pro simulator (iOS 27.2), read from `visualViewport` after a tap (14 px 1.142, 15 px 1.067, 16 px 1.000; a test page, not the live site); the phone layout with 16 px fields at 390×664, 375×667, 360×640 and 320×568 (`qa/scripts/b4-16px.cjs`, same arguments as `b4-switch.cjs`); start times with no end and places within a radius, read from the live `GET /api/resources` (council review `opus-r25.md`); the time `groupPins`' rule takes over the live coordinates at zooms 10, 12, 14 and 18 (`qa/scripts/pin-groups-cost.cjs <saved copy of /api/resources>`, Node on a Mac).
- **S22** Round 26 checks, 2026-12-12: `qa/scripts/b4-larger-text.cjs` re-run with the search, ZIP and radius fields at 16 px before the × 1.3 (each computes 20.8 px after it) at 390×664, 360×640, 375×553 and 320×568; `qa/scripts/bed-row.cjs` (B3h's two links on the live page at 390, 375, 360 and 320 px: one 44 px row, nothing cut); `qa/scripts/search-words.py` with the phrases and the words from "hungry" on; today's `openStatus` over the live `GET /api/resources` (127 of 267 `check`; 52 say exactly "Call for hours").
- **S23** Round 27 checks, 2026-12-12: `qa/scripts/search-words.py` with the new fillers and "bathroom" → shower (no live record holds "bathroom", "restroom" or "toilet" as a word; 11 hold "toiletries"); `qa/scripts/first-paint.cjs` on the live site at iPhone 13 size, 4× CPU, 150 ms, 1.6 Mbps, and 400 ms, 400 kbps (first found by Opus, `opus-r27.md`, then re-run: first card 3,149, 2,597 and 2,624 ms today, 2,039, 1,989 and 2,018 ms with the preload); how far the 214 mapped places lie from the mean point of their ZIP (median 0.4, 95 % within 2.1, 99 % within 3.3, longest 4.2 miles) and the 14 appointment-only hours, both read from `qa/fixtures/resources-2026-12-12.json`.
- **S24** Round 28 checks, 2026-12-12: `qa/scripts/month-weeks.mjs` (the 25 records that name a week of the month, through today's `openStatus`); `qa/scripts/hang.cjs` (a second visit on the live site, 243 places saved, `/api/resources` never answered: 0 cards, 0 crisis links and "No resources match" at 5, 30 and 60 s; both first found by Opus, `opus-r28.md`, then re-run); `qa/scripts/search-words.py` with the price rule; `qa/scripts/first-paint.cjs` with a second address (a local copy of the live page plus the preload: medians of five, 2,620 and 2,050 ms).
- **S25** Round 29 checks, 2026-12-12: `qa/scripts/one-request.cjs` (argument: the playwright module path, and for B1f a preview url; the live site replayed from this machine: list requests per cold load, 5 loads each, in Chromium 1 today, 1 with a preload, 1 with the head script; in WebKit 1, 2 and 1; first card in Chromium at 4× CPU, 150 ms, 1.6 Mbps, medians 2,601, 2,002 and 2,002 ms; the double request first found by Opus, `opus-r29.md`; not tried on a physical iPhone); `qa/scripts/search-words.py` with the pet, women, plural and everyday-phrase rules on the frozen list; every `open` case in A1b, A1i, A1j and A1c compared by hand with the record's closing time and the 60-minute rule at `lib.js:196,229` (eight said `open` where the rule gives `closing`; the first found by Sol, `sol-r29.md`); counts on the frozen list: 17 unconfirmed places without a phone, ten of them with hours that say to call or book; phone-only entries by type after A3 (crisis 22, support 7, shelter 7, youth 6, health 5, food 1); 99 unconfirmed places with a time range, 13 of them naming appointments or calling; places kept by the 15-mile copy for ZIP 66062 (15 of 33 within 10 miles; Opus's count).
- **S26** Round 30 checks, 2026-12-12: `qa/scripts/search-words.py` with the -ies/-y, clothes and two-Kansas-Cities rules on the frozen list (every earlier number unchanged); `qa/scripts/first-paint.cjs` now compares two builds given by url (run on local copies of the live page without and with B1f's head script: 2,624 and 2,030 ms, exit 0; with the same build twice it exits 1 or 2); a throwaway parser written from A1b to A1j's Build text, run over one week in 15-minute steps on all 267 records with the old and the new day rule (only ids 11 and 47 change) and used to list the places whose every range is by appointment or phone (ten) and the places without a phone that have hours on one of the six holidays (twelve); the live site with the device position in Topeka and in St. Joseph shows 0 mapped places and 53 phone-only ones at 10 and at 25 miles (the parser and the last two counts first made by Opus, `opus-r30.md`).
- **S27** Round 31 checks, 2026-12-12: `qa/scripts/search-words.py` with the abuse, drug, tooth and feed words and the closest-match rule on the frozen list (every earlier count unchanged; with a health word typed, "Ask what it costs" now covers places of any category; `scoped` lists the hours segments a searched service picks; "domestic abuse" found nothing on the live site, first found by Opus, `opus-r31.md`); the hidden dependencies of the pending decisions, read item by item in §5; the one hours text on the frozen list that names a second address (id 192), The Beehive's Tuesday and the price gaps found by Sol, `sol-r31.md`.
- **S28** Round 32 checks, 2026-12-12: `qa/scripts/search-words.py` with plurals, more fillers, half-typed words, "clinic" as "medical", names in the hours, and "free" read per service, on the frozen list ("free clinic" 19 → 26, "urgent care" 20 → 27, "grocery" 11 → 12, "doctor" 62 → 61; every other count unchanged; it also prints the plural and sentence pairs, and types every same-meaning key letter by letter: none is ever empty); `scoped` now reads each typed word on its own; `qa/scripts/service-badge.cjs` (argument: the playwright module path), the service's name in the badge on the live page; `qa/scripts/desktop-list-place.cjs` (same argument), the list's place across "Expand map" and "Back to list" on the live page (3000 → 0 → 0). Found by Opus, `opus-r32.md` (plurals, food pantry badge, map counts), and Sol, `sol-r32.md` (two services, clinics, free dental, desktop list).
- **S29** Round 33 checks, 2026-12-12: `qa/scripts/search-words.py` on the frozen list, with papers left out of eligibility ("id" 21 → 3), "primary care" as a clinic ("clinic" and "urgent care" 27 → 33, "free clinic" 26 → 32), "doctor" without bare "health" (61 → 33), distress words, "section 8", typed phone numbers, and `scoped` leaving out the segments that name another service; every other count in A7's table is unchanged and no same-meaning key typed letter by letter is ever empty. The script's one phrase swap now serves matching, prices and hours, and it prints that eleven pairs of words that mean the same read the same hours. Found by Opus, `opus-r33.md`, and Sol, `sol-r33.md` (same hours for "urgent care", plural price words, A1g's check).
- **S30** Round 34 checks, 2026-12-12: `qa/scripts/search-words.py` on the frozen list, with brackets that name a service (only id 14 has them), prices weighed per service, meal words reading breakfast, lunch and dinner hours ("soup kitchen" and "meal" would have read `check` at the places that list only "Lunch" or "Dinner"), and "groceries" as "pantry" (12 → 94, "food bank" 93 → 94); every other count in A7's table is unchanged. Then every service of every record was typed in the record's own words, which showed four more: "food pantry" and "HIV testing" read as two services, "medical" missing "Clinic" hours, and "lunches" and "toiletries" missing the hours that name them. All four are fixed in the script, and eighteen pairs of words that mean the same read the same hours. The script also prints Trinity UMC's hours per typed word and two made-up records with a free service beside a paid one. Brackets and prices found by Sol, `sol-r34.md`; the rest while applying them.
- **S31** Round 35 checks, 2026-12-12: `qa/scripts/search-words.py` on the frozen list. A half-typed last word now counts as each whole word it can become, for finding, prices and hours alike (before, "denti" found The Beehive without its dental hours, and "clini" found 21 places where "clinic" finds 33). Every half-typed word of three letters or more was read against every place: two different readings come up once ("pan" and "pant", id 119). Half-typed phrases and fillers, which emptied the list at "social sec", "kill mys", "clinic nea" and "food tonig", no longer do. "Free" must be said of every service typed, and the price line shows only with "free" typed. Every count in A7's table is unchanged. Hours, combined prices and the contradicting check found by Sol, `sol-r35.md`; phrases and fillers while applying them.
- **S32** Round 36 checks, 2026-12-12: new `qa/scripts/notes-outside-hours.py` on the frozen list. It prints every sentence outside the hours that mentions an appointment, a booking or a call before going (20 sentences in 18 records) and what the rule makes of it: three places with times in their hours read differently (ids 18, 123 and 179; id 123 only in its closed badge), and a searched service is by appointment at three more (ids 100, 139 and 187). No half-typed word mixes an appointment with another reading. `search-words.py` now asks of every typed service, health or not, that it is said to be free ("free clinic housing"); every other line it prints is unchanged. Id 179, the free rule and the order of the groups found by Sol, `sol-r36.md`; ids 18, 100, 123, 139 and 187 while applying them.
- **S33** Round 37 checks, 2026-12-12: `qa/scripts/search-words.py` on the frozen list, with time words left out of the matching and two new functions, `open_now` and `other_time`. Before, "food sunday" found 2 places, "food saturday" 3 and "food open right now" 1, the ones whose text happens to hold the word; now each finds the 123 of "food". Its last three lines print 25 time queries with what each function says, the half-typed ones that find nothing (none), and the records whose own name would set either off (none; "The Open Table", id 140, and "Morning Star", id 134, don't). Every other line it prints is unchanged. The ignored "open now", the failed refresh and the popup found by Sol, `sol-r37.md`; the other time words, the closed places' button, the two general "call" lines and the hanging refresh while applying them. Neon's round 37 review (`neon-r37.md`, 7.5) moved C5a and C5c into the first-screen release and added the neutral switch, the fare line in the sheet, the tick there, and the 89 names that begin with their organization (counted on the frozen list).
- **S34** Round 38 checks, 2026-12-12, on the frozen list. `qa/scripts/search-words.py`: one rule for every way of saying when. Before, "food now" found 123 places without turning on the filter or the line, and "food on sunday" found 15, the ones whose text holds "on". Its last lines put 113 ways of saying when behind six searches: no count differs from the search without them and none is left unread. They also print the records, services, addresses and cities that lose a word (none) and the one set of hours with a service's own time in a bracket (id 3); of its older output only the two lines that quote those hours changed. `qa/scripts/notes-outside-hours.py`: every mention of signing up, registering, ordering or applying and whether it asks for it before a visit (ids 103, 116 and 216, and id 20 for its mail), and every sentence outside the hours with a clock time (a service the hours don't name at ids 20, 47 and 86). `qa/scripts/month-weeks.mjs` now prints the planned statuses, `closing` and `appointment` included. The meal at id 3, the sign-up at id 216 and the two time queries found by Sol, `sol-r38.md`; ids 20, 47, 86, 103 and 116 and the other ways of saying when while applying them.
- **S35** Round 39 checks, 2026-12-12, on the frozen list. `qa/scripts/search-words.py`: "open" alone and bare dates are read as time; "toothache", "electricity", household bills, "winter coat", "nowhere to go", "emergency room" and the overdose words find places; a service's own time in a bracket can be searched, so "lunch" now finds id 3; no pattern uses lookbehind. Of its older output only the two "lunch" lines (id 3 joins) and the line for "open" alone changed. `qa/scripts/notes-outside-hours.py`: an appointment note hides another service's only when it names no service; its output is unchanged. The note, the "lunch" and the time queries found by Sol, `sol-r39.md`; the desktop pins under C5a, lookbehind, the missing words, the two A7b checks that needed B3c, the two table rows and the misplaced check by Opus, `opus-r39.md`; "project 10/20" while applying them.
- **S36** Round 40 checks, 2026-12-12, after a review pasted by the product owner (7.5). New `qa/scripts/closed-first.mjs` on the frozen list: with each of the 56 ZIPs as the origin, how often the first and the first three places within 10 miles read closed, by today's rule, at five times. Text and chat read on the providers' own pages: https://988lifeline.org/get-help/ (its chat address redirects to `chat.988lifeline.org`, which refuses scripts, so the chat page itself wasn't opened), https://www.thetrevorproject.org/get-help/, https://humantraffickinghotline.org/en/contact and https://www.1800runaway.org/youth-teens/get-help. The live `GET /api/resources`: two `updated_at` dates, and "text" in the 988 and Safe Place records only.
