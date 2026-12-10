# UI refresh, part 1: structure, feel and look

## Why

The Suite's web UI looks like any generic generated admin panel: stock slate
background, identical white cards, one long sidebar. It has also grown messy.
The same thing often lives in two or three places: instance status appears on
Overview, on Instances and in Stack; VPN status sits next to VPN config; Setup
repeats Stack. Ease of use and polish come first, visual identity second. A user
should feel they have used something like this before: familiar platform
patterns, not novelty.

This is part 1 of three:

1. **Structure, feel and look** (this document).
2. **Content**: one search across live channels, movies and series, with share
   links (live) and downloads (VOD). Replaces the VOD and Shares pages.
3. **VOD share links**: a new share type in StreamShare, then a share button on
   VOD results.

Each part gets its own design, plan and build. Part 1 must not wait on 2 or 3.

## Goals

- A clear split between **daily use** and **configuration**.
- Every feature has exactly one home. Fewer pages, no duplicates.
- Feels native on each device: tab bar, bottom sheets, push/back navigation on
  phones; sidebar plus settings sub-navigation on desktop.
- A distinctive look built from the StreamShare logo: frosted glass over soft
  "beams".
- Pages move: slide on push/back, crossfade between tabs.

## Non-goals

- Content browsing by group/category (dropped; part 2 is search only).
- New server features beyond what the merged pages need. Every merged page
  uses the existing API calls.
- Changing what any setting does.

## Anti-goals (a failure even if it works)

- Novel or clever interactions that users have to learn.
- Glass everywhere, to the point where long live tables stutter on cheap phones.
- Flashy motion. Transitions stay quick and native-feeling; the logo never
  sweeps across the screen.
- Any feature becoming unreachable, or an old bookmark returning a blank page.

## Constraints

- Stack stays: React 18, Tailwind 3, Vite, react-router 6, i18next. No new
  runtime dependencies.
- Every user-facing string goes through i18next. New keys are added to every
  locale; the existing `web/test/locales.test.js` / `usedKeys.test.js` must pass.
- The site title is configurable (`config.title`); the UI never hard-codes it.
- `prefers-reduced-motion` turns motion down to plain crossfades or nothing.
- Light and dark themes both stay first-class. The existing theme toggle stays.

## Approaches considered

- **A. Rebuild on the current stack with native browser motion (picked).**
  Rebuild `Layout` and the shared components, then move each page onto them.
  Transitions use the View Transitions API, the same pattern bolwerken uses
  (`navDirection` push/back/fade). Glass only on the chrome and Home's cards.
  No dependencies. Trade-off: no animated transitions in browsers without View
  Transitions (pages switch instantly there).
- **B. A plus Framer Motion.** Transitions in every browser and free gestures,
  but a ~40 KB dependency and a second way to animate.
- **C. A mobile UI kit (Ionic/Konsta).** Native widgets out of the box, but
  every page gets rewritten into the kit, and the result looks like a kit app:
  generic again.

Picked A: lightest, and a pattern the project owner already knows.

## Information architecture

### Destinations

| Destination | Contains | Replaces |
|---|---|---|
| **Home** (`/`) | Update card (when an update is ready); Now playing (per stream, with who is watching); health cards: instances, VPN (status + Reconnect), shared links count | Overview, Instances page, VPN status part |
| **Activity** (`/activity`) | Segmented control: **Live** (per person: the old Users view) · **History** · **Top** (Leaderboard) | Users, History, Leaderboard |
| **Content** (`/content`) | Part 1: today's VOD search and Shares list moved here as-is, under a segmented control (**Search** · **Shared links**). Part 2 rebuilds it into unified search. | VOD, Shares |
| **Settings** (`/settings`) | Grouped list of sections, see below | Stack, VPN config part, Aliases, Settings, Setup (as a nav item) |

Part 1 includes a Content tab, even before part 2's unified search, so the
navigation is final from day one and VOD/Shares stay reachable.

### Settings sections

- **System:** Stack (`/settings/stack`, Instances / Components / Import tabs), VPN & watchdog (`/settings/vpn`:
  start/stop and watchdog config), Aliases (`/settings/aliases`).
- **Suite:** General, Backup, Password, API (`/settings/general` etc., the four
  cards of today's Settings page, one per section).
- **Run setup again**: a row at the bottom that opens the existing wizard
  (`/setup`). First-run behaviour stays as it is. *(Call made during review:)*
  `/setup` always renders full-screen like first run and sign-in (large
  logo, beams, no sidebar), with a close button back to Settings when it
  wasn't opened as first run.

### Home's health cards keep everything reachable

*(Call made during review.)* The cards are summaries, and tapping one opens a
sheet (phone) or dialog (desktop) holding everything the old page showed.
The **Instances** card ("2/2 online") opens the full per-instance details
from today's Instances page: status, uptime, features, subscription, tech
summary. The **VPN** card shows status plus **Reconnect**; start/stop and
watchdog live in Settings › VPN & watchdog, and the card links there. The
**Shared links** card opens Content › Shared links.

### The stack plan: "unsaved changes"

The plan (live comparison of saved config vs. running Docker state, with
**Apply (n)** and the job log) works like unsaved changes in any app:

- **Phone:** no more fourth "Plan" tab; Stack's tabs are Instances ·
  Components · Import. When the plan has changes, a slim glass bar floats
  just above the tab bar ("3 changes ready · Review"). Tapping it opens a
  bottom sheet with the comparison, Apply and the live log. The sheet stays
  open while the job runs and ends on a "Done" state once applied.
- **The bar shows in every Settings section**, not only Stack, since VPN and
  instance edits produce plan changes too. On the daily pages it stays
  hidden; the Settings dot covers those.
- **Desktop:** the side panel stays (visible while editing, resize handle
  kept), restyled as glass. With nothing pending it collapses to one
  "Everything matches" line.
- **Updates use the same path:** "Check for updates" feeds the plan.
- The plan is polled (at today's interval) only while a Settings page is
  open, not on the daily pages.

### Updates surface on the daily side

- When Stack reports pending updates, Home shows an **Update ready** card
  ("StreamShare x.y · n instances" + **Review**). It links to
  `/settings/stack` with the plan open.
- The Settings nav item (tab bar and sidebar) shows a dot badge for the same
  condition. Both read one shared "update available" source, so they never
  disagree.

### Old routes

Every old path redirects so bookmarks keep working: `/users` → `/activity`
(Live), `/history` → `/activity?tab=history`, `/leaderboard` →
`/activity?tab=top`, `/instances` → `/`, `/vod` → `/content`, `/shares` →
`/content?tab=shares`, `/aliases` → `/settings/aliases`, `/vpn` →
`/settings/vpn`, `/stack` → `/settings/stack`. Redirects keep any query
string. *(Call made during review:)* tab and panel state that should survive
a link lives in query params: `?tab=` for segmented controls (Activity,
Content, Stack) and `?plan=1` for Stack's plan panel. The Update card links
to `/settings/stack?plan=1`. `/settings` keeps working (the
section list; on desktop it opens on the first section).

### Gating

Today's gating rules carry over. Items that need instances (Activity, Content,
Aliases) are hidden when no instances are configured, and VPN is hidden
unless gluetun is enabled. One visibility predicate (today's `isNavItemVisible`) drives the
nav, the Settings list and Home's cards. Home's VPN card appears only when gluetun is
enabled.

## Navigation and layout

### Phone (below Tailwind `lg`)

- **Top bar:** logo mark plus the configurable site title on Home. Other tabs
  show their own name as a large title. Pages one level deeper (a Settings
  section) show a back chevron plus the section name. The bar is glass, and
  content scrolls under it.
- **Tab bar:** floating glass bar, bottom, four items: Home · Activity ·
  Content · Settings. The active item gets the accent colour and a small
  play-triangle notch beneath it. Respects the safe-area inset. The hamburger
  drawer goes away.
- **Settings:** the section list is a page; tapping a row pushes the section
  page.
- **Dialogs become bottom sheets:** `ConfirmDialog`, the new-share dialog and
  edit dialogs slide up from the bottom with a grab handle. Tap outside or
  Escape closes them. Swipe-down-to-dismiss is the builder's call (a few lines
  of pointer handling; skip it if it complicates things).
- **Segmented controls** for Activity, Content and Stack's tabs: an iOS-style
  pill with a sliding thumb.

### Desktop (`lg` and up)

- **Floating glass sidebar** with the logo mark and site title at the top, then
  Home · Activity · Content. Settings is pinned at the bottom, with the update
  dot. The collapse-to-icons toggle stays.
- **Settings** adds a second glass column with the grouped sections; the
  selected section's content sits to its right.
- **Home** is two columns: Now playing on the left; health and shared links
  stacked on the right.
- **Ctrl/⌘ + K** focuses Content search from anywhere (navigates to `/content`).
  Part 2 can upgrade this to an overlay.
- Dialogs stay centred (they are already fine on desktop), restyled as glass.

## Look

Reference mockup (phone light/dark, desktop light/dark, logo details):
[`assets/2026-12-10-ui-refresh-mockup.html`](assets/2026-12-10-ui-refresh-mockup.html).
Open it in a browser. Its composition (beam placement, loader, tab notch,
light/dark variants, desktop columns) is the target; exact values are the
builder's. Names in it are placeholders.

- **Background: "beams".** The logo's three converging stripes, scaled up and
  heavily blurred into soft green light beams. They meet in a blurred
  play-triangle glow near the right edge. One fixed layer behind everything,
  drifting very slowly (about 14 s, alternating); static under reduced motion.
  On a route change the meeting point glides to a new position (about 600 ms)
  behind the content. Animate only `transform` on an already-blurred layer
  (never animate the blur itself), so drift and glide stay cheap under the
  glass. That glide is the only branded motion.
- **Light:** pale mint gradient ground, beams in logo green (~50% opacity),
  white frosted glass.
- **Dark:** the logo's near-black green (`#0b1310`-ish gradient) as ground,
  dimmer beams, darker glass. Accents switch to the bright logo green
  (`#9bf89f`).
- **Glass** (`backdrop-filter: blur ~18px saturate 1.5`, translucent fill,
  1 px light edge) on: top bar, tab bar, sidebar, settings column, sheets,
  dialogs, and Home's cards. **Solid cards** for long or live-updating lists
  and tables (Activity, History, Stack tables, Content results), so scrolling
  stays smooth. Where `backdrop-filter` is unsupported, fall back to a more
  opaque fill.
- **Logo touches:**
  - Logo mark next to the title in the top bar and sidebar.
  - **Loader:** the three stripes draw in, meet, and the triangle pops. This
    replaces spinners and the `Skeleton` shimmer for whole-page loads. Inline
    skeletons for small cells may stay. *(Call made during review: no new
    pull-to-refresh gesture; polling stays and `RefreshButton` is restyled.)*
  - Play-triangle notch for the active tab. A small triangle before "now
    playing" durations.
  - **Sign-in and first run:** the full logo, large, with the beams behind it.
    The only place the logo appears big.
- **Type:** keep Inter (body) and Manrope (headings). Large Manrope titles on
  phone pages.
- **Shape:** larger radii on glass (18–24 px), pill buttons and segmented
  controls.

## Motion

- **View Transitions API**, following bolwerken's `transitions.ts`. Push
  (deeper) slides the new page in from the right; back slides it out. Switching
  tabs/sidebar items crossfades. About 250–300 ms, ease-out. Browsers without
  the API switch instantly.
- This needs the router moved from `<BrowserRouter>` to `createBrowserRouter` +
  `RouterProvider`, so links can opt into `viewTransition` and the direction is
  known before the transition starts.
- Sheets slide up (about 250 ms); dialogs keep the existing fade-scale-in.
- Reduced motion: crossfade only, no beam drift or glide.

## Left to the builder

- Exact colour values, blur amounts and radii, within the look above.
- How to structure the CSS (Tailwind utilities vs. a small set of component
  classes in `index.css`).
- Whether the beams are an inline SVG or CSS gradients, as long as the glide
  works.
- Component breakdown (`Sheet`, `Segmented`, `TabBar`, `SettingsNav`, …) and
  how pages are split.
- The order in which pages are migrated.
- Test approach for redirects and gating (unit tests in `web/test`, plus a
  Playwright pass over phone and desktop sizes).
