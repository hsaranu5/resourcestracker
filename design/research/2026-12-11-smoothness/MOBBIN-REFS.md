# Mobbin interaction references: smoothness pass (2026-12-11)

Scope: static Mobbin screens only (no recordings). Descriptions state what is visible in each frame; motion/transition behaviour is NOT visible in stills, so takeaways about animation are marked "(inferred)" where they rely on convention rather than the image. Hero images for each stage are in `refs/`. Mobbin URL form: `https://mobbin.com/screens/<id>`.

## 1. Setting location
Refs
- Uber Eats | iOS | https://mobbin.com/screens/3f57ebd6-d6f0-4e18-83b2-faf90ecad2d3 | "Enter your address" sheet: one-line explainer of why ("to show food, groceries... near you"), a rounded search field, then an "Explore nearby" row "Current location / Location access is off" with a small "Turn on" pill at the right edge. Greyed-out label + inline pill shows the permission state without a modal.
- Skip | iOS | https://mobbin.com/screens/ed0a4927-b710-4d79-b71c-313b4aa31381 | Address field focused (blue border) with typed "290 Bremner"; a dropdown of 5 two-line suggestions (street bold, city/province small) sits directly under the field above the keyboard. A crosshair icon at the right end of the field is the use-my-location button, inside the input.
- Airbnb | iOS | https://mobbin.com/screens/66bd9bb4-bd8b-4f1a-b21e-210a9f82456e | Location failure shown as a floating toast card above the primary button: red exclamation icon, "We couldn't find your location / Please enter your address instead.", close X. The ZIP field stays visible above, so the fallback is already on screen.
- Zomato | iOS | https://mobbin.com/screens/010b165e-10fe-4665-8c15-fbb66f20d263 | Bottom sheet "Location permission not enabled" over a dimmed map: primary "Enable device location" and a secondary outlined "Continue with <last used address>" button.
- foodpanda | iOS | https://mobbin.com/screens/d24cbcca-bfd5-4722-81e8-6c1ac8d1ffd2 | Full-screen denied state: illustration, "Share your location to order with ease", two stacked buttons, filled "Go to Settings" and outlined "Enter address manually".
- Vivid | iOS | https://mobbin.com/screens/06f09a29-a530-485c-ac87-efc0999036db | Typed "2", no match: centered "We couldn't find this address / Please, proceed entering it manually." with an "Enter manually" button below the field; keyboard stays up with a blue "search" key.

Hero image: refs/1-uber-eats.webp

Pattern takeaways
1. Put the location row in the same panel as the ZIP field: "Use my location" as a pill/row with its state text ("Location is off" / "Locating...") and a trailing action, not a browser-style popup first.
2. On denied/failed geolocation, never dead-end: replace the status line with one sentence plus the ZIP input focused (Airbnb toast / Zomato secondary button pattern); offer "Continue with last location" if one is stored.
3. Show ZIP/address suggestions as an inline list under the field as the user types (Skip), 5 rows max, two lines each; "couldn't find it" copy offers a next step, not just an error (Vivid).

## 2. Category filter chips
Refs
- Vinted | iOS | https://mobbin.com/screens/1703f7e2-747d-4713-b0b9-6f7df46c3ec4 | Single horizontally scrolling chip row under the search bar: "Filter" (with icon), then "Condition" and "Brand" with a check mark and teal fill/outline when active, "Size" and "Color" in neutral outline. "278 results" sits on the line below the chips, right-aligned next to "Search results" sort control.
- Thrive Market | iOS | https://mobbin.com/screens/0c65ac0d-9cbe-4d88-a776-0059d071e309 | "Sort and filter" button with "104 results" beside it; below it, active filters are dark filled chips ("Vegetarian x", "Non-GMO x") each with its own x, so clear is per chip.
- Instagram (shop) | iOS | https://mobbin.com/screens/9a35fdf9-85b1-45e5-81c5-08e7b65bdde5 | Chip row where the first chip "Sort & filter" has a chevron; active chips ("Price: low to high x", "Green x") show an x and the label "1 product" appears directly beneath, so count is tied to the chips.
- TheFork | iOS | https://mobbin.com/screens/b448f1f5-8a43-4b81-8d00-60a95cf8c0a9 | Dark filled "filters" chip with a count badge "1", other chips outlined; "258 restaurants" centered under the chips. Floating dark "View map" pill sits over the list bottom.

Hero image: refs/2-vinted.webp

Pattern takeaways
1. Active chip = filled color + check or x in the chip itself; tapping the x clears just that one. Keep a separate count badge on the "filters" chip when more than one is active.
2. Put "N results" on its own line directly beneath the chip row so the number changes in the same place the eye already is; update it in place (no layout shift, reserve width for 3 digits).
3. Keep the chip row a single horizontal scroller (no wrapping) so list position does not jump when chips change.

## 3. Results list browse
Refs
- TheFork | iOS | https://mobbin.com/screens/b448f1f5-8a43-4b81-8d00-60a95cf8c0a9 | Large-image card: title + rating at the right ("Mulan 8.9"), address line, a cuisine/price line, green pill tags, then a row of five time slots each with a small green "-30%" tag. Dense secondary info as small pills under the title.
- Too Good To Go | iOS | https://mobbin.com/screens/a4ec0daa-215a-4380-8b27-fcd525c5c9bd | Card has image, store name, "Pick up tomorrow 12:00 PM - 12:15 PM" and "1.0 mi" on one bottom row separated by a thin divider; rating chip top-right on the image, filled heart for saved.
- Snoonu | iOS | https://mobbin.com/screens/2fd5e9a2-ebc9-4e0d-8406-a82063dd70a4 | Skeleton state: filter chips (Healthy, Favorite, Top Rated) are already rendered real while the list shows 5 rows of a soft rounded square plus two grey bars each, matching the final row height. Very low-contrast, no heavy shimmer visible in the still.
- talabat | iOS | https://mobbin.com/screens/c2ce6bf5-3ae0-4250-9ce4-9a3f9e2eb369 | Search stays populated ("MIA Park") while 4 text-row skeletons (circle + short bar + long bar) show beneath it; header never blanks.

Hero image: refs/3-thefork.webp

Pattern takeaways
1. Card row order: name, then one metadata line "distance - open status", then tags; put distance and open/closed in the same line (TGTG) so they are scanned together.
2. Skeleton = same row height as real cards, 4-5 rows, controls above stay live and real (Snoonu/talabat). CSS-only grey bars; a slow opacity pulse at most (shimmer not visible in stills, inferred as optional).
3. Keep one thumbnail-free compact variant for low data: text rows with a leading icon (talabat skeleton shows this shape) so no images need loading.

## 4. Map + list together
Refs
- Zillow | web | https://mobbin.com/screens/f4ffdd92-f436-46ad-a341-f170ed473065 | Split pane: map left (about half width), list right. A price pin on the map is opened as a photo popup card (price, beds/baths, address, heart) and the matching card in the list at top-right has a blue border/outline. Header on the map: "501 of 4,873 homes" count overlay at map top-left.
- Zillow (saved state) | web | https://mobbin.com/screens/a3bef9bc-3275-4574-92a9-d2bdb7345192 | Same layout after hearting: map popup heart goes filled and the list card shows a green "Home saved!" footer line inside the highlighted card.
- Airbnb | web | https://mobbin.com/screens/d63a866e-05ad-469a-8433-f1f53bc61289 | List on left in 2 columns, map right (about 45%) with white price-pill markers; expand-map button top-right of map, +/- zoom controls beneath it. Filter chip row spans full width above both panes.
- AllTrails | iOS | https://mobbin.com/screens/e6062c50-31c3-4eae-aa58-b0f90729b73d | Bottom sheet with a grab handle over the map, search + filter chips + "9 trails / Most relevant" inside the sheet, first card visible; map keeps locate button and 3D/layers buttons above the sheet edge. Sheet is about 45% of the screen here.
- Too Good To Go | iOS | https://mobbin.com/screens/a4ec0daa-215a-4380-8b27-fcd525c5c9bd | Sheet is lower (about 50%) with a handle, a "1 Surprise Bags" count heading, and the map top half shows the one matching pin; search + chips float over the map.
- Slopes | iOS | https://mobbin.com/screens/28ece588-bfb8-4243-b6cd-8e4566280b52 | Sheet at a smaller height with handle, search "Food" with a clear x and a close X; rows have a chevron. Map controls stay visible above.
- Trip.com | iOS | https://mobbin.com/screens/f28f6563-39cc-48d8-9e8e-6e06dd468a1c | A selected pin (large red marker) among numbered clusters opens a compact card sheet with name, address, distance line, and two actions "Book" and "Directions" in the bottom bar; an X at the top left closes it.

Hero image: refs/4-zillow.webp

Pattern takeaways
1. Mobile sheet: three snap points, peek (handle + "N places" count + chip row, about 120-140px), half (about 50%, first card visible, map still interactive above), full (list only). Keep locate button and filter chips above the sheet edge so they never get covered (AllTrails/TGTG).
2. Desktop split pane about 55% list / 45% map: selecting a pin gives the matching list card a 2px accent outline (Zillow) and scrolls it into view; selecting a card pans the map and swaps that pin to a larger/selected style. Show "N of M in view" as a map overlay.
3. Selected pin opens a compact preview card with name + one primary action (Trip.com) before any full detail view, with an explicit X to dismiss.

## 5. Opening a place's detail
Refs
- Google Maps (sheet over map) | iOS | https://mobbin.com/screens/5b38f4ff-989f-4634-a8e6-1072bbd2d9ab | Detail appears as a bottom sheet with handle over the map: name, rating row, "Closed - Opens 11am" in red, then action buttons row, then a photo strip. The map with the red pin stays visible above; search bar with an X stays at top.
- Google Maps (expanded) | iOS | https://mobbin.com/screens/eb324c6a-c4ec-4739-85cb-a9fce06b7cac | Same place at full height: a down-chevron top-left replaces the handle (collapse), share and more icons top-right, tabs "Overview / Tickets / Directory / Reviews" under the buttons.
- Yelp | iOS | https://mobbin.com/screens/2f8f7321-d607-43a0-853b-fee05f2bfa09 | Full-page detail with hero photo, a "< Search" back label top-left (names where back goes), bookmark/share/more icons top-right over the photo. Hours line "Opens in 39 min until 2:00 PM - See hours" right under the title.
- Apple Maps | iOS | https://mobbin.com/screens/2d8d8ab0-c5ee-494c-a134-1ce1cd114cbe | Directions sheet with handle and a circular X at top right over the map; content is inside a rounded sheet, not a separate page.

Hero image: refs/5-google-maps.webp

Pattern takeaways
1. On mobile open detail as a sheet over the map (map stays visible and keeps the selected pin) with a visible handle and chevron/X; sheet state, not route change, so closing leaves the list scroll untouched (inferred).
2. Put hours/open status as the first line under the name ("Closed - Opens 11am" colored, Google; "Opens in 39 min until 2 PM", Yelp).
3. If detail is a full page, label the back control with where it returns ("< Search", Yelp) and restore list scroll offset by storing scrollTop before navigating (restore behaviour inferred, not visible).

## 6. Primary actions on detail
Refs
- Google Maps | iOS | https://mobbin.com/screens/c8bd1b60-ffb5-4c71-b6f1-73a7b9255aa8 | A horizontally scrolling pill row right under the name: filled blue "Directions" first, then tonal "Book", "Call", cut-off next pill hinting more. Share icon top-right.
- Google Maps (saved) | iOS | https://mobbin.com/screens/eb324c6a-c4ec-4739-85cb-a9fce06b7cac | Row now shows "Saved" with a filled bookmark in a pink tonal pill, "Share", "Website"; the first pill is scrolled partly off, showing row scrolls.
- Yelp (saved) | iOS | https://mobbin.com/screens/162410d4-4a44-4e2c-b4d9-a8d19cc5830f | Icon-above-label row: Call, Map, Saved (filled bookmark, bold), Share. A green-check toast "Saved to 'Want to go' / See collection / Add note" drops from the top.
- Yelp (default) | iOS | https://mobbin.com/screens/2f8f7321-d607-43a0-853b-fee05f2bfa09 | Row of outlined pills with icons: "Add review", "Order", "Website", partial Call icon.
- Trip.com | iOS | https://mobbin.com/screens/f28f6563-39cc-48d8-9e8e-6e06dd468a1c | Pinned bottom bar with heart and compass icons at left and two buttons: tonal "Book", filled "Directions".

Hero image: refs/6-yelp.webp

Pattern takeaways
1. Action row directly under title/status, with Directions as the one filled button and Call/Website/Share/Save as tonal pills; each has icon + word, min height ~44px.
2. Save toggles in place (outline to filled, label "Save" to "Saved") and shows a short toast with "See collection"/undo (Yelp), no modal.
3. Hide actions a place lacks (no phone, no site) instead of disabling, so the row is never dead buttons.

## 7. Tab / section switching
Refs
- AllTrails | iOS | https://mobbin.com/screens/e6062c50-31c3-4eae-aa58-b0f90729b73d | Floating rounded tab bar inset from screen edges with 5 labeled icons (Explore, For You, Navigate, Saved, Activity); active tab gets a lighter pill behind icon+label.
- Too Good To Go | iOS | https://mobbin.com/screens/a4ec0daa-215a-4380-8b27-fcd525c5c9bd | Full-width bottom nav, 4 items (Discover, Browse, Favorites, Profile); active tab teal icon and label, a small dot badge on Favorites.
- Grab (transit) | iOS | https://mobbin.com/screens/6ef81791-fcdb-481f-9640-f4e8bb492be9 | In-page section tabs under the header (Nearby, MRT, LRT, KRL...) as a text row; active has a green underline and bolder label, rest scroll off the right edge.
- Public | iOS | https://mobbin.com/screens/e44ca9c4-52c9-4504-9b6d-90513b4aa9b2 | Floating tab bar with 5 icons; the active "Markets" has a grey pill behind it.

Hero image: refs/7-alltrails.webp

Pattern takeaways
1. 3-5 bottom tabs, always icon + word, active state = fill/pill plus color, not color alone; a count dot (Saved) on the tab when something was added.
2. Sub-sections inside a tab use an underline text row (Grab), not another bottom bar.
3. Tab switch is an instant swap or very short cross-fade (inferred; not visible), and each tab keeps its own scroll and map position when returned to.

## 8. Events list
Refs
- DICE | iOS | https://mobbin.com/screens/f632cc55-f09a-47d8-9d18-50b8ca08d479 | Date headings ("Tue 08 Sep", "Wed 09 Sep") as large white text over compact rows (thumbnail, title, "Tue, 8 Sep" + venue, bookmark at right). Filter chips "DATE", "FREE -> $5 x", "NEW YORK" above; floating "VIEW MAP" pill bottom right.
- Luma | iOS | https://mobbin.com/screens/8980d3b1-7174-40a2-bd41-7260b304198d | Sticky-looking group headers "8 July / Wednesday" (day number bold, weekday grey) with category chips on top (Cake Decor 1, Clay 1, Club 10) that carry counts.
- Spotify | iOS | https://mobbin.com/screens/5a19d958-26cd-4035-a58c-b7410b031981 | Green filled chips for the active filters ("New York", "12-14 Dec") with a leading X chip that clears all; date group heading "12 Dec 2025" above a 2-column card grid with a "Dec 12" badge on each image.
- Public | iOS | https://mobbin.com/screens/e44ca9c4-52c9-4504-9b6d-90513b4aa9b2 | Calendar list grouped by "Jul 30 Thu" with time pills at the row's right edge; "< June" and "August >" buttons at the bottom to move the range.
- BFF | iOS | https://mobbin.com/screens/32f3e8cd-6243-4df9-a7e9-b9e4575d86c6 | Left rail of "DEC 04", "DEC 06" day labels beside each event card, with "Today, Dec 4 at 11:57pm" in colored text.

Hero image: refs/8-luma.webp

Pattern takeaways
1. Group by day with a header "Wed 9 Dec" (weekday + day); put a "Today"/"Tomorrow" word in the header for the nearest two days. Header sticks while its group scrolls (inferred).
2. Time shown on the row's second line next to the venue; one-line date chip row on top with a leading "x" chip to clear all (Spotify).
3. Event rows are compact text rows by default (DICE); thumbnails optional.

## 9. Saved / takeaway list
Refs
- Swarm | iOS | https://mobbin.com/screens/4e9ba7e2-2c51-4d1d-840a-6b896f5f5f06 | "Save to list" sheet: each list is a row with thumbnail, name, "1 place"; a right-aligned round checkbox (purple check when selected); "Create list" row at top; a full-width "Done" button at the bottom.
- Apple Maps | iOS | https://mobbin.com/screens/8fc328d1-a084-4b42-b6e3-59faad43c220 | "Saved Places" sheet: one grouped card of rows (icon, name, category - city) each with a "..." overflow at right; bottom floating toolbar with add, grid/group, and sort icons plus a search circle.
- ClassPass | iOS | https://mobbin.com/screens/54b2a873-abf0-4a29-8c70-0ed6affb85b2 | Saved places as rows with a filled red heart on the image corner for un-saving, and a "See schedule >" link per row.
- Keeta | iOS | https://mobbin.com/screens/07fa9b55-c10d-493f-9931-57b2233f38ca | Address list with a pencil and a trash icon at the right of each row; one yellow full-width "Add delivery address" button pinned at the bottom.
- Bump | iOS | https://mobbin.com/screens/c0bf3aaa-04ab-4d35-ad8a-292d5e21ce89 | "My places 5" with tabs Suggested / Recent / Top as a segmented control, rows in rounded grey cards, search field pinned at the bottom.

Hero image: refs/9-swarm.webp

Pattern takeaways
1. Per-row checkbox on the right with a visible selected style, and one pinned primary button at the bottom whose label carries the count ("Print 3 places"). Note Mobbin returned no clear print/share-selected pattern; share/export here is inferred from the Apple Maps/Bump toolbar placement.
2. Bottom toolbar with 2-3 icon actions (select, sort, share) rather than top-right menus, reachable by thumb.
3. Row "..." overflow for single-item actions (Apple Maps), trash icon for fast remove (Keeta).

## 10. Empty, offline and error states
Refs
- AllTrails (offline) | iOS | https://mobbin.com/screens/247ad1bd-9535-4722-81e8-6c1ac8d1ffd2 | Black strip at the top "Offline mode  Refresh" (underlined link) above the page; center illustration with "For next time: Download before you go" and a one-line how-to.
  - *Unverified URL:* this link ends in the same `4722-81e8-6c1ac8d1ffd2` as foodpanda's in stage 1, so it is probably mistyped. The pattern description stands on the screenshot as recorded; the link may not open this screen.
- Tabby (no results) | iOS | https://mobbin.com/screens/1718d054-28a9-46c1-86e6-13beb717f970 | Search and chips stay on top; centered magnifier icon, "No results", "We can't find anything that matches your current filters or search", a pill "Clear all".
- Google Drive (no results) | iOS | https://mobbin.com/screens/f9f86637-40e2-4126-a850-5106dc9cf02a | Active filter chips with check marks and a "Clear all" text link at their right end; below, "No matching results / Try another search" with a blue "Clear filters" button.
- AllTrails (no results) | iOS | https://mobbin.com/screens/74be79ee-548e-4c85-81c0-7c9794ca8a22 | Binoculars icon, "No results found", a button "Clear search".
- Slopes (empty offline) | iOS | https://mobbin.com/screens/e8db2a96-12b0-489a-8b2f-2ee3da955932 | "No Offline Maps" plus a tonal "Download a Resort" button and a list of suggested items, each with a download icon at right.
- Twitch | iOS | https://mobbin.com/screens/37ec55b2-4a1b-4f6c-accf-9f5e1a477edc | Empty section keeps other content below it ("Continue Watching") instead of leaving the page blank.

Hero image: refs/10-alltrails.webp

Pattern takeaways
1. Offline: a slim top strip (not a modal) "Offline - showing saved info" with a Refresh/Retry link; list stays on cached data.
2. No results: keep chips visible, one sentence, and a single button "Clear filters" (Google Drive/Tabby); offer widening distance as a second link.
3. Never blank: keep any relevant content below the empty message (Twitch).

## 11. Crisis / urgent help entry point
Refs
- Bloom | iOS | https://mobbin.com/screens/9a7c29f6-faae-40c9-9a16-bc339fa12e8f | "Get help" sheet: lighthouse icon, two-sentence copy, a teal button with the number "1-800-273-TALK"; tapping it raises the native iOS sheet "Call 18002738255 / Cancel" over it.
- How We Feel | iOS | https://mobbin.com/screens/8594e649-38c0-4705-b9c7-9355952001ff | Rows grouped by headers ("Immediate help via phone", "via text"), each a dark rounded row with phone numbers in link blue: "Call 988", "Text the word HOME to 741741".
- Alan | iOS | https://mobbin.com/screens/aa6b489c-b86c-4492-b477-f3ee9f295810 | List of hotlines, each row with a "Call" outlined button at the far right; highlighted marker on "free, confidential, and available 24/7".
- Waymo | iOS | https://mobbin.com/screens/c7c8fad4-d718-41cb-ba54-cecbdb553c05 | "Get help" sheet with two rows; the emergency row is separated in red text with a red shield icon "999 emergency / Place a direct call or text to 999".
- inDrive | iOS | https://mobbin.com/screens/3f075a2f-0493-4d53-a905-00549b8b2fa8 | SOS screen: a single full-width red "Call 911" button at the bottom, with the user's location shown above it.

Hero image: refs/11-bloom.webp

Pattern takeaways
1. One persistent entry ("Need help now?") in the header or tab bar that opens a sheet with emergency rows: `tel:` links with the number visible as the label, tappable on first tap (How We Feel / Alan).
2. Emergency row styled differently (red text + icon, Waymo) and ordered first; ordinary resources below.
3. Include a text/SMS option when a service has one (How We Feel), and a "free, 24/7" line near the number.

## Notes for the caller
- Reference count per stage: 1: 6, 2: 4, 3: 4, 4: 7, 5: 4, 6: 5, 7: 4, 8: 5, 9: 5, 10: 6, 11: 5.
- Mobbin returned a non-error notice on every call: "Your Mobbin AI usage is high this month. Usage is unlimited during beta..." (credits_used reached 890). No limit or paid-plan error occurred.
- Mobbin search did not surface any government or civic app for these queries (Transit and Grab are the nearest), nor a clear multi-select/print list; those gaps are stated above rather than filled in.
- No Mobbin collections were saved to; no files besides this one and refs/ were touched.
