# UI Refresh Polish Round 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Apply the owner's second feedback round.

**Spec:** `docs/superpowers/specs/2026-12-10-ui-refresh-design.md`. Round 1 is in
`docs/superpowers/plans/2026-12-11-ui-refresh-polish-1.md`.

## Owner feedback (2026-12-11, round 2)

1. Every page has the logo at the top left, like Home.
2. Home: on desktop, the header shows the page title "Home". Only on phone
   does Home show the Suite's title. Now-playing entries feel cramped, and
   stream details are cut off with "…". Wrapping onto several lines is fine.
3. Settings: the stack plan is missing on desktop, or only shows when there
   is something to do. Add a Plan button on desktop like the phone has. The
   Plan button's current position is odd.
4. Activity: the time-range picker, date format switch and refresh button
   sit awkwardly. Centre them on phone; desktop is fine. Tables are fine on
   desktop but don't fit on phone, so they need a phone-friendly view.

## Global Constraints

- No new runtime dependencies. Every new string goes in all five locales.
- `npm test` and `npm run build` must pass.
- Light and dark are both supported, and phone means below `lg`.
- Implementers stage changes but don't commit. The controller runs the
  simplify review and commits.
- Before reporting, load the built app with mocked API (Playwright, as in
  round 1) at 390 and 1440 px and confirm there are no page errors.

---

### Task 1: Logo everywhere, Home title, roomier now-playing rows

**Files:** `web/src/components/Shell.jsx`, `web/src/pages/Home.jsx`

- **Phone top bar:** the `LogoMark` sits at the top left on every page.
  Pages with `back` show the chevron, then the logo, then the title.
- **Desktop header:** the logo sits before the title on every page. The
  title is the page's own title, so it reads "Home" on `/`. The Suite title
  (`config.title`) replaces the page title only on phone at `/`.
- **Phone now-playing rows:**
  - more vertical padding (about `py-3`) and gap;
  - the title may wrap to two lines (`line-clamp-2`), and the EPG suffix
    goes on its own line or stays visible;
  - tech details and instance/type wrap instead of truncating;
  - viewer chips wrap.

  Nothing is cut off with "…" except the 2-line title clamp.

- [ ] Implement.
- [ ] Run `npm test && npm run build` and load-check the app.

### Task 2: Plan button on every width, in a sensible place

**Files:** `web/src/pages/settings/StackSettings.jsx`,
`web/src/pages/settings/PlanBar.jsx`, `web/src/pages/stack/PlanPanel.jsx` if needed

- A **Plan** button shows on all widths, placed at the right end of the
  row that holds Stack's segmented tabs (Instances · Components · Import),
  on the same line. On narrow phones it wraps under the tabs, right-aligned.
  When there are changes it shows the count as a badge: "Plan · 3".
- Tapping it opens the plan in the `Sheet`, which is a bottom sheet on phone
  and a centred dialog on desktop. Currently the sheet only renders on
  phone (`open={sheetOpen && !desktop}`), so make it render on desktop too.
- The desktop side panel stays when there are changes. With 0 changes the
  "Everything matches" line goes away, because the button covers it.
- `?plan=1` opens the sheet or dialog on both widths.
- Remove the old Toolbar placement of the Plan button.

- [ ] Implement.
- [ ] Run `npm test && npm run build` and load-check `/settings/stack` at
  390 and 1440, with 0 changes and with changes.

### Task 3: Activity toolbar and phone-friendly lists

**Files:** `web/src/components/common.jsx` (Toolbar),
`web/src/pages/activity/HistoryPanel.jsx`, `UsersPanel.jsx`, `LeaderboardPanel.jsx`

- **Toolbar:** centred below `lg` (`justify-center lg:justify-end`), and
  wraps nicely.
- **Phone lists:** below `lg`, each panel renders a compact list instead of
  its table, choosing between them with `useDesktop()`. Every row shows all
  the fields its table row shows, wrapping as needed, in the style of the
  Home now-playing phone rows (title line plus muted meta lines plus chips).
  - **History:** title, then user · instance · type, then when and duration.
  - **Live (Users):** user, then status and current stream, then instance,
    IP and since.
  - **Top (Leaderboard):** rank and name, then the value.

  Keep the existing data, sorting and search. Put shared row bits in one
  place where it helps.

- [ ] Implement.
- [ ] Run `npm test && npm run build` and load-check `/activity` (all three
  tabs) at 320, 390 and 1440 with mocked data.
