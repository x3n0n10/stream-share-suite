# UI Refresh Part 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restructure the web UI into Home · Activity · Content · Settings,
with phone-native navigation, View Transitions and the frosted "beams" look.

**Architecture:** Pure navigation rules live in `web/src/lib/nav.js`, which is
unit-tested. The router moves to `createBrowserRouter`, with `App` as the root
route rendering an `<Outlet/>`. A new `Shell` replaces `Layout`. Existing page
bodies are reused inside the new destinations: each page's content is
extracted from its `<Layout>` wrapper rather than rewritten.

**Tech Stack:** React 18, react-router-dom 6 (data router), Tailwind 3,
i18next, Vite. Tests: `node --test` in `web/test`.

**Spec:** `docs/superpowers/specs/2026-12-10-ui-refresh-design.md` (mockup:
`docs/superpowers/specs/assets/2026-12-10-ui-refresh-mockup.html`)

## Global Constraints

- No new runtime dependencies.
- Every user-facing string goes through i18next, with keys added to all five
  locales (`web/src/locales/{en,nl,de,fr,es}`). `npm test` in `web/` must pass
  (`locales.test.js`, `usedKeys.test.js`).
- The site title comes from `config.title` and is never hard-coded.
- `prefers-reduced-motion`: crossfade only, no beam drift or glide.
- Light and dark both first-class. The existing `useTheme` toggle stays.
- Phone layout is below Tailwind `lg`, desktop is `lg` and up.
- No private names, URLs or credentials in code, tests or commits. Use
  placeholders.
- Each commit runs `/simplify` first (the repo's commit hook enforces it).

## Review Focus

1. **Old bookmarks with query strings** (`/history?q=x`) must land on the new
   page with the query kept. Tested in Task 1 (`redirectTarget`).
2. **No instances configured:** Activity, Content and Aliases are hidden, Home
   still renders, and the setup redirect still fires. Tested in Task 1
   (`isVisible`). Checked by hand in Task 11.
3. **gluetun disabled:** no VPN card on Home and no VPN section in Settings.
   Tested in Task 1.
4. **Update check off, or `/api/stack/versions` failing:** no Update card or
   dot, and no error shown. Tested in Task 4 (`hasUpdates` on
   null/partial input).
5. **Browser without View Transitions (Firefox):** navigation still works and
   switches instantly. `navigate()` calls must not depend on
   `document.startViewTransition` existing. Checked by hand in Task 11.

---

### Task 1: Navigation model

**Files:**
- Create: `web/src/lib/nav.js`
- Test: `web/test/nav.test.js`

**Interfaces:**
- Produces:
  - `DESTINATIONS`: `[{ to, labelKey, icon, end?, requiresInstances? }]` for
    `/`, `/activity`, `/content`, `/settings`. `icon` is a name string such as
    `"home"`, mapped to `Icons.jsx` components by the Shell.
  - `SETTINGS_SECTIONS`: `[{ group: "system"|"suite", id, labelKey, requiresInstances?, requiresVpn? }]`
    with ids `stack, vpn, aliases, general, backup, password, api`, in that
    order.
  - `REDIRECTS`: `{ "/users": "/activity", "/history": "/activity?tab=history", "/leaderboard": "/activity?tab=top", "/instances": "/", "/vod": "/content", "/shares": "/content?tab=shares", "/aliases": "/settings/aliases", "/vpn": "/settings/vpn", "/stack": "/settings/stack" }`
  - `redirectTarget(pathname: string, search: string) => string`: merges the
    old search params into the target's.
  - `isVisible(item, { hasInstances: boolean, vpnAvailable: boolean }) => boolean`
  - `navDirection(fromPath: string, toPath: string, historyAction: "POP"|"PUSH"|"REPLACE") => "push"|"back"|"fade"|"pop"`:
    POP gives `pop`. Going to a deeper path under the same top segment
    (`/settings` → `/settings/vpn`) gives `push`, the reverse gives `back`,
    and anything else gives `fade`.

- [ ] **Step 1: Write failing tests**

```js
assert.equal(redirectTarget("/history", "?q=abc"), "/activity?tab=history&q=abc");
assert.equal(redirectTarget("/users", ""), "/activity");
assert.equal(isVisible({ requiresInstances: true }, { hasInstances: false, vpnAvailable: true }), false);
assert.equal(isVisible({ requiresVpn: true }, { hasInstances: true, vpnAvailable: false }), false);
assert.equal(navDirection("/settings", "/settings/vpn", "PUSH"), "push");
assert.equal(navDirection("/settings/vpn", "/settings", "PUSH"), "back");
assert.equal(navDirection("/", "/activity", "PUSH"), "fade");
assert.equal(navDirection("/settings/vpn", "/settings", "POP"), "pop");
assert.deepEqual(SETTINGS_SECTIONS.map((s) => s.id), ["stack","vpn","aliases","general","backup","password","api"]);
```

- [ ] **Step 2:** Run `cd web && node --test test/nav.test.js`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `nav.js` to the interfaces above.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Commit `feat(web): navigation model for the UI refresh`.

### Task 2: Data router, redirects and View Transitions

**Files:**
- Modify: `web/src/main.jsx`, `web/src/App.jsx`, `web/src/index.css`
- Create: `web/src/lib/transitions.js`
- Test: `web/test/transitions.test.js`

**Interfaces:**
- Consumes: `REDIRECTS`, `redirectTarget`, `navDirection` (Task 1).
- Produces: `installNavDirection(router, rootEl) => unsubscribe`, which sets
  `document.documentElement.dataset.nav`. Route tree: the root element is
  `<App/>`, which keeps its auth gating and renders `<Outlet/>` when signed
  in. Children are `/`, `/activity`, `/content`, `/settings` (with a
  `:section` child), `/setup`, plus one redirect route per `REDIRECTS` key.
  Each redirect route renders `<Navigate replace to={redirectTarget(...)}/>`.
  Until Tasks 6–10 land, the new paths render the old pages
  (`/activity` → `Users`, `/content` → `Vod`, `/settings/stack` → `Stack`,
  and so on) so nothing breaks in between.

- [ ] **Step 1:** Port bolwerken's test of `installNavDirection`: given a fake
  router whose subscriber gets `{ viewTransitionOpts: { currentLocation: { pathname: "/settings" }, nextLocation: { pathname: "/settings/vpn" } } }`
  with historyAction `PUSH`, `root.dataset.nav === "push"`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement `transitions.js`, following
  `bolwerken/web/src/transitions.ts`. Call it in `main.jsx` *before*
  rendering `<RouterProvider>`. Pass `viewTransition` on every `NavLink` and
  `navigate()` call the Shell makes.
- [ ] **Step 4:** CSS in `index.css`: `push`/`back` slide the root (280 ms,
  `cubic-bezier(.32,.72,0,1)`); `fade` crossfades (200 ms); `pop` has no
  animation. Give the tab bar, top bar and sidebar a `view-transition-name`
  so they don't slide. Reduced motion: fade only.
- [ ] **Step 5:** Run `npm test && npm run build`. Expected: pass. In
  `npm run dev`, every old path lands on the right page.
- [ ] **Step 6:** Commit `feat(web): data router with redirects and view transitions`.

### Task 3: Look: tokens, glass, beams, logo loader

**Files:**
- Modify: `web/src/index.css`, `web/tailwind.config.js`
- Create: `web/src/components/Beams.jsx`, `web/src/components/LogoLoader.jsx`, `web/src/components/LogoMark.jsx`

**Interfaces:**
- Produces:
  - CSS classes `.glass`, plus `.glass-strong` for chrome: translucent fill,
    `backdrop-filter: blur(18px) saturate(1.5)`, 1 px edge, and an opaque
    fallback under `@supports not (backdrop-filter: blur(1px))`.
  - `<Beams/>`: fixed full-screen inline SVG behind everything, built as in
    the mockup's A1. It reads `useLocation()` and translates the meeting
    point per top-level path (600 ms transform transition). It drifts 14 s
    alternate. Only `transform` is animated; the blur is static.
  - `<LogoMark className/>`: inline copy of `public/logo.svg`.
  - `<LogoLoader label/>`: three stripes draw in, the triangle pops (1.8 s
    loop), and `role="status"` carries the label.
- Colours: light ground is a mint gradient, dark ground `#0b1310`-ish. The
  accent in dark is `#9bf89f`. Values come from the mockup's `:root` blocks.

- [ ] **Step 1:** Implement. Mount `<Beams/>` once in the root route.
- [ ] **Step 2:** Run `npm run build`. Expected: pass. Check the beams in
  light and dark in `npm run dev`.
- [ ] **Step 3:** Commit `feat(web): frosted beams look and logo loader`.

### Task 4: Shell: phone tab bar, top bar, desktop sidebar, update dot

**Files:**
- Create: `web/src/components/Shell.jsx`, `web/src/lib/hasUpdates.js`, `web/src/lib/updates.jsx`
- Modify: `web/src/components/Icons.jsx` (add `IconActivity`, `IconContent` if missing)
- Delete: `web/src/components/Layout.jsx`, after every page has moved to `Shell` in Tasks 6–10. Until then `Layout` re-exports `Shell`.
- Test: `web/test/updates.test.js`

**Interfaces:**
- Consumes: `DESTINATIONS`, `isVisible` (Task 1), `LogoMark` (Task 3), `api.stackVersions`.
- Produces:
  - `hasUpdates(versions) => boolean`: true when `versions.suite.latest`, or
    any `versions.components[].latest`, is non-null. False for null or
    partial input.
  - `UpdatesProvider` (mounted once in the root route, next to `<Beams/>`)
    plus `useUpdates() => { available: boolean, versions }`. It polls
    `api.stackVersions` once via the existing `usePolling`, at
    `config.pollIntervalMs`, so route changes don't restart it. Errors read
    as `available: false`. `VersionBlock` reads the same context instead of
    fetching on its own.
  - `<Shell title? back? actions? children/>`:
    - **Phone:** a glass top bar showing `LogoMark` plus `config.title` on
      `/`, otherwise `title`. When `back` (a path) is set, it shows a chevron
      and the title. Below it, a floating glass tab bar with the four
      destinations; the active one gets the accent colour and a triangle
      notch. Settings gets a dot when `available`. Safe-area padding.
    - **Desktop:** a floating glass sidebar with the logo, title,
      destinations and the collapse toggle (keep the
      `layout.sidebarCollapsed` key), with Settings pinned to the bottom with
      the dot.
    - Keep from `Layout`: the theme toggle, language picker, sign out with
      confirm, the active-streams badge on Home, and `VersionBlock` (in the
      desktop sidebar footer).

- [ ] **Step 1:** Tests in `updates.test.js` import `hasUpdates` from a
  plain `web/src/lib/hasUpdates.js` (no JSX, so node can load it):
  `hasUpdates(null) === false`,
  `hasUpdates({ suite: { latest: null }, components: [] }) === false`,
  `hasUpdates({ suite: { latest: "2.1" }, components: [] }) === true`,
  `hasUpdates({ suite: {}, components: [{ latest: "x" }] }) === true`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement `hasUpdates.js`, `updates.jsx` and `Shell.jsx`.
  Point `Layout.jsx` at `Shell`.
- [ ] **Step 4:** Run `npm test && npm run build`. Expected: pass.
- [ ] **Step 5:** Commit `feat(web): native shell with tab bar, sidebar and update dot`.

### Task 5: Shared components: Sheet, Segmented, restyle

**Files:**
- Create: `web/src/components/Sheet.jsx`, `web/src/components/Segmented.jsx`
- Modify: `web/src/components/common.jsx`

**Interfaces:**
- Produces:
  - `<Sheet open onClose title children/>`: below `lg` it is a bottom sheet
    with a grab handle, sliding up in 250 ms. At `lg` and up it is a centred
    glass dialog. Built on native `<dialog>` + `showModal()`, which gives
    the focus trap and Escape for free. A backdrop click closes it.
    `useDelayedUnmount` handles the exit animation.
  - `<Segmented value onChange options={[{ id, label }]}/>`: pill with a
    sliding thumb.
  - `useTabParam(defaultId) => [id, setId]`: reads and writes `?tab=` with
    `replace`, keeping the other params.
  - `ConfirmDialog` renders through `Sheet`. `Card` gets a `glass` prop
    (default false, so solid). `Button` becomes pill-shaped. `Skeleton` stays
    for small cells. A full-page loading state uses `LogoLoader`.
    `RefreshButton` is restyled.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npm test && npm run build`. Expected: pass.
- [ ] **Step 3:** Commit `feat(web): sheet, segmented control, restyled common components`.

### Task 6: Home

**Files:**
- Create: `web/src/pages/Home.jsx` (from `Overview.jsx`), `web/src/pages/home/InstancesSheet.jsx` (body of `Instances.jsx`)
- Delete: `web/src/pages/Overview.jsx`, `web/src/pages/Instances.jsx`

**Interfaces:**
- Consumes: `Shell`, `Sheet`, `Card glass`, `useUpdates`, `isVisible`,
  `api.overview`, `api.gluetunStatus`, `api.gluetunReconnect`, `api.shares`.
- Builds:
  - **Update card** (when `available`) with a **Review** link to
    `/settings/stack?plan=1`.
  - **Now playing**, as on Overview today.
  - **Instances card** ("n/m online"). Tap opens `InstancesSheet` with
    everything `Instances.jsx` showed.
  - **VPN card**, only when `config.gluetun.enabled`: status plus a
    Reconnect button, reusing Vpn.jsx's confirm and job flow, and a link to
    `/settings/vpn`.
  - **Shared links card**: count of active shares across instances, linking
    to `/content?tab=shares`.
- Desktop: two columns (Now playing left; the stacked cards right).

- [ ] **Step 1:** Implement and route `/` to `Home`.
- [ ] **Step 2:** Run `npm test && npm run build`. Expected: pass.
- [ ] **Step 3:** Commit `feat(web): Home merges Overview, Instances and VPN status`.

### Task 7: Activity

**Files:**
- Create: `web/src/pages/Activity.jsx`
- Modify: `Users.jsx`, `History.jsx`, `Leaderboard.jsx`. Each exports its
  body as a component with no `Layout` (`UsersPanel`, `HistoryPanel`,
  `LeaderboardPanel`). Move the files to `web/src/pages/activity/`.

**Interfaces:** `Activity` = `Shell` + `Segmented` (`live` | `history` |
`top`) via `useTabParam("live")`, rendering the matching panel. Each panel
keeps its own polling and search; the `?q=` param survives.

- [ ] **Step 1:** Implement and route `/activity`.
- [ ] **Step 2:** Run `npm test && npm run build`. Expected: pass.
- [ ] **Step 3:** Commit `feat(web): Activity page with Live, History and Top`.

### Task 8: Content

**Files:**
- Create: `web/src/pages/Content.jsx`
- Modify: move `Vod.jsx` to `content/VodSearch.jsx` and `ShareLinks.jsx` to
  `content/SharedLinks.jsx`, as Layout-free panels.

**Interfaces:** `Shell` + `Segmented` (`search` | `shares`) via
`useTabParam("search")`. `NewShareDialog` renders through `Sheet`. Ctrl/⌘+K
anywhere navigates to `/content` and focuses the search input; register it
in `Shell` and skip it while typing in an input.

- [ ] **Step 1:** Implement and route `/content`.
- [ ] **Step 2:** Run `npm test && npm run build`. Expected: pass.
- [ ] **Step 3:** Commit `feat(web): Content page with search and shared links`.

### Task 9: Settings area and full-screen setup

**Files:**
- Create: `web/src/pages/settings/SettingsLayout.jsx`,
  `settings/General.jsx`, `Backup.jsx`, `Password.jsx`, `Api.jsx` (one per
  card of today's `Settings.jsx`), `settings/VpnSettings.jsx` (start/stop
  plus watchdog from `Vpn.jsx`), `settings/AliasesSettings.jsx` (from
  `Aliases.jsx`)
- Delete: `Settings.jsx`, `Vpn.jsx`, `Aliases.jsx`
- Modify: `Setup.jsx`

**Interfaces:**
- Consumes: `SETTINGS_SECTIONS`, `isVisible`, `navDirection` (push/back).
- `/settings` on phone is a grouped list (System, Suite, then "Run setup
  again"). Tapping a row pushes `/settings/:section`, whose Shell has
  `back="/settings"`. On desktop, `/settings` redirects to the first visible
  section, and a second glass column lists the sections next to the content.
  An unknown `:section` redirects to `/settings`.
- `/setup` renders outside the Shell: full-screen, beams, a large
  `LogoMark`. When not opened as first run, it shows a close button to
  `/settings`.
- `onConfigChanged` (today passed to `Settings`) moves to `General`.

- [ ] **Step 1:** Implement and route.
- [ ] **Step 2:** Run `npm test && npm run build`. Expected: pass.
- [ ] **Step 3:** Commit `feat(web): Settings area with sections and full-screen setup`.

### Task 10: Stack in Settings with the plan as unsaved changes

**Files:**
- Create: `web/src/pages/settings/PlanContext.jsx`, `settings/PlanBar.jsx`
- Modify: `Stack.jsx` (move to `settings/StackSettings.jsx`), `stack/PlanPanel.jsx`, `SettingsLayout.jsx`

**Interfaces:**
- `PlanProvider`, mounted in `SettingsLayout`, so the plan is only polled
  while Settings is open. It owns today's `Stack.jsx` plan state:
  `refreshPlan`, `plan`, `planError`, `job`, `busy`, `runJob`, `apply`,
  `confirmRemoveOrphan`. Exposed via `usePlan()`.
- **Phone:** `PlanBar` floats above the tab bar in every Settings section
  when `plan.summary.changes > 0` ("{{count}} changes ready · Review").
  Tapping it opens a `Sheet` holding `PlanPanel`. The sheet stays open
  during the job and shows a done state after.
- **Desktop:** in Stack, the side panel stays, with its resize handle and
  `SPLIT_STORAGE_KEY`. With 0 changes it collapses to one "Everything
  matches" line.
- Stack's tabs (`instances` | `components` | `import`) use
  `useTabParam("instances")`. The mobile "plan" tab is removed. `?plan=1`
  opens the sheet (phone) or scrolls to and highlights the panel (desktop),
  then drops the param.

- [ ] **Step 1:** Implement and route `/settings/stack`.
- [ ] **Step 2:** Run `npm test && npm run build`. Expected: pass.
- [ ] **Step 3:** Commit `feat(web): stack plan as unsaved-changes bar and sheet`.

### Task 11: Sign-in, locales, cleanup, visual check

**Files:**
- Modify: `web/src/pages/SignIn.jsx` (large `LogoMark` over the beams),
  locale files (drop unused keys, add new ones in all five)
- Delete: `Layout.jsx` and any now-unused components

- [ ] **Step 1:** Run `npm test`. Expected: pass, with no unused or missing
  keys.
- [ ] **Step 2:** Run `npm run build`. Then take Playwright screenshots
  (phone 390×844 and desktop 1440×900, light and dark) of `/`, `/activity`,
  `/content`, `/settings`, `/settings/stack` and sign-in, against `vite
  preview` with the API stubbed via `page.route`. Check Review Focus items
  2, 3 and 5 by hand (no instances, gluetun off, Firefox).
- [ ] **Step 3:** Commit `feat(web): sign-in restyle and cleanup`.
