# Smoothness code map (public app, 2026-12-11)

Paths relative to client/src. "Y/N" columns: Anim = CSS transition/animation; Load = loading/skeleton; Focus = focus management; Shift = layout-shift risk; RM = prefers-reduced-motion; Hist = history/back integration.
Global facts: the app has ONE CSS transition (App.css:398) and zero @keyframes, zero prefers-reduced-motion queries, zero history/popstate use in the public app (popstate/pushState exist only in AdminApp.js:61-68). No router (App.js:25).

## 1 Setting location
| What it does today | Anim | Load | Focus | Shift | RM | Hist |
|---|---|---|---|---|---|---|
| origin state starts `unknown` (App.js:73); LocationBar renders 3 variants by state, swapped instantly (LocationBar.js:18, 30, 59) | N | text only: button reads "Locating…" (LocationBar.js:63), disabled while busy | Y only for ZIP input: `autoFocus` (LocationBar.js:46); nothing after device fix, Skip, or Change (focus lost when the clicked button unmounts) | HIGH: ask-row (4 controls + error) collapses to a short label on answer (LocationBar.js:19-27), shifting radius row, count, and the sticky head | N | N |
| Geolocation: getCurrentPosition, 8 s timeout, no maximumAge/enableHighAccuracy (App.js:143-156); success sets userLocation+origin together, error text via setLocationError (App.js:153) | N | `locating` flag only (App.js:141) | N | Y: radius pills appear only when showDistance (App.js:299) | N | N |
| ZIP: lookup in zipCentroids built from resources (App.js:134,159-169); unknown ZIP -> error string, no focus return | N | N | N | Y: error span appended inline (LocationBar.js:54) | N | N |
| Origin change recomputes withDistance for every resource (App.js:173-183), re-filters/sorts (187-208); map recentres with animated setView (MapView.js:92) | map pan only (Leaflet) | N | N | list reorders in place, no keys animation | N | N |

## 2 Category filter
| What | Anim | Load | Focus | Shift | RM | Hist |
|---|---|---|---|---|---|---|
| Chips in `.chip-row` (App.js:277-294); pickCategory sets state (App.js:352); click on active chip resets to all (App.js:289). Active chip colour is inline style (App.js:288) | N (no transition on .chip) | N | N (button keeps focus, fine) | HIGH: list length changes, found-count text changes (App.js:329), minimap re-pins; sticky head height can change if chips rewrap | N | N (filter not in URL) |
| Filtering is synchronous useMemo on every keystroke of search too (App.js:187-208); no useDeferredValue/debounce | N | N | N | N | N | N |

## 3 Results list (ResourceList.js)
| What | Anim | Load | Focus | Shift | RM | Hist |
|---|---|---|---|---|---|---|
| Plain map over `filtered`, no virtualization, no windowing (ResourceList.js:156-167); all cards rendered (116 resources total in data) | N | N: resources start `[]` (App.js:65) so first paint is the empty state "No resources match" (ResourceList.js:52-58) until axios returns (App.js:107-124) | N | HIGH: empty->populated flash on load; phone-only group appears below (160-166) | N | N |
| Cards are `div` with onClick (ResourceList.js:72-76), not focusable; actions inside are real links/buttons | only hover bg/border (App.css:398, 401) | N | N: card itself has no tabindex/role | N | N | N |
| Card is a new inline closure per render, ref callback re-created each render (ResourceList.js:67-74) | N | N | N | N | N | N |

## 4 Map + list together
| What | Anim | Load | Focus | Shift | RM | Hist |
|---|---|---|---|---|---|---|
| mapMode 'mini' (default) vs 'split' (App.js:62, 436, 457). Switching unmounts one branch and mounts the other, so MapContainer is destroyed and rebuilt (renderMap called in different tree positions, App.js:447, 473) and resets zoom 12/center | N | tile load only; bg colour shows through (App.css:~162 comment) | N: toggle button loses focus when it unmounts (App.js:448, 474) | HIGH: whole layout swaps | N | N |
| Mini: `.find-head` sticky top, z-index 500, flex row, minimap 340x? fixed (App.css:63-95); <=900px becomes static block, minimap 200px (App.css:1346-1356), <=768 170px (1399) | N | N | N | Y: sticky head eats viewport; stacks at 900 | N | N |
| sidebarWidth divider: state updated on every mousemove/touchmove (App.js:243-259); width applied inline (App.js:459) so every pixel re-renders PublicApp, the full list and MapView; no rAF throttle; touch listeners not `passive:false`, no pointer capture; Leaflet is never told (no invalidateSize anywhere in src) | N | N | N: divider has role=separator but no tabindex/keyboard resize (App.js:464-471) | HIGH: map-container flex:1 changes width but Leaflet container size cache is stale until a resize/event | N | N |
| invalidateSize: NOT called anywhere (grep). Map relies on remount on mode switch and window resize events | - | - | - | tile gaps risk after divider drag | - | - |
| Pin -> card: marker click handler -> onResourceSelect(lead) (MapView.js:208); list effect calls scrollIntoView({behavior:'smooth', block:'nearest'}) (ResourceList.js:46-50). Scrolls the nearest scrollable ancestor, and the sticky head (z 500) can overlap the card with `nearest` | smooth scroll (JS) | N | N | N | N: smooth scroll ignores reduced motion | N |
| Card -> pin: FlyToSelection effect (MapView.js:100-123): compact -> panTo 0.6 s (110); split -> flyTo zoom>=14, 0.6 s, popup opened by 650 ms setTimeout (113-117) | Leaflet animations | N | N | N | N (Leaflet has own prefers-reduced? not set; no `animate:false`) | N |
| Cluster selection: clicking a cluster selects only `lead` (MapView.js:208) | N | N | N | N | N | N |

## 5 Opening detail (ResourceDetail.js)
| What | Anim | Load | Focus | Shift | RM | Hist |
|---|---|---|---|---|---|---|
| Container: centered modal `.sheet-overlay` fixed inset 0, z 2000 (App.css:1164-1173) + `.sheet` max-w 480, max-h 85vh, own scroll (1175-1186). Rendered as last child of `.App` (App.js:528-530), conditional mount, no portal | N: appears instantly, no scrim fade, no slide | N | N: no focus move into sheet, no trap, no return to trigger, no role=dialog/aria-modal (ResourceDetail.js:22-24) | LOW (fixed), but body behind still scrolls (no scroll lock) | N | N |
| Close: Done button (26), scrim click (23), Escape via window keydown (16-20, effect depends on onClose, which is a new fn each App render (App.js:529), so listener re-added each render) | N | N | N | N | N | N: back button leaves the site/tab history, does NOT close the sheet |
| Scroll restoration on return: list lives in `.find-column` (overflow-y auto, App.css:52-55) which stays mounted under the overlay, so its scrollTop is preserved naturally; the sheet's own scroll resets on each open (new mount) | - | - | - | - | - | - |

## 6 Detail actions
| What | Anim | Load | Focus | Shift | RM | Hist |
|---|---|---|---|---|---|---|
| Call: `tel:` link, track('call') (ResourceDetail.js:109; card: ResourceList.js:126-129; crisis: CrisisStrip.js:49-55) | N | N | N | N | N | N |
| Directions: googleMapsUrl, target=_blank rel=noopener (ResourceDetail.js:49-58; card 135-143; popup MapView.js:147-157). Sheet label says "Google Maps" | N | N | N | N | N | N (new tab) |
| Website: no website link exists in ResourceDetail or card (not rendered) | - | - | - | - | - | - |
| Active/pressed states: none (no :active rules found); only :hover (App.css:258,401,587,752,779,1511) | N | N | N | N | N | N |

## 7 Tab switching (Header.js, BottomNav.js, App.js:347-350)
| What | Anim | Load | Focus | Shift | RM | Hist |
|---|---|---|---|---|---|---|
| changeTab -> setActiveTab only (App.js:347-350). Branches are conditional (`activeTab === 'map'` App.js:436/457, `'community'` 481), so the inactive tab is UNMOUNTED | N | Community refetches events/posts on every mount (EventsList.js:53; CommunityPosts.js:33), showing "Loading…" text (EventsList.js:67-68; CommunityPosts.js:39-42) | N: focus stays on the nav button (good) but no heading/landmark moved | HIGH: Find->Community swaps whole page; Find remount recreates MapView (zoom/center reset) and list | N | N: back button never changes tab |
| Scroll: `.find-column` is re-created per branch so scrollTop resets to 0 on every switch; no scroll position saved; minimap/MapView state lost | N | - | - | - | - | N |
| Two nav bars: header tabs hidden <=768 (App.css:1359+, `.header-tabs{display:none}`), bottom-nav fixed z 1200 shown <=768; both set aria-current | N | N | - | `.find-column` padding-bottom 76px to clear bar | N | N |

## 8 Events (EventsList.js, CommunityPosts.js)
| What | Anim | Load | Focus | Shift | RM | Hist |
|---|---|---|---|---|---|---|
| Events: axios on mount, 21-day window (EventsList.js:38-40); text-only "Loading events..." in `.empty-state` (67-68); offline falls back to cache (44-47); grouped by day (100) | N | text only, no skeleton | N | HIGH: loading text -> full day groups | N | N |
| Events/Posts toggle is state in App (App.js:484-496); switching unmounts the other and refetches (EventsList/CommunityPosts mount effects); `refresh` exposed by ref, unused here | N | text only | N | Y | N | N |
| Posts: async fetch, "Loading posts..." (CommunityPosts.js:39-42), error/empty states (23-29, 50) | N | text | N | Y | N | N |

## 9 Takeaway/print
| What | Anim | Load | Focus | Shift | RM | Hist |
|---|---|---|---|---|---|---|
| selectedForPrint is a Set in App state (App.js:76); checkbox toggles create a new Set (App.js:367-373), re-rendering the whole list per tick | N | N | N | N | N | N |
| showTakeaway returns TakeawayView INSTEAD of the app (App.js:406-420): whole app (and MapView) unmounts, Back remounts everything, find-column scroll lost, map recreated | N | N | N: no focus moved to the view or back to the button | HIGH: full page swap | N | N: browser Back leaves the app instead of returning |
| Print: window.print() (TakeawayView.js:95), `@media print` hides chrome (App.css:1622-1632); beforeprint tracked (App.js:224-229) | N | N | N | N | n/a | N |

## 10 Empty/offline/error
| What | Anim | Load | Focus | Shift | RM | Hist |
|---|---|---|---|---|---|---|
| Resources fetch failure -> loadOffline fallback, else silent (App.js:114-123): with no cache the user sees "No resources match" with advice about radius, a wrong message for a network failure | N | N | N | Y | N | N |
| Offline banner inserted above controls (App.js:399-404; rendered 437, 460, 483) | N | N | N: no aria-live/role=status | HIGH: pushes content down when it appears after load | N | N |
| Empty list: static text (ResourceList.js:52-58) with inline style (56); no reset-filter button | N | N | N | Y | N | N |
| Location error: plain span, no aria-live (LocationBar.js:54,69) | N | N | N | Y | N | N |

## 11 Crisis entry (CrisisStrip.js)
| What | Anim | Load | Focus | Shift | RM | Hist |
|---|---|---|---|---|---|---|
| Rendered above tabs, outside every filter (App.js:434). Returns null until resources contain crisis lines (CrisisStrip.js:38) | N | N | N | HIGH: strip pops in after fetch (~one row) and shoves everything below down; `resources` starts [] (App.js:65) | N | N |
| Expand: `open` toggles `ul.crisis-all` mounted conditionally (CrisisStrip.js:63-81), aria-expanded set; no height transition | N | N | N | Y: pushes layout | N | N |
| Phone targets are tel: links; crisis-name hidden <=768 (App.css ~1405-1410) | N | N | N | N | N | N |

## CSS motion inventory (App.css 1732 lines, index.css 17 lines)
- transition: App.css:398 `.resource-item` `background 0.15s, border-color 0.15s`. This is the only one.
- @keyframes: none. animation: none. will-change: none. scroll-behavior: none (index.css and App.css). backdrop-filter: none.
- filter: App.css:158-159 `invert/hue-rotate/brightness/contrast` on `.leaflet-tile-pane` for dark plain-OSM tiles (repaint cost on every tile).
- box-shadow with large blur: App.css:1184 `.sheet` 0 12px 48px; App.css:~810 `.marker-dot` 0 2px 6px on every marker.
- JS-driven motion: Leaflet panTo/flyTo 0.6 s (MapView.js:92, 110, 113); scrollIntoView smooth (ResourceList.js:48).
- prefers-reduced-motion: no occurrence in either file.
- index.css: `#root {height: 100vh}` (index.css:14-16) and `.App {height: 100vh}` (App.css:41-42); 100vh on mobile Safari ignores the dynamic toolbar.

## Breakpoints (App.css)
- `@media (max-width: 900px)` App.css:1346: `.find-head` static+block (no longer sticky), `.minimap` auto width, 200px high, margin 12px 14px 4px.
- `@media (max-width: 768px)` App.css:1359: smaller header; brand column; header tabs, Start-over label hidden; bottom-nav shown fixed (z 1200); `.find-column` padding-bottom 76px; minimap 170px; crisis names hidden, tighter crisis/chip spacing; split mode becomes column: `.main-container` column, `.sidebar` 100% (!important overrides inline sidebarWidth) max-height 45vh order 2, `.divider` hidden, `.map-container` 45vh order 1.
- `@media print` App.css:1622: hides takeaway-bar, crisis-strip, header, bottom-nav; black-on-white.
- No prefers-color-scheme, prefers-reduced-motion, hover:none, or pointer media queries. Theme is manual data-theme (App.js:99).

## Markers (MapView.js)
- Icons: `getIcon` module-level iconCache keyed by category(+count) (MapView.js:41-58), so L.divIcon objects are reused (good).
- Clusters: `buildClusters` in useMemo([resources]) (MapView.js:169) groups by lat/lng at 4 decimals (62, 68-82).
- Marker elements: `clusters.map(... <Marker>)` rendered every MapView render (200-228), keyed by cluster.id, so React reuses instances; but `ref={(m)=>...}` and `eventHandlers={{click}}` are fresh objects/closures each render (205, 208), which makes react-leaflet re-bind handlers on each render. `filtered` changes identity on every filter/radius/query/location change, so the whole marker set is diffed; a different cluster id string re-creates that marker.
- Popup contents render for every marker in split mode (213-224) even when closed (React-Leaflet mounts Popup content lazily on open, but the element tree is built each render).
- MapView is NOT memoized (no React.memo), so any App state change (checkbox tick, sidebarWidth drag, selectedResource) re-renders it and all markers.
- `<TileLayer key={theme}>` forces tile layer rebuild on theme change (183). Circle is re-created with a new `center` array each render (194-198).
- Count: data/resources.json has 116 resources; 79 have latitude/longitude (map-eligible); clusters by 4-dp coordinate are fewer (about a quarter share an address per MapView.js:64-67). 37 are phone-only.

## Bundle weight (client/build exists, dated Oct 29, may be stale vs source)
- static/js/main.eb9e0550.js 558,802 B (about 546 KB raw, gzip not measured); chunks 161.a5a621ea 10,688 B; 453.eb570f4f 4,465 B.
- static/css/main.0d92f928.css 55,178 B. Source maps excluded (main.js.map 2.4 MB).
- Admin is in the same main bundle (App.js:11 imports AdminApp statically; no React.lazy), as are Leaflet and axios.

## Jank risks ranked
1. App.js:243-259 + 459: divider drag sets state per mousemove, re-rendering PublicApp, list and all markers (MapView unmemoized); no rAF, no invalidateSize.
2. App.js:436-479: mini<->split and tab switches unmount/remount MapView (zoom/center lost, tiles reload, tile flash) and the list scroll resets.
3. App.js:406-420: Takeaway replaces the whole app; Back remounts everything and loses scroll; no history entry.
4. App.js:65 + ResourceList.js:52 + CrisisStrip.js:38: first paint shows "No resources match" and no crisis strip, then both pop in (layout shift, wrong message).
5. LocationBar.js:18-71: three layouts swap instantly in the sticky head, reflowing the radius row and shifting the list; focus lost on unmount.
6. ResourceList.js:156-167: ~116 cards render unvirtualized, each with inline closures; every checkbox tick (App.js:367-373) or selection re-renders all.
7. MapView.js:200-228 (205, 208): fresh ref/eventHandlers per render across all markers; combined with unmemoized MapView, every App render touches every marker.
8. ResourceList.js:46-50: smooth scrollIntoView with `nearest` under a z-500 sticky head can land the card hidden behind it; ignores reduced motion; combined with 0.6 s Leaflet pan (MapView.js:110).
9. App.css:158-159: CSS filter chain on the whole tile pane in dark mode forces repaint of every tile during pan/zoom.
10. App.css:41, index.css:14 (100vh) with ResourceDetail.js:22-24 (no scroll lock/focus handling): mobile toolbar resize jumps layout; the modal opens instantly with no motion and background still scrolls.
