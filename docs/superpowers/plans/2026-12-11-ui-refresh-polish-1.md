# UI Refresh Polish Round 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Apply the owner's first feedback round on the UI refresh: a calmer,
more readable look; a clean phone top bar; fixed zoom-on-focus; and
reordered Home and Activity pages.

**Architecture:** These are changes to existing components from the part 1
plan (`docs/superpowers/plans/2026-12-10-ui-refresh.md`). No new routes,
except a new Settings section, `appearance`.

**Tech Stack:** React 18, react-router 6, Tailwind 3, i18next. Tests use
`node --test` in `web/test`.

**Spec:** `docs/superpowers/specs/2026-12-10-ui-refresh-design.md` (owner
feedback, 2026-12-11, recorded below). Reference for the target polish level:
`/home/user/claude/bolwerken/web/src/index.css` (tokens `--card-shadow`,
`--glass-line`, `--glass-hi`, `.card`, `.group`, `.glass`).

## Owner feedback (2026-12-11)

1. Not yet as polished as bolwerken.
2. Text that sits outside the glass boxes is hard to read.
3. On phone, every control in the top bar goes, moved into Settings.
4. The top bar changes height slightly between pages.
5. Pages zoom in when an input is focused.
6. Home: Now playing at the top (below the Update card), the other cards
   underneath it. Now-playing rows are too wide on phone; show all the
   info at once.
7. Activity: History first, then Users (Live), then Leaderboard (Top).
8. Settings: the stack plan must be openable by hand on phone. The VPN
   (gluetun) and Caddy cards collapse when they are switched off.

## Global Constraints

- No new runtime dependencies.
- Every new string goes in all five locales (`web/src/locales/{en,nl,de,fr,es}`).
- `npm test` and `npm run build` must pass.
- Light and dark stay first-class. `prefers-reduced-motion` is respected.
- Phone means below Tailwind `lg`.
- Implementers stage changes but don't commit. The controller runs the
  simplify review and commits.

## Review Focus

1. Long titles or names in the compact now-playing rows must truncate, not
   overflow. Test at 320 px wide.
2. A theme or language change made in Settings › Appearance must persist and
   apply immediately, and the desktop sidebar controls must keep working.
3. Old links `/users` and `/history` must still land on the right Activity
   segment now that History is the default. Tested in Task 4 via nav.test.js.

---

### Task 1: Calm look and readability

**Files:** `web/src/index.css`, `web/src/components/Beams.jsx`,
`web/src/components/common.jsx` (Card)

- The beams appear only in the top part of the viewport: a fixed layer
  that fades to the plain ground about 45 vh down, done with a CSS mask or
  gradient overlay. The ground below stays calm.
- Card by default is almost opaque, in the bolwerken style: a `--card`
  token at about 92–95 % opacity, `--card-shadow`, a 1 px `--glass-line`
  border and an inset `--glass-hi` top highlight. The `glass` prop stays
  for chrome-like cards, but Home's cards use the default.
- Glass (backdrop blur) is kept on the tab bar, top bar, sidebar, settings
  column and sheets only.
- Muted text on the page ground (section headings, "Updated now", poll
  status) uses a token with at least 4.5:1 contrast against the ground, in
  both themes.
- On phone, inputs, selects and textareas use `font-size: 16px` to stop
  iOS from zooming on focus, via a base-layer rule in `index.css`. Desktop
  sizes stay as they are.

- [ ] Implement.
- [ ] Run `npm test && npm run build` and confirm both pass.

### Task 2: Phone top bar and Appearance section

**Files:** `web/src/components/Shell.jsx`, `web/src/lib/nav.js` (+ test),
new `web/src/pages/settings/Appearance.jsx`,
`web/src/pages/settings/SettingsLayout.jsx`, locales

- Phone top bar: the logo (Home only) and title, at a fixed height
  (`h-14` plus the safe-area top) on every page. Text truncates, and the
  back chevron keeps the same height. No refresh button, theme toggle,
  language picker or sign-out on phone. Desktop sidebar and header are
  unchanged.
- `SETTINGS_SECTIONS` gets `{ group: "suite", id: "appearance", labelKey: "settings.sections.appearance" }`
  as the first entry of the suite group. It holds a theme choice (Light /
  Dark, using `Segmented`, wired to the existing theme context) and the
  `LanguagePicker`.
- The phone Settings list gets a **Sign out** row at the bottom, below
  "Run setup again". It uses the existing confirm dialog and logout flow,
  moved out of Shell into a shared hook or component that both use.
- Update the nav.test.js section-id assertion to include `appearance`.

- [ ] Implement.
- [ ] Run `npm test && npm run build` and confirm both pass.

### Task 3: Home order and compact now-playing rows

**Files:** `web/src/pages/Home.jsx`

- Order on every width: Update card (when shown), then Now playing, then
  the Instances, VPN and Shared links cards. On desktop the cards sit in a
  responsive grid below Now playing (three across at `lg`).
- Below `lg`, Now playing renders as a list, not a table. Each stream is
  two lines:
  - line 1: the title (truncated) and the duration on the right;
  - line 2: instance · type, then the viewer chips (wrapping).

  Nothing is hidden. At `lg` and up the existing table stays.

- [ ] Implement.
- [ ] Run `npm test && npm run build` and confirm both pass.

### Task 4: Activity order, plan button, collapsing VPN/Caddy cards

**Files:** `web/src/pages/Activity.jsx`, `web/src/lib/nav.js` (+ nav.test.js),
`web/src/pages/settings/StackSettings.jsx`, `web/src/pages/stack/GluetunCard.jsx`,
`web/src/pages/stack/CaddyCard.jsx`, locales if needed

- Activity TABS order is `history`, `live`, `top`, with `history` as the
  default. REDIRECTS: `/users` → `/activity?tab=live`, `/history` →
  `/activity`. Update the tests.
- StackSettings on phone: a **Plan** button in its Toolbar (label key
  `stack.plan.title` or similar) that always opens the plan sheet through
  `usePlan().openPlan()`, even with 0 changes. With 0 changes the sheet
  shows the "Everything matches" state.
- GluetunCard and CaddyCard: when the component is switched off, the card
  collapses to one row (name, Off badge, on/off toggle). When it is on,
  the full card shows. Switching on expands it immediately.

- [ ] Implement.
- [ ] Run `npm test && npm run build` and confirm both pass.
