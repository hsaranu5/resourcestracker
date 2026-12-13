import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, useDeferredValue } from 'react';
import axios from 'axios';
import './App.css';
import Header from './components/Header';
import ListBar from './components/ListBar';
import LazyMap from './components/LazyMap';
import { createSearch } from './search';
import { SearchContext, currentClock, refreshClock } from './clock';
import { nightLine, useNightStale } from './night';
import { splitOpenNow, keptRows, keeps, useOpenCounts, withoutOpenNow } from './openNow';
import { orderByOpen, closestAreClosed } from './order';
import ResourceList, { ListLead, BedRow } from './components/ResourceList';
import { bedLinks } from './bed';
import ResourceDetail from './components/ResourceDetail';
import EventsList from './components/EventsList';
import CommunityPosts from './components/CommunityPosts';
import PinCard from './components/PinCard';
import PinPlaces from './components/PinPlaces';
import CrisisStrip from './components/CrisisStrip';
import LocationBar from './components/LocationBar';
import SkeletonList from './components/Skeleton';
import { carriedIds, dropCarried } from './carry';
import TakeawayView, { PRINT_WITHOUT_TICKS_MAX } from './components/TakeawayView';
import Icon from './icons';
import { useSteady } from './steady';
import { track, startUsage } from './usage';
import { useServerList, useListLine, ListNotice, visitorTouches } from './serverList';
import { useOnline } from './online';
import { useNarrow } from './narrow';
import { useHistorySheet } from './historySheet';
import { loadZipTable } from './zipTable';
import { loadChunk } from './loadChunk';
import { crisisLines } from './crisis';
import { isPhone } from './device';
import { keptFind, keepFind, keptTicks, keepTicks } from './tabKeep';
import {
  DEFAULT_RADIUS, within, outsideArea, widerOffer, leadFor, isPlace
} from './empty';
import {
  CATEGORIES, KC_CENTER, tilesNeedDarkFilter,
  haversineMiles, buildZipCentroids, TRANSIT_NOTICE, learnServices,
  isFindable, WALK_MILES, PRECISE_METERS, telHref
} from './lib';

const API_URL = process.env.REACT_APP_API_URL || '/api';
const NONE = [];
// The page itself asked for the list before this script was downloaded
// (index.html, `window.firstList`), so the first load takes that answer and
// sends no request of its own. Once only: Retry and every later refresh ask
// again. It is given up after this tick, not at once, because development's
// StrictMode mounts twice in one tick. A failure reaches the list as one of
// its own requests failing would.
const fetchResources = (signal) => {
  const first = API_URL === '/api' && typeof window !== 'undefined' ? window.firstList : null;
  if (first) {
    setTimeout(() => { if (window.firstList === first) window.firstList = null; }, 0);
    return first.then((rows) => rows || []);
  }
  return axios.get(`${API_URL}/resources`, { signal }).then((res) => res.data || []);
};

// One extra path, so no router dependency. The dev server and the production
// catch-all both serve index.html for unknown paths.
const IS_ADMIN = typeof window !== 'undefined' && /^\/admin(\/|$)/.test(window.location.pathname);

// No record covers an overdose as it happens, or an emergency room, so the
// search says the one thing to do. It stands right under the search box, not
// with the other notes above the results: on a phone the map lies between,
// and this line can't be a scroll away.
const Call911 = ({ kind }) => (kind ? (
  <p className="search-note search-note-911" role="status">
    {kind === 'overdose' ? "If someone won't wake up, call " : 'In an emergency, call '}
    <a href={telHref('911')}>911</a> now.
  </p>
) : null);

// What the search has to say about its own results, above them.
const SearchNotes = ({ found }) => {
  if (!found.otherTime && !found.closest) return null;
  return (
    <div className="search-notes" role="status">
      {found.otherTime && <p className="search-note">Not filtered by day or time. Check the hours on each card.</p>}
      {found.closest && <p className="search-note">No place matches every word. Closest matches:</p>}
    </div>
  );
};

// The count, said to a screen reader: a status line out of sight that holds
// the count a second after it last changed, so typing doesn't make it chatter.
const COUNT_SAID_AFTER_MS = 1000;
const CountStatus = ({ text }) => {
  const [said, setSaid] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSaid(text), COUNT_SAID_AFTER_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return <span className="visually-hidden count-status" role="status">{said}</span>;
};

// The admin console is most of the script and is the owner's tool, so a
// visitor's page never downloads it: it is fetched only on /admin, as its own
// file (loadChunk.js tells "no connection" from "page out of date").
const loadAdmin = (retry) =>
  loadChunk(() => import(/* webpackChunkName: "admin" */ './components/AdminApp'), { retry })
    .then((module) => module.default || module);

// The words show before the console's own stylesheet exists, so they use the
// classes that stay in App.css (.admin-app, .admin-main, .admin-intro).
const AdminLoader = () => {
  // { Admin } once loaded; { problem: 'failed' | 'stale' } when it could not be.
  const [state, setState] = useState({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({});
    loadAdmin(attempt > 0).then(
      (Admin) => { if (live) setState({ Admin }); },
      (error) => { if (live) setState({ problem: error && error.stale ? 'stale' : 'failed' }); }
    );
    return () => { live = false; };
  }, [attempt]);

  if (state.Admin) return <state.Admin />;
  const buttonStyle = { width: 'auto', minHeight: 44, padding: '0 20px' };
  return (
    <div className="admin-app">
      <main className="admin-main">
        {!state.problem && <p className="admin-intro" role="status">Loading the admin page…</p>}
        {state.problem === 'stale' && (
          <p className="admin-intro" role="alert">
            This page is out of date.{' '}
            <button className="form-button" style={buttonStyle} type="button" onClick={() => window.location.reload()}>
              Reload
            </button>
          </p>
        )}
        {state.problem === 'failed' && (
          <p className="admin-intro" role="alert">
            Couldn't load the admin page.{' '}
            <button className="form-button" style={buttonStyle} type="button" onClick={() => setAttempt((n) => n + 1)}>
              Retry
            </button>
          </p>
        )}
      </main>
    </div>
  );
};

function App() {
  if (IS_ADMIN) return <AdminLoader />;
  return <PublicApp />;
}

// Beyond this a device fix is outside the area the directory covers, so it is
// reported as no area rather than as the nearest ZIP of somewhere far away.
const AREA_MAX_MILES = 30;

const nearestZip = (centroids, latitude, longitude) => {
  let best = null;
  let bestMiles = AREA_MAX_MILES;
  for (const [zip, c] of Object.entries(centroids)) {
    const miles = haversineMiles(latitude, longitude, c.latitude, c.longitude);
    if (miles < bestMiles) {
      best = zip;
      bestMiles = miles;
    }
  }
  return best || undefined;
};

// The places listed that the map can't draw (53 of the 267 have no
// coordinates, all the crisis records among them), as one 44 px button over the
// map's bottom edge, above the attribution. With nothing to draw it is the one
// thing on the map, so an empty map is never left unexplained.
const MapGap = ({ unmapped, drawn, onList }) => {
  if (unmapped === 0 && drawn > 0) return null;
  const words = unmapped > 0
    ? `${unmapped} ${unmapped === 1 ? "isn't" : "aren't"} on the map`
    : 'No places to show';
  return (
    <button
      type="button"
      className={`map-gap${drawn === 0 ? ' map-gap-alone' : ''}`}
      onClick={onList}
    >
      {words} <span aria-hidden="true">·</span> See the list
    </button>
  );
};

// Where the cards start to show in the box that scrolls them: under the head
// that stays at its top, when it has one.
const viewTop = (box) => {
  const head = box.querySelector('.find-head');
  return (head || box).getBoundingClientRect()[head ? 'bottom' : 'top'];
};

// The id of the first card fully in view; null at the very top, or with no
// cards. A list that starts at a later card (C5b) has no top to stay at.
const firstInView = (box) => {
  if (!box || (box.scrollTop < 1 && !box.querySelector('.show-earlier'))) return null;
  const cards = [...box.querySelectorAll('.resource-item')];
  if (cards.length === 0) return null;
  const top = viewTop(box) - 1;
  const card = cards.find((c) => c.getBoundingClientRect().top >= top) || cards[cards.length - 1];
  return card.dataset.id;
};

const putFirst = (box, id) => {
  const card = box && [...box.querySelectorAll('.resource-item')].find((c) => c.dataset.id === id);
  if (card) box.scrollTop += card.getBoundingClientRect().top - viewTop(box);
};

function PublicApp() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch (e) { /* storage unavailable (private mode) */ }
    return 'light';
  });
  const [activeTab, setActiveTab] = useState('map');
  // 'mini'  — results lead, the map rides above them for orientation
  // 'split' — the old side-by-side, now an explicit choice rather than the default
  const [mapMode, setMapMode] = useState('mini');
  // Narrow screens (App.css's 900 px line) have no minimap: a List | Map
  // switch takes its place (B3d). Phones start on the list.
  const narrow = useNarrow();
  const [phoneView, setPhoneView] = useState('list');
  const onMap = narrow && phoneView === 'map';
  const [sidebarWidth, setSidebarWidth] = useState(420);
  // Both tabs stay mounted once seen and the one left is hidden (C1), so each
  // keeps its place. Community is first built when it is first opened: a
  // visitor who stays on Find makes no request for it.
  const [communityOpened, setCommunityOpened] = useState(false);
  const [communityView, setCommunityView] = useState('events');
  // What this browser tab kept from before a reload (D1b, tabKeep.js).
  const [kept] = useState(keptFind);
  const [category, setCategory] = useState(kept.category);
  const [radius, setRadius] = useState(kept.radius);
  // What the box holds, and what the list answers: the letters show at once
  // and the list follows when there is time (C5a).
  const [typed, setQuery] = useState('');
  const query = useDeferredValue(typed);
  // The "Open now" switch, and how many times its list was worked out again by
  // a tap on "2 more" (B3c).
  const [openChip, setOpenChip] = useState(kept.openNow);
  const [openAgain, setOpenAgain] = useState(0);
  const [userLocation, setUserLocation] = useState(kept.at || KC_CENTER);
  // Where distances are measured from. 'unknown' until the visitor answers —
  // and while it is unknown we show no distances at all rather than quietly
  // measuring from downtown Kansas City and labelling it as theirs.
  const [origin, setOrigin] = useState(kept.zip ? { kind: 'zip', zip: kept.zip } : { kind: 'unknown' });
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  // Counts up when a failed fix should open the ZIP form (LocationBar's askZip).
  const [askZip, setAskZip] = useState(0);
  // The places a QR code on a shared computer brought to this phone (carry.js):
  // read once, then gone from the address bar.
  const [carried] = useState(() => carriedIds(window.location.hash));
  useEffect(() => { dropCarried(); }, []);
  const [selectedForPrint, setSelectedForPrint] = useState(() => new Set([...keptTicks(), ...carried]));
  const [showTakeaway, setShowTakeaway] = useState(false);
  const [selectedResource, setSelectedResource] = useState(null);
  // The places of the pin for several just tapped on a phone's map, by id, until
  // one of them is picked (C4d).
  const [spotIds, setSpotIds] = useState(null);
  // Where the map stands, for the next map built (MapView's MoveMap, C2).
  const mapKeep = useRef({ view: null, flown: null });
  // The open sheet, by id, with the copy it was opened from (see detailResource).
  const [detail, setDetail] = useState(null);
  const detailFrom = useRef(null);
  // Back for sheets (D1a, historySheet.js): each layer that opens pushes one
  // history entry, and every way of closing one goes back through it. This
  // only says what a closed layer means here.
  // The place "Show in list" on the phone's map card is bringing up (C4a).
  const askedFor = useRef(null);
  const sheets = useHistorySheet((layer) => {
    if (layer === 'detail') setDetail(null);
    else if (layer === 'takeaway') setShowTakeaway(false);
    else {
      // The pin's card, or the map and it. The list is found as it was left,
      // unless "Show in list" asked for the place: a picked one would scroll to
      // its card.
      if (layer === 'map') setPhoneView('list');
      setSpotIds(null);
      if (askedFor.current == null) setSelectedResource(null);
    }
  });
  const resourcesLoaded = useRef(false); // 0 results before the catalogue arrives is not a finding
  const shownCount = useRef(0); // what the visitor can see, for the search report
  const printCount = useRef(0);

  useEffect(() => {
    keepFind({ category, radius, openNow: openChip, origin, at: userLocation });
  }, [category, radius, openChip, origin, userLocation]);
  useEffect(() => { keepTicks(selectedForPrint); }, [selectedForPrint]);

  // Private usage analytics (src/usage.js): invisible, and never throws.
  useEffect(() => { startUsage(); }, []);

  // Without a tile key we're on plain OSM, which has no dark style — CSS
  // darkens the tile pane instead. Flagged on the root element rather than the
  // map: react-leaflet only reads MapContainer's className at mount, so a
  // class there would never come or go with the theme.
  useEffect(() => {
    if (tilesNeedDarkFilter) document.documentElement.dataset.plainTiles = '1';
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#000000' : '#eef0f4');
    try {
      localStorage.setItem('theme', theme);
    } catch (e) { /* storage unavailable (private mode) */ }
  }, [theme]);

  // The places: from the server, or from the copy saved on this device when
  // the server can't be reached (serverList.js has the rules).
  const list = useServerList('resources', fetchResources);
  const resources = useMemo(() => {
    const rows = list.rows || NONE;
    // Before anything reads a status: which words name a service (services.js).
    learnServices(rows);
    return rows;
  }, [list.rows]);
  resourcesLoaded.current = list.rows != null;
  // A kept tick whose place has left the list since would be counted by "Take
  // 2" and be missing from the takeaway. Once, when the list first arrives.
  const ticksChecked = useRef(false);
  useEffect(() => {
    if (!list.rows || ticksChecked.current) return;
    ticksChecked.current = true;
    const listed = new Set(list.rows.map((r) => r.id));
    setSelectedForPrint((prev) => {
      const still = [...prev].filter((id) => listed.has(id));
      return still.length === prev.size ? prev : new Set(still);
    });
  }, [list.rows]);

  // The browser's own word on the connection, and the line it and the list's
  // requests together put in the count's slot (serverList.js).
  const online = useOnline();
  const line = useListLine(list, !online);

  const zipCentroids = useMemo(() => buildZipCentroids(resources), [resources]);

  // Every answer to "where from?" takes a number, and the latest wins: a GPS
  // fix can take eight seconds, and the visitor may have chosen Skip or a ZIP
  // by then.
  const locationChoice = useRef(0);
  // A device's fix that came after the visitor had started to use the list
  // (C5a): { at, origin }, kept until they tap "Show nearest first". Only
  // while the list is what they see; the map and the events take it at once.
  const [lateFix, setLateFix] = useState(null);
  const listOnScreen = useRef(false);
  listOnScreen.current = resourcesLoaded.current && activeTab === 'map' && !onMap;
  const takeFix = ({ at, origin: from }) => {
    setLateFix(null);
    setUserLocation(at);
    setOrigin(from);
  };
  useEffect(() => {
    if (lateFix && (activeTab !== 'map' || onMap)) takeFix(lateFix);
  }, [lateFix, activeTab, onMap]);
  const newLocationChoice = () => {
    locationChoice.current += 1;
    setLocating(false);
    setZipCheck(null);
    setLateFix(null);
    return locationChoice.current;
  };

  const useDeviceLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('This browser cannot share a location. Try a ZIP instead.');
      setAskZip((n) => n + 1);
      return;
    }
    const asked = newLocationChoice();
    const touchedAt = visitorTouches();
    setLocating(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // A fix that arrives after Skip or a ZIP changes nothing.
        if (asked !== locationChoice.current) return;
        const fix = {
          at: { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
          // `rough`: good enough to sort by, not to call a place a short walk.
          origin: pos.coords.accuracy <= PRECISE_METERS ? { kind: 'device' } : { kind: 'device', rough: true }
        };
        if (listOnScreen.current && visitorTouches() !== touchedAt) setLateFix(fix); else takeFix(fix);
        setLocating(false);
        // Only the nearest ZIP leaves the browser, never the fix itself.
        track('location', { label: 'device', area: nearestZip(zipCentroids, pos.coords.latitude, pos.coords.longitude) });
      },
      () => {
        if (asked !== locationChoice.current) return;
        setLocating(false);
        setLocationError('Location unavailable. Enter a ZIP, or go back to skip.');
        setAskZip((n) => n + 1);
      },
      { timeout: 8000 }
    );
  };

  // A ZIP waits here until it can be decided: { zip, asked, step }.
  //   'list'    for the list (or its saved copy): centres come from it
  //   'table'   for the table of ZIP centres, loaded on demand (zipTable.js)
  //   'failed'  the table couldn't be loaded: "Couldn't check 64102", Retry
  //   'stale'   a Retry failed while online: the page is older than the site,
  //             "This page is out of date." with Reload (loadChunk.js)
  // A ZIP is decided once, the same way whatever the network's timing: the
  // list's own centre if it has one, else the table's.
  const [zipCheck, setZipCheck] = useState(null);

  const useZip = (zip) => {
    const asked = newLocationChoice();
    setLocationError('');
    setZipCheck({ zip, asked, step: 'list' });
  };

  useEffect(() => {
    if (!zipCheck || zipCheck.step !== 'list' || !list.rows) return;
    const { zip, asked, retried } = zipCheck;
    const settle = (centre) => {
      setZipCheck(null);
      setUserLocation(centre);
      setOrigin({ kind: 'zip', zip });
      track('location', { label: 'zip', area: zip });
    };
    if (zipCentroids[zip]) {
      settle(zipCentroids[zip]);
      return;
    }
    setZipCheck({ zip, asked, step: 'table' });
    loadZipTable(Boolean(retried)).then(
      (table) => {
        // Back, Skip, "Use my location" or another ZIP since: this one is dropped.
        if (asked !== locationChoice.current) return;
        if (table[zip]) {
          settle({ latitude: table[zip][0], longitude: table[zip][1] });
        } else {
          setZipCheck(null);
          setLocationError(`No resources listed in ${zip} yet. Try a nearby ZIP, or go back to skip.`);
        }
      },
      (error) => {
        if (asked !== locationChoice.current) return;
        setZipCheck({ zip, asked, step: error && error.stale ? 'stale' : 'failed' });
      }
    );
  }, [zipCheck, list.rows, zipCentroids]);

  // Distances exist only from a real origin: the device or a ZIP. Before the
  // visitor answers, and after Skip, nothing anywhere shows miles from downtown.
  const showDistance = origin.kind === 'device' || origin.kind === 'zip';
  // The walk is offered only from the device's own, precise position. A ZIP's
  // centre is the middle of the places listed in it, up to 4.2 miles from
  // some of them, so a "short walk" from it could be a long one.
  const canWalk = origin.kind === 'device' && !origin.rough;

  const withDistance = useMemo(
    () =>
      resources.map((r) => {
        const mapped = r.latitude != null && r.longitude != null;
        // A walk-in place we have no coordinates for: all we know is its ZIP.
        const centre = !mapped && isFindable(r) ? zipCentroids[(r.zip_code || '').trim().slice(0, 5)] : null;
        const distanceMiles = showDistance && mapped
          ? haversineMiles(userLocation.latitude, userLocation.longitude, r.latitude, r.longitude)
          : null;
        return {
          ...r,
          distanceMiles,
          zipMiles: showDistance && centre
            ? haversineMiles(userLocation.latitude, userLocation.longitude, centre.latitude, centre.longitude)
            : null,
          // Directions ask for the walk (lib.js googleMapsUrl).
          walkable: canWalk && distanceMiles != null && distanceMiles <= WALK_MILES
        };
      }),
    [resources, userLocation, zipCentroids, showDistance, canWalk]
  );

  // Nearest first from a real origin, by name without one.
  const inOrder = useCallback((a, b) => {
    if (!showDistance) return a.name.localeCompare(b.name);
    if (a.distanceMiles == null) return 1;
    if (b.distanceMiles == null) return -1;
    return a.distanceMiles - b.distanceMiles;
  }, [showDistance]);

  // Out-of-range locations are hidden until the radius is widened — what's
  // walkable/drivable comes first. Phone/text lines (no location) always stay.
  // The records' words are split once, when they load, not on every keystroke.
  const search = useMemo(() => createSearch(resources), [resources]);

  // While a search is on, the badges read a searched service's own hours.
  const asked = useMemo(() => (query.trim() ? { search, text: query } : null), [search, query]);

  // "Open now": the chip, or words in the search that ask for it.
  const openWords = useMemo(
    () => Boolean(query.trim()) && search.openNow(query.trim().toLowerCase()),
    [search, query]
  );
  const openNowOn = openChip || openWords;

  // The search looks inside the category and radius in force: its closest
  // matches are the closest among the places those leave.
  const scoped = useMemo(
    () => within(withDistance, { category, radius, showDistance }),
    [withDistance, category, radius, showDistance]
  );

  // The order (B3f): nearest first from a real origin; without one, open
  // places first, then call-first, then closed by when they open (order.js).
  // It is worked out here and nowhere else, with the clock as it stands at
  // that moment: when the places load, or the category, radius, search, the
  // switch or the location changes, or "2 more" is tapped. A minute ticking
  // changes the badges but never the order, so a card can't move under a finger.
  const ordered = useMemo(
    () => (showDistance
      ? [...scoped].sort(inOrder)
      : orderByOpen(scoped, currentClock(), asked)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the switch and the tap re-ask on purpose
    [scoped, showDistance, inOrder, asked, openNowOn, openAgain]
  );
  const found = useMemo(() => search.run(query, ordered), [search, query, ordered]);
  const filtered = found.rows;

  // Which places "Open now" keeps is worked out here and nowhere else, at the
  // same moments (openNow.js).
  const openSplit = useMemo(
    () => (openNowOn ? { ...splitOpenNow(filtered, currentClock(), asked), again: openAgain } : null),
    [openNowOn, filtered, asked, openAgain]
  );
  const visible = useMemo(() => (openSplit ? keptRows(openSplit) : filtered), [openSplit, filtered]);
  const openCounts = useOpenCounts(openSplit, asked);

  // A card that has left the list isn't the picked one any more, on the map
  // either: it must not come back outlined with another filter.
  useEffect(() => {
    if (selectedResource && !visible.some((r) => r.id === selectedResource.id)) setSelectedResource(null);
  }, [visible, selectedResource]);

  // Nothing to walk to under the filters: the radius to widen to, or that the
  // origin is somewhere the directory doesn't cover (empty.js has the rules).
  // Worked out only when the list has no full match to walk to. With the
  // switch on, a wider radius is offered with the number of places the switch
  // would show there, so the button never promises closed places.
  const outside = useMemo(() => showDistance && outsideArea(withDistance), [withDistance, showDistance]);
  const offer = useMemo(() => {
    if (!showDistance || outside) return null;
    if (!found.closest && found.rows.some(isPlace)) return null;
    return widerOffer(radius, (mi) => {
      const answer = search.run(query, within(withDistance, { category, radius: mi, showDistance }));
      if (!openNowOn) return answer;
      const clock = currentClock();
      return { ...answer, rows: answer.rows.filter((row) => keeps(row, clock, asked)) };
    });
  }, [showDistance, outside, found, radius, search, query, withDistance, category, openNowOn, asked]);
  const lead = leadFor({
    showDistance, outside, category, radius, query, rows: filtered, closest: found.closest, offer
  });
  // Nothing shown, no phone line either: one sentence says so, over what is
  // call-first and the button for the closed ones. B3a's lines, higher in the
  // order of what stands at the start of a list, take its place when they apply.
  const nothingOpen = Boolean(openSplit) && !lead && filtered.length > 0 && openSplit.shown.length === 0;

  // From a location the list stays closest first, and when the three closest
  // places are closed one row above the cards says so and offers the switch
  // (B3f). Worked out when the order is (found changes only then), not on the
  // clock's tick. Shelter has its own row to stand there (B3h), a typed
  // search's closest matches are not "the closest places", and B3a's lines
  // take the place when they apply.
  const closestClosed = useMemo(
    () => showDistance && !openNowOn && category !== 'shelter' && !found.closest &&
      closestAreClosed(found.rows, currentClock(), asked),
    [showDistance, openNowOn, category, found, asked]
  );

  // No place to walk into reads open (B3g): one line says so and opens who to
  // call now. Worked out at the moments the order is (never on the clock's
  // tick); useNightStale says only that a place has opened since. B3a's
  // lines stand above it, and B3c's and B3f's sentences can't meet it: theirs
  // need the switch on, or a place that is open.
  const hasLead = Boolean(lead);

  // Under Shelter the list starts with one row of two phone links (B3h): the
  // hotline that finds beds, which the chip never lists, and 211. It stands
  // above every line and sentence, at any hour.
  const bed = useMemo(
    () => (category === 'shelter' ? bedLinks(resources) : []),
    [category, resources]
  );
  const night = useMemo(
    () => (openNowOn || hasLead ? null : nightLine(
      { rows: filtered, category, radius, showDistance, query },
      currentClock(),
      asked
    )),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- "Update the list" re-asks on purpose
    [openNowOn, hasLead, filtered, category, radius, showDistance, query, asked, openAgain]
  );
  const nightStale = useNightStale(night, asked);

  // Closest matches are not what was asked for: the usage record says 0
  // found, so the admin's list of missing words keeps filling.
  // (before the "Open now" switch: "food open now" at night did find food.)
  shownCount.current = found.closest ? 0 : filtered.length;

  // Search is reported once typing has stopped, not per keystroke, with how
  // many results the visitor was left looking at.
  useEffect(() => {
    const q = query.trim().toLowerCase();
    if (!q) return undefined;
    const timer = setTimeout(() => {
      if (resourcesLoaded.current) track('search', { label: q, n: shownCount.current });
    }, 1500);
    return () => clearTimeout(timer);
  }, [query]);

  // Printing the takeaway sheet, by button or Ctrl+P, with how many places.
  useEffect(() => {
    if (!showTakeaway) return undefined;
    const onPrint = () => track('print', { n: printCount.current });
    window.addEventListener('beforeprint', onPrint);
    return () => window.removeEventListener('beforeprint', onPrint);
  }, [showTakeaway]);

  // Shared computers: wipe everything this browser is holding — the standby
  // copy, the theme, the saved org email — and reload clean for the next
  // person. Most library terminals reset themselves, but not all of them do.
  //
  // With a place ticked or a location set there is something to lose, and on
  // a phone the button sits where it can be taken for "clear filters": ask
  // first, in the browser's own dialog. With neither, clear at once.
  const startOver = () => {
    const somethingToLose = selectedForPrint.size > 0 || origin.kind === 'device' || origin.kind === 'zip';
    if (somethingToLose && !window.confirm('Clear your list, location and filters from this device?')) return;
    try { localStorage.clear(); } catch (e) { /* storage unavailable */ }
    try { sessionStorage.clear(); } catch (e) { /* storage unavailable */ }
    window.location.reload();
  };

  // Split mode only: drag the divider to trade list width for map width.
  // A drag needs a working mouse, so the expand/collapse buttons stay the
  // primary control and this is an extra.
  const startDividerDrag = (event) => {
    event.preventDefault();
    // Once a frame: a mouse reports more often than the screen is drawn, and
    // each new width lays out every card again.
    let x = null;
    let frame = 0;
    const draw = () => {
      frame = 0;
      setSidebarWidth(Math.min(Math.max(x, 320), window.innerWidth - 280));
    };
    const move = (e) => {
      x = e.touches ? e.touches[0].clientX : e.clientX;
      if (!frame) frame = window.requestAnimationFrame(draw);
    };
    const stop = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', stop);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', stop);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', stop);
    window.addEventListener('touchmove', move);
    window.addEventListener('touchend', stop);
  };

  // The visitor chose Skip, or "Show all places" under the outside-the-area line.
  const skipLocation = () => {
    newLocationChoice();
    setOrigin({ kind: 'skipped' });
    setLocationError('');
    track('location', { label: 'skipped' });
  };

  // "Enter a ZIP" under the outside-the-area line: back to the question, with
  // the ZIP form open and the cursor in it (LocationBar's askZip).
  const enterZip = () => {
    newLocationChoice();
    setOrigin({ kind: 'unknown' });
    setLocationError('');
    setAskZip((n) => n + 1);
  };

  // The button that was pressed leaves the page with the answer, and focus
  // with it: a keyboard goes on from the search box. A phone is left alone,
  // so its keyboard doesn't open for nothing.
  const searchRef = useRef(null);
  const keepFocus = () => { if (!isPhone() && searchRef.current) searchRef.current.focus(); };

  // Every filter back to how the page starts. The location stays.
  const clearFilters = () => {
    setCategory('all');
    setRadius(DEFAULT_RADIUS);
    setQuery('');
    setOpenChip(false);
    keepFocus();
  };

  // A tap on the switch while it is on, whether the chip or typed words turned
  // it on, takes both away and leaves the rest of the search ("food open now"
  // is "food"). While off it turns on, and the tap is counted like a category.
  const toggleOpenNow = () => {
    if (openNowOn) {
      setOpenChip(false);
      if (found.openNow) setQuery(withoutOpenNow(typed, search));
    } else {
      setOpenChip(true);
      track('category', { label: 'open_now' });
    }
  };

  // The button for the closed ones turns the switch off the same way. The
  // button leaves with the tap, so focus goes to the list instead of the page.
  const listRef = useRef(null);
  const switchRef = useRef(null);
  const showClosed = () => {
    toggleOpenNow();
    if (listRef.current) listRef.current.focus({ preventScroll: true });
  };

  // "Show open now" in the row over the cards: the switch goes on and focus
  // goes to it, because the row leaves with the tap.
  const showOpenNow = () => {
    toggleOpenNow();
    if (switchRef.current) switchRef.current.focus({ preventScroll: true });
  };

  // "2 more": places have opened since the list was worked out. The count's
  // button leaves with the tap, so focus goes to the count.
  const countRef = useRef(null);
  const showOpened = () => {
    setOpenAgain((n) => n + 1);
    if (countRef.current) countRef.current.focus({ preventScroll: true });
  };

  // "Update the list": a place has opened since the line was worked out. The
  // button leaves with the tap (the line goes), so focus goes to the list.
  const updateNight = () => {
    setOpenAgain((n) => n + 1);
    if (listRef.current) listRef.current.focus({ preventScroll: true });
  };

  // "Show nearest first": the fix that came while the visitor was reading. The
  // button leaves with the tap, so focus goes to the count.
  const showNearest = () => {
    takeFix(lateFix);
    if (countRef.current) countRef.current.focus({ preventScroll: true });
  };

  const showOffer = () => {
    if (offer) setRadius(offer.radius);
    keepFocus();
  };

  // Search leads: it is the highest-intent control, and it used to sit third,
  // below two rows of filters. The chips wrap rather than scroll — five of the
  // nine categories, Crisis among them, used to be off-screen at every width.
  // With the switch on the count says only what we know: the shown cards that
  // read open this minute, never the call-first ones.
  const countText = !list.rows ? '' : openSplit ? `${openCounts.open} open now` : `${filtered.length} found`;

  // The Map side counts the places it draws, with the category named so a
  // short map isn't read as the whole city: "14 Food", "12 Food open now".
  // The places with no coordinates are left to the button over the map.
  // With "Open now" on the map draws what is open, which is what its count
  // says; the call-first places stay on the list (the computers' map keeps
  // drawing every kept place, as before).
  const mapRows = openSplit ? openSplit.shown : visible;
  const mapped = useMemo(
    () => mapRows.filter((r) => r.latitude != null && r.longitude != null),
    [mapRows]
  );
  const unmapped = mapRows.length - mapped.length;
  const categoryWord = category === 'all'
    ? 'places'
    : (CATEGORIES.find((c) => c.key === category) || { label: 'places' }).label;
  const mapCountText = !list.rows ? '' : `${mapped.length} ${categoryWord}${openNowOn ? ' open now' : ''}`;
  const saidCount = onMap ? mapCountText : countText;

  // Tapping Map or another tab keeps where the list was scrolled to, and
  // coming back puts it there again (the list is hidden, not unmounted, but a
  // hidden list can't hold a scroll in every browser).
  const columnRef = useRef(null);
  const listScroll = useRef(0);
  // Where the list stood when "Search & filters" took it to the top (C4c), until
  // it is scrolled again or asked something else.
  const jumpedFrom = useRef(null);
  const barRef = useRef(null);
  const showMapSide = () => {
    if (columnRef.current) listScroll.current = columnRef.current.scrollTop;
    // The map opens on its own view; a card opened on the list long ago must
    // not bring up its preview here.
    setSelectedResource(null);
    setSpotIds(null);
    askedFor.current = null;
    // Not while a close is still going back through history: the tap is lost,
    // as a double tap on Done is.
    if (!sheets.open('map')) return false;
    track('tab', { label: 'map_view' });
    setPhoneView('map');
    return true;
  };
  // Every way off the Map side (List, "See the list", a tab tap, the screen
  // turning wide) goes back through the entry Map pushed; `then` runs once
  // history has settled. The card is the pin preview: it goes first, through an
  // entry of its own (D1c).
  const leaveMap = (then) => sheets.close(['card', 'map'], then);
  const showListSide = () => leaveMap();
  // "See the list" leaves with the tap; focus goes to the half it opens.
  const listHalfRef = useRef(null);
  const seeList = () => {
    showListSide();
    if (listHalfRef.current) listHalfRef.current.focus({ preventScroll: true });
  };
  // The bar's own buttons go with it, so each hands the focus on: to the search
  // row, not the field, or a keyboard would come up over the chips.
  const mapHalfRef = useRef(null);
  const searchRowRef = useRef(null);
  const mapFromBar = () => {
    if (showMapSide() && mapHalfRef.current) mapHalfRef.current.focus({ preventScroll: true });
  };
  const showFilters = () => {
    const column = columnRef.current;
    if (!column) return;
    jumpedFrom.current = column.scrollTop;
    column.scrollTop = 0;
    if (searchRowRef.current) searchRowRef.current.focus({ preventScroll: true });
  };
  const columnScrolled = () => {
    if (columnRef.current && columnRef.current.scrollTop > 4) jumpedFrom.current = null;
  };
  // Another question, another list: it is drawn from its first 40 cards
  // (listWindow.js) and seen from its top. Otherwise the old offset would be
  // clamped to the shorter list's end, past the first matches. On phones the
  // column scrolls, head and all; in the split layout the list itself does.
  const split = mapMode === 'split' && !narrow;
  const scrollerRef = split ? listRef : columnRef;
  const resetKey = [
    category, radius, query, openNowOn,
    showDistance ? `${origin.kind} ${userLocation.latitude} ${userLocation.longitude}` : ''
  ].join('|');
  const lastQuestion = useRef(resetKey);
  useLayoutEffect(() => {
    if (lastQuestion.current === resetKey) return;
    lastQuestion.current = resetKey;
    listScroll.current = 0;
    jumpedFrom.current = null;
    if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
  }, [resetKey, scrollerRef]);

  const listShown = activeTab === 'map' && !onMap;
  useLayoutEffect(() => {
    if (listShown && scrollerRef.current) scrollerRef.current.scrollTop = listScroll.current;
    if (listShown && barRef.current) barRef.current.look();
    // only when the list comes back on screen, never because the layout changed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listShown]);

  // The takeaway covers the page, which stays as it was beneath (C3). When it
  // closes, focus goes back to its button, the bar's when that is up (C4c). Printing hides the page, and a
  // hidden list can't hold its scroll in every browser, so that is put back
  // too, unless a turned tablet has drawn another list since.
  const takeRef = useRef(null);
  const takenFrom = useRef(null);
  useLayoutEffect(() => {
    if (showTakeaway || !takenFrom.current) return;
    if (takenFrom.current === scrollerRef.current) scrollerRef.current.scrollTop = listScroll.current;
    takenFrom.current = null;
    if (barRef.current && barRef.current.focusTake()) return;
    if (takeRef.current) takeRef.current.focus({ preventScroll: true });
  }, [showTakeaway, scrollerRef]);

  // "Expand map" and "Back to list" each build the other layout, with a list
  // and a scroller of its own (C2). The cards are narrower there, so the place
  // is kept by card, not by pixels: the first one fully in view goes to the top
  // of the new list at once. A list at its top stays there. The pressed button
  // is gone, so focus goes to the one that took its place.
  const listKept = useRef({});
  const switching = useRef(null);
  const toggleRef = useRef(null);
  const switchLayout = (mode) => {
    const card = firstInView(scrollerRef.current);
    switching.current = { card };
    Object.assign(listKept.current, { moving: true, first: card });
    setMapMode(mode);
  };
  useLayoutEffect(() => {
    const was = switching.current;
    switching.current = null;
    if (!was) return;
    if (was.card != null) putFirst(scrollerRef.current, was.card);
    if (toggleRef.current) toggleRef.current.focus({ preventScroll: true });
  }, [split, scrollerRef]);

  // Community keeps its place the same way. What has ended or expired is gone
  // the moment it is shown, not at the shared clock's next minute.
  const communityRef = useRef(null);
  const communityScroll = useRef(0);
  const communityShown = activeTab === 'community';
  useLayoutEffect(() => {
    if (communityShown && communityRef.current) communityRef.current.scrollTop = communityScroll.current;
  }, [communityShown]);
  useLayoutEffect(() => {
    if (communityShown) refreshClock();
  }, [communityShown, communityView]);

  // A tablet turned across the line comes back to the list, from either side.
  // With a place's details open the map stays under them, because someone is
  // reading them; it closes with them (closeDetail).
  useEffect(() => {
    if (narrow) return;
    if (phoneView === 'map' && !detail && !showTakeaway) leaveMap();
    // leaveMap only reads the controller, which never changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [narrow, phoneView, detail, showTakeaway]);

  // Whether the slot holds a line of its own words (offline, a failed or slow
  // request, a held-back answer). On a narrow screen these run long and take a
  // row under the view row; "N more" is short and stays beside the switch.
  const slotLine = Boolean(list.update || line);

  // No number while the list is on its way (that is not 0), and the slot keeps
  // its size either way. A screen reader hears it from the status line beside
  // it, once typing has stopped. On the Map side it holds the map's count.
  const countSlot = (
    <>
      <span
        className={
          `found-count${!onMap && (slotLine || lateFix || openCounts.more > 0) ? ' found-count-line' : ''}` +
          `${!onMap && slotLine ? ' found-count-long' : ''}`
        }
        role="status"
        ref={countRef}
        tabIndex={-1}
      >
        {onMap ? (
          <span aria-hidden="true">{mapCountText}</span>
        ) : list.update ? (
          // The server has answered but the page is held still under a
          // finger: the line becomes this button (A4d).
          <span className="found-line">
            <button className="location-link" type="button" onClick={list.showUpdate}>Show the updated list</button>
          </span>
        ) : line ? (
          <span className="found-line">
            <span>{line}</span>{' '}
            <button className="location-link" type="button" onClick={list.retry} disabled={list.loading && list.problem === 'failed'}>
              {list.loading && list.problem === 'failed' ? 'Trying…' : 'Retry'}
            </button>
          </span>
        ) : lateFix ? (
          // The visitor was already using the list when their location came:
          // no card moves until they tap this.
          <span className="found-line">
            <button className="location-link" type="button" onClick={showNearest}>Show nearest first</button>
          </span>
        ) : openCounts.more > 0 ? (
          // Places have opened since the list was worked out. The button
          // takes the count's own slot, so nothing moves until it is tapped.
          <span className="found-line">
            <button
              className="location-link"
              type="button"
              aria-label={`${openCounts.more} more open`}
              onClick={showOpened}
            >
              {openCounts.more} more
            </button>
          </span>
        ) : openSplit && list.rows ? (
          // "now" goes first when a narrow phone is short of room (App.css).
          <span aria-hidden="true">{openCounts.open} open<span className="count-now"> now</span></span>
        ) : <span aria-hidden="true">{countText}</span>}
      </span>
      <CountStatus text={saidCount} />
    </>
  );

  // Ticked items if any were ticked. Unticked, a short list prints as it
  // stands and a long one hits a warning first: printing 114 entries is real
  // money at a coin-operated library printer. On a phone the words are short
  // ("Take list", "Take 2") with a list icon, because most phones have no
  // printer and the page offers text; the name still starts with the words
  // on screen.
  const ticked = selectedForPrint.size;
  const openTakeaway = () => {
    if (!sheets.open('takeaway')) return;
    takenFrom.current = scrollerRef.current;
    if (takenFrom.current) listScroll.current = takenFrom.current.scrollTop;
    setShowTakeaway(true);
  };
  // A carried list opens as soon as there are places to show. With none of them
  // listed any more the page is simply the page.
  const carriedOpened = useRef(false);
  useEffect(() => {
    if (carried.length === 0 || !list.rows || carriedOpened.current) return;
    carriedOpened.current = true;
    const found = list.rows.filter((r) => carried.includes(r.id)).length;
    if (found === 0) return;
    track('carry', { n: found });
    openTakeaway();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the list first arrives
  }, [carried, list.rows]);
  const takeButton = narrow ? (
    <button
      ref={takeRef}
      className="takeaway-button takeaway-short"
      aria-label={ticked > 0 ? `Take ${ticked} with me` : 'Take list with me'}
      onClick={openTakeaway}
    >
      <Icon name="list" size={14} />
      <span>{ticked > 0 ? `Take ${ticked}` : 'Take list'}</span>
    </button>
  ) : (
    <button ref={takeRef} className="takeaway-button" onClick={openTakeaway}>
      <Icon name="print" size={13} />
      {ticked > 0
        ? ` Take ${ticked} with me`
        : visible.length <= PRINT_WITHOUT_TICKS_MAX
          ? ` Take these ${visible.length} with me`
          : ' Take a list with me'}
    </button>
  );

  // The head's last row on a narrow screen, where the minimap was: the
  // switch, the count, and (on the list side, where things can be ticked) the
  // takeaway button.
  const viewRow = (
    <div className={`view-row${onMap ? ' view-row-map' : ''}`}>
      <div className="view-switch" role="group" aria-label="View">
        <button
          type="button"
          className={`view-half${onMap ? '' : ' view-half-on'}`}
          aria-pressed={!onMap}
          ref={listHalfRef}
          onClick={showListSide}
        >
          List
        </button>
        <button
          type="button"
          className={`view-half${onMap ? ' view-half-on' : ''}`}
          aria-pressed={onMap}
          ref={mapHalfRef}
          onClick={showMapSide}
        >
          Map
        </button>
      </div>
      {countSlot}
      {!onMap && takeButton}
    </div>
  );

  const findControls = (
    <div className={`find-controls${onMap ? ' find-controls-away' : ''}`}>
      <div className="search-row" role="group" aria-label="Search and filters" tabIndex={-1} ref={searchRowRef}>
        <Icon name="search" size={14} className="search-glyph" />
        <input
          className="search-input"
          type="search"
          placeholder="Search name, service, or ZIP"
          autoComplete="off"
          value={typed}
          ref={searchRef}
          onChange={(e) => setQuery(e.target.value)}
          // On a phone Enter means "done typing": the keyboard closes and the
          // first result isn't left under it.
          onKeyDown={(e) => { if (e.key === 'Enter' && isPhone()) e.currentTarget.blur(); }}
        />
      </div>
      <Call911 kind={found.call911} />

      <div className="chip-row">
        {/* A switch, not a tenth category: it combines with the category, the
            radius and the search, so it looks different (clock, square corners,
            grey until on) and is first, before All. */}
        <button
          type="button"
          className={`chip chip-switch${openNowOn ? ' chip-switch-on' : ''}`}
          aria-pressed={openNowOn}
          ref={switchRef}
          onClick={toggleOpenNow}
        >
          <Icon name="clock" size={13} /> Open now
        </button>
        <button
          className={`chip ${category === 'all' ? 'chip-active' : ''}`}
          onClick={() => pickCategory('all')}
        >
          <Icon name="grid" size={13} /> All
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            className={`chip ${category === c.key ? 'chip-active' : ''}`}
            style={category === c.key ? { background: c.color, borderColor: c.color, color: '#fff' } : undefined}
            onClick={() => pickCategory(category === c.key ? 'all' : c.key)}
          >
            <Icon name={c.key} size={13} /> {c.label}
          </button>
        ))}
      </div>

      <div className="radius-row">
        {/* Settled, this is a short label and rides on the same line as the
            count. Unanswered, it is a question with three buttons and wraps
            onto its own. */}
        <LocationBar
          origin={origin}
          // A radius is meaningless without an origin, so the choice only
          // stands in the settled row when distances exist (B4c).
          radius={showDistance ? radius : null}
          onRadius={setRadius}
          busy={locating}
          error={locationError}
          // With a fix already in hand, asking again is asking for it.
          onUseDevice={lateFix ? showNearest : useDeviceLocation}
          onUseZip={useZip}
          askZip={askZip}
          // Back leaves the form, and the sentence about the ZIP with it.
          onCancelZip={() => { newLocationChoice(); setLocationError(''); }}
          checking={zipCheck ? zipCheck.zip : null}
          checkProblem={
            !zipCheck ? null
              : zipCheck.step === 'failed' ? 'table'
                : zipCheck.step === 'stale' ? 'stale'
                  : zipCheck.step !== 'list' || list.rows ? null
                    : list.problem === 'failed' ? 'list'
                      : list.problem === 'long' ? 'long' : null
          }
          retrying={list.loading && list.problem === 'failed'}
          onRetryCheck={() => {
            if (!zipCheck) return;
            if (zipCheck.step === 'failed') setZipCheck({ ...zipCheck, step: 'list', retried: true });
            else list.retry();
          }}
          onSkip={skipLocation}
          onReset={() => { newLocationChoice(); setOrigin({ kind: 'unknown' }); setLocationError(''); }}
        />

        {!narrow && countSlot}
        {!narrow && takeButton}
      </div>
    </div>
  );

  // On a phone's map a picked place, or a pin for several, stands in the card,
  // which is a layer of its own (D1c): opened with the first pin, swapped by the
  // next, and closed by Back before the map is. The layer's close clears both.
  const closeCard = () => sheets.close(['card']);

  const changeTab = (tab) => {
    if (tab === activeTab) return;
    // From the Map side the list's place was kept when Map was tapped.
    if (listShown && scrollerRef.current) {
      listScroll.current = jumpedFrom.current != null ? jumpedFrom.current : scrollerRef.current.scrollTop;
      jumpedFrom.current = null;
    }
    if (communityShown && communityRef.current) communityScroll.current = communityRef.current.scrollTop;
    const go = () => {
      track('tab', { label: tab });
      if (tab === 'community') setCommunityOpened(true);
      setActiveTab(tab);
    };
    // Leaving the Map side by another tab closes it first, so no hidden layer
    // keeps an entry; the tab switches once history has settled. Back itself
    // never switches tabs.
    if (phoneView === 'map') leaveMap(go); else go();
  };

  const pickCategory = (key) => {
    if (key !== 'all') track('category', { label: key });
    setCategory(key);
  };

  const selectResource = (resource) => {
    if (onMap && !resource) { closeCard(); return; }
    if (onMap && !sheets.open('card')) return;
    if (resource && resource.id != null) track('open', { label: String(resource.id) });
    setSelectedResource(resource);
    setSpotIds(null);
  };

  // `from` is the button that was pressed. Not read from the focus: Safari
  // gives none to a button that is clicked or tapped.
  const showDetail = (resource, from) => {
    if (!resource) { closeDetail(); return; }
    if (!sheets.open('detail')) return;
    if (resource.id != null) track('detail', { label: String(resource.id) });
    detailFrom.current = from || null;
    setDetail({ id: resource.id, copy: resource });
  };
  // A tap on a card in the list. On a phone there is no map beside it to show
  // what was picked, so the tap opens the place (D3); on a wide screen it picks
  // the card.
  const tapCard = (resource, button) => {
    if (!narrow) { selectResource(resource); return; }
    if (sheets.busy()) return;
    if (resource.id != null) track('open', { label: String(resource.id) });
    showDetail(resource, button);
  };
  // "Show on map" in a phone's details: the map takes over the details' entry
  // and the place's card goes above it, so Back goes card, map, list. The map
  // opens on the place (MapView's `start`), and the card takes the focus.
  const showOnMap = (resource) => {
    if (columnRef.current) listScroll.current = columnRef.current.scrollTop;
    if (!sheets.swap('detail', 'map')) return;
    detailFrom.current = null;
    askedFor.current = null;
    mapKeep.current.flown = null;
    track('tab', { label: 'map_view' });
    setPhoneView('map');
    setSpotIds(null);
    sheets.open('card');
    setSelectedResource(resource);
  };
  // Closed, however it was: the focus goes back to that button. Only when
  // nothing else has taken it, and not to one that has gone from the screen.
  const detailOpen = detail != null;
  useLayoutEffect(() => {
    const from = detailFrom.current;
    if (detailOpen || !from) return;
    detailFrom.current = null;
    const at = document.activeElement;
    if (from.isConnected && (!at || at === document.body)) from.focus({ preventScroll: true });
  }, [detailOpen]);

  // The card of the pin tapped on a phone's map (C4a), read from the list as it
  // is now, like the details below.
  const pinCardRef = useRef(null);
  const pinned = onMap && selectedResource
    ? withDistance.find((r) => r.id === selectedResource.id) || selectedResource
    : null;
  // With "Open now" on, the map leaves out the places to call first. One that
  // "Show on map" brought here is drawn all the same, while its card is up.
  const drawn = useMemo(
    () => (pinned && !mapRows.some((r) => r.id === pinned.id) ? [...mapRows, pinned] : mapRows),
    [mapRows, pinned]
  );
  // Or the rows of a pin for several, as the map draws them now. A filter that
  // leaves fewer than two has made it another pin, so they go with it.
  const spot = useMemo(() => {
    const rows = onMap && spotIds ? mapRows.filter((r) => spotIds.includes(r.id)) : [];
    return rows.length > 1 ? rows : null;
  }, [onMap, spotIds, mapRows]);
  useEffect(() => { if (spotIds && !spot) setSpotIds(null); }, [spotIds, spot]);
  // A filter or a new list can take the card away with no one closing it; its
  // entry then goes too, or the next Back would do nothing. Not from under the
  // details: someone is reading them, and it goes once they close.
  const cardGone = onMap && !detail && !pinned && !spot;
  useEffect(() => {
    if (cardGone && sheets.isOpen('card')) sheets.close(['card']);
  }, [cardGone, sheets]);
  const selectSpot = (places) => {
    if (!sheets.open('card')) return;
    setSelectedResource(null);
    setSpotIds(places.map((r) => r.id));
  };
  // The row is the pin tap: until it, no place had been chosen.
  const pickRow = (resource) => {
    if (resource.id != null) track('pin', { label: String(resource.id) });
    selectResource(resource);
  };
  const showInList = (resource) => {
    askedFor.current = resource.id;
    if (!leaveMap()) askedFor.current = null;
  };

  // For the map, which compares them (MapView is a memo).
  const pickOnMap = useSteady(selectResource);
  const spotOnMap = useSteady(selectSpot);
  const detailOnMap = useSteady(showDetail);

  // Done, Escape and a scrim click. With the screen turned wide over an open
  // map, the map goes in the same routine.
  const closeDetail = () => sheets.close(!narrow && phoneView === 'map' ? ['detail', 'card', 'map'] : ['detail']);

  // The sheet reads its place from the list as it is now, not as it was when
  // tapped: a GPS fix or a ZIP that arrives while it is open changes the
  // distance and the Directions on it. The copy is only for a place that has
  // since left the catalogue.
  const detailListed = detail ? withDistance.find((r) => r.id === detail.id) : null;
  const detailResource = detail ? detailListed || detail.copy : null;
  // Not from the map's own card, where the map is already underneath, and not
  // for a place the list no longer holds: its card would go at once.
  const canShowOnMap = narrow && !onMap && detailListed
    && detailListed.latitude != null && detailListed.longitude != null
    && visible.some((r) => r.id === detailListed.id);

  const togglePrint = (id) => {
    setSelectedForPrint((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // Nothing to list yet: the load failed with no copy saved (say so, with
  // Retry) or it is still on its way. Never "No resources match": that is a
  // finding, and we have none.
  const resourceList = !list.rows ? (
    list.problem === 'failed'
      ? <ListNotice list={list} failed="Couldn't load the list of places." />
      : (
        <>
          <ListNotice list={list} />
          <div className="resource-list"><SkeletonList kind="place" label="Loading places..." /></div>
        </>
      )
  ) : (
    <>
      <BedRow links={bed} />
      <ListLead
        lead={lead}
        onOffer={showOffer}
        onClear={clearFilters}
        onShowAll={skipLocation}
        onEnterZip={enterZip}
      />
      <SearchNotes found={found} />
      <ResourceList
        resources={openSplit ? openSplit.shown : filtered}
        callFirst={openSplit ? openSplit.callFirst : null}
        closedCount={openSplit ? openSplit.hidden.length : 0}
        nothingOpen={nothingOpen}
        closestClosed={closestClosed && !lead}
        night={night}
        nightStale={nightStale}
        onNightUpdate={updateNight}
        onShowOpen={showOpenNow}
        onShowClosed={showClosed}
        listRef={listRef}
        resetKey={resetKey}
        scrollerRef={scrollerRef}
        keptRef={listKept}
        onSelectResource={tapCard}
        askedRef={askedFor}
        selectedResource={onMap ? null : selectedResource}
        onShowDetail={showDetail}
        showDistance={showDistance}
        selectedForPrint={selectedForPrint}
        onTogglePrint={togglePrint}
        askCost={found.askCost}
      />
    </>
  );

  // Map tiles come from another site and the service worker doesn't keep
  // them, so offline the map is grey. One plain line says why; the list is
  // all there is to use. The map itself is its own file (LazyMap.js): it is
  // asked for when this is first drawn, so on a phone only once Map is tapped.
  const renderMap = (compact, rows = visible) => (
    <>
      <LazyMap
        words={narrow}
        phone={narrow}
        cardRef={pinCardRef}
        resources={rows}
        userLocation={userLocation}
        origin={origin}
        keep={mapKeep}
        showDistance={showDistance}
        radiusMiles={radius}
        selectedResource={selectedResource}
        onResourceSelect={pickOnMap}
        spot={spot}
        onSpotSelect={spotOnMap}
        onShowDetail={detailOnMap}
        theme={theme}
        compact={compact}
        shown={activeTab === 'map'}
      />
      {!online && <p className="map-offline">Map needs a connection. The list still works.</p>}
    </>
  );

  const takeaway = () => {
    // Every tick goes along, whatever the filters show now: a Food place
    // ticked before choosing Shelter is still on the list, and the count on
    // the button is the count on the page.
    const picked = selectedForPrint.size > 0
      ? withDistance.filter((r) => selectedForPrint.has(r.id)).sort(inOrder)
      : visible;
    printCount.current = picked.length;
    return (
      <TakeawayView
        resources={picked}
        ticked={selectedForPrint.size > 0}
        crisisLines={crisisLines(resources)}
        origin={origin}
        carried={carried.length > 0 && isPhone()}
        onBack={() => sheets.close(['takeaway'])}
      />
    );
  };

  return (
    <>
    <SearchContext.Provider value={asked}>
    <div
      className={`App${showTakeaway ? ' App-beneath' : ''}${detailOpen ? ' App-held' : ''}`}
      inert={showTakeaway || detailOpen}
      aria-hidden={showTakeaway || detailOpen || undefined}
    >
      <Header
        activeTab={activeTab}
        onTabChange={changeTab}
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onStartOver={startOver}
      />

      {/* Above the tabs and outside every filter: whichever section you are
          in, these numbers are on screen. */}
      <CrisisStrip resources={resources} />

      {(mapMode === 'mini' || narrow) && (
        <main
          className={`find-column${onMap ? ' find-column-map' : ''}${activeTab === 'map' ? '' : ' tab-away'}`}
          ref={columnRef}
          onScroll={columnScrolled}
        >
          {/* Controls and map share one sticky head. Stacking the map above
              the controls pushed the first result to 559px on a 768px-tall
              terminal — one card visible. Side by side it costs ~210px total
              and stays on screen while you scroll, which is what an
              orientation map is for. Below 900px this stacks and scrolls. */}
          <div className="find-head">
            {findControls}
            {narrow ? viewRow : (
              <div className="minimap">
                {renderMap(true)}
                <button className="map-mode-toggle" ref={toggleRef} onClick={() => switchLayout('split')}>
                  <Icon name="expand" size={14} /> Expand map
                </button>
              </div>
            )}
          </div>
          {narrow ? (
            <>
              {/* Hidden, not unmounted: its cards, ticks and place in the
                  list stay as they were. */}
              <div className="phone-list" hidden={onMap}>{resourceList}</div>
              {onMap && (
                <div className="phone-map">
                  {renderMap(false, drawn)}
                  {pinned && (
                    <PinCard
                      ref={pinCardRef}
                      resource={pinned}
                      escapes={!detail}
                      onClose={closeCard}
                      onShowDetail={showDetail}
                      onShowInList={showInList}
                    />
                  )}
                  {spot && !pinned && (
                    <PinPlaces
                      ref={pinCardRef}
                      places={spot}
                      onClose={closeCard}
                      onPick={pickRow}
                    />
                  )}
                  {list.rows && !pinned && !spot && (
                    <MapGap unmapped={unmapped} drawn={mapped.length} onList={seeList} />
                  )}
                </div>
              )}
            </>
          ) : resourceList}
        </main>
      )}

      {split && (
        <div className={`main-container${activeTab === 'map' ? '' : ' tab-away'}`}>
          <div className="sidebar" style={{ width: sidebarWidth }}>
              {findControls}
            {resourceList}
          </div>
          <div
            className="divider"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize the list and map"
            onMouseDown={startDividerDrag}
            onTouchStart={startDividerDrag}
          />
          <div className="map-container">
            {/* Here the pins are the content, so Tab goes through them. One
                press takes a keyboard past all of them; the link shows only
                while it has focus. */}
            <a
              className="skip-map"
              href="#after-map"
              onClick={(e) => {
                e.preventDefault();
                const next = document.getElementById('after-map');
                if (next) next.focus();
              }}
            >
              Skip the map
            </a>
            {renderMap(false)}
            <button id="after-map" className="map-mode-toggle" ref={toggleRef} onClick={() => switchLayout('mini')}>
              <Icon name="collapse" size={14} /> Back to list
            </button>
          </div>
        </div>
      )}

      {communityOpened && (
        <main className={`find-column${communityShown ? '' : ' tab-away'}`} ref={communityRef}>
          {!online && (
            <div className="list-notice" role="status">
              <span>Offline · events and posts may be out of date</span>
            </div>
          )}
          <div className="segmented">
            <button
              className={communityView === 'events' ? 'active' : ''}
              onClick={() => setCommunityView('events')}
            >
              Events
            </button>
            <button
              className={communityView === 'posts' ? 'active' : ''}
              onClick={() => setCommunityView('posts')}
            >
              Posts
            </button>
          </div>
          <p className="community-note">
            <Icon name="calendar" size={13} /> Schedules published in the Street Sheet.
            Times can change. Call ahead if a number is listed.
          </p>

          {/* Standing notice, not a post: it is ours, not an organisation's,
              so it carries no org byline. It costs money to get anywhere and
              nothing else on the site says so. */}
          <div className="standing-notice">
            <Icon name="alert" size={14} />
            <span>{TRANSIT_NOTICE}</span>
          </div>

          {/* Both kept, so Events keeps its category; only the one on screen
              asks the server. */}
          <div className={communityView === 'events' ? undefined : 'tab-away'}>
            <EventsList
              userLocation={userLocation}
              showDistance={showDistance}
              canWalk={canWalk}
              shown={communityShown && communityView === 'events'}
            />
          </div>
          <div className={communityView === 'posts' ? undefined : 'tab-away'}>
            <CommunityPosts shown={communityShown && communityView === 'posts'} />
          </div>

          {/* Publishing lives at /admin, never as a tab — see AdminApp. This
              line is how a verified org finds it; it is text, not a control,
              and it names no capability a visitor could act on. */}
          <p className="community-footer">
            Verified organization? <a href="/admin">Sign in to publish</a>
          </p>
        </main>
      )}

      <ListBar
        ref={barRef}
        columnRef={columnRef}
        shown={narrow && listShown}
        still={showTakeaway}
        ticked={ticked}
        onFilters={showFilters}
        onMap={mapFromBar}
        onTake={openTakeaway}
        onFocusLost={() => { if (takeRef.current) takeRef.current.focus({ preventScroll: true }); }}
        activeTab={activeTab}
        onTabChange={changeTab}
      />

    </div>
    {detailResource && (
      <ResourceDetail
        resource={detailResource}
        showDistance={showDistance}
        onClose={closeDetail}
        listed={detailListed ? selectedForPrint.has(detailListed.id) : null}
        onToggleListed={togglePrint}
        onShowOnMap={canShowOnMap ? showOnMap : null}
      />
    )}
    </SearchContext.Provider>
    {showTakeaway && takeaway()}
    </>
  );
}

export default App;
