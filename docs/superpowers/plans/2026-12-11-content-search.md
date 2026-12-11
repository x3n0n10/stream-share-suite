# Content Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Content becomes one search over live channels, series and movies,
with Share on live results and Download on movies and episodes.

**Architecture:** This is a browser-only change on existing endpoints. Pure
helpers in `web/src/lib/contentSearch.js` do the grouping and sorting and are
node-tested. A small `useLatestSearch` hook owns debounce and stale-response
handling, extracted from `ChannelSearchInput`. The UI lives in
`web/src/pages/content/`.

**Tech Stack:** React 18, react-router 6, Tailwind 3, i18next, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-11-content-search-design.md`

## Global Constraints

- No new runtime dependencies and no server changes.
- Every new string goes in all five locales (`web/src/locales/{en,nl,de,fr,es}`).
- Reuse `Sheet`, `Segmented`, `Card`, `Button`, `LogoLoader` and `useTabParam`.
- Light and dark are both supported, reduced motion is respected, and phone
  means below `lg`. Inputs are 16 px on phones.
- Implementers stage changes but don't commit. The controller runs the
  simplify review and commits.
- Before reporting, load the built app with mocked API (Playwright) at 390
  and 1440 px and look at the result.

## Review Focus

1. **Typing fast:** an older response must never replace newer results.
   Tested in Task 1 (`useLatestSearch` sequence guard via its pure core).
2. **One instance failing** (a live or VOD error): the other results still
   show, plus a muted note naming the failed instance. Checked in Task 2's
   load check with one instance's live mock returning 500.
3. **Short query:** live needs 2 or more characters, VOD 3 or more. Below
   that, no request. Tested in Task 1 (`shouldSearch`).
4. **A series spread over several seasons with gaps or a missing season
   number:** season tabs are sorted, and episodes with no season go under
   "Season 0 / Specials". Tested in Task 1 (`groupVod`).
5. **Reload or Back keeps the query** (`?q=`). Checked in Task 2's load
   check.

---

### Task 1: Pure helpers and the latest-search hook

**Files:**
- Create: `web/src/lib/contentSearch.js`, `web/src/lib/useLatestSearch.js`
- Modify: `web/src/components/ChannelSearchInput.jsx` (use the hook)
- Test: `web/test/contentSearch.test.js`

**Interfaces:**
- `shouldSearch(query, min) => boolean`: true when the trimmed length is at
  least `min`.
- `groupVod(results) => { movies: Result[], series: Series[] }`. `Series` is
  `{ key, seriesTitle, instance_id, instance_name, seasons: [{ season: number, episodes: Result[] }], episodeCount }`.
  Grouping is by `instance_id` + (`SeriesTitle || Title`) for
  `StreamType === "series"`. Seasons are sorted ascending, and a missing
  season becomes 0. Episodes are sorted by `Episode`. Movies and series are
  sorted by title, then instance name. This replaces `groupResults` in
  `VodSearch.jsx`.
- `sortLive(rows) => rows`, where `rows` is
  `{ instance_id, instance_name, streamId, num, name }[]`, sorted by name,
  then instance name.
- `createSequence() => { next(): number, isCurrent(n): boolean }`: the pure
  core of the stale guard.
- `useLatestSearch(fn, { delay, min }) => { run(query), results, loading, error }`.
  It debounces by `delay` ms, skips queries shorter than `min`, and only the
  latest call's resolution sets state. It exposes
  `runNow(query)` for Enter.

- [ ] **Step 1:** Write tests:
```js
assert.equal(shouldSearch(" o ", 2), false); assert.equal(shouldSearch("of", 2), true);
const g = groupVod([
  { instance_id: "a", instance_name: "Instance A", StreamType: "series", SeriesTitle: "Show", Season: 2, Episode: 1, Title: "x" },
  { instance_id: "a", instance_name: "Instance A", StreamType: "series", SeriesTitle: "Show", Season: 1, Episode: 2, Title: "y" },
  { instance_id: "a", instance_name: "Instance A", StreamType: "series", SeriesTitle: "Show", Episode: 1, Title: "z" },
  { instance_id: "b", instance_name: "Instance B", StreamType: "series", SeriesTitle: "Show", Season: 1, Episode: 1, Title: "w" },
  { instance_id: "a", instance_name: "Instance A", StreamType: "movie", Title: "Film" },
]);
assert.equal(g.series.length, 2);                      // once per instance
assert.deepEqual(g.series[0].seasons.map((s) => s.season), [0, 1, 2]);
assert.equal(g.series[0].episodeCount, 3); assert.equal(g.movies.length, 1);
const s = createSequence(); const a = s.next(); const b = s.next();
assert.equal(s.isCurrent(a), false); assert.equal(s.isCurrent(b), true);
```
- [ ] **Step 2:** Run `cd web && node --test test/contentSearch.test.js` and
  confirm it fails.
- [ ] **Step 3:** Implement. `ChannelSearchInput` switches to
  `createSequence`/`useLatestSearch` with unchanged behaviour.
- [ ] **Step 4:** Run `npm test && npm run build` and confirm both pass.

### Task 2: The search page

**Files:**
- Create: `web/src/pages/content/ContentSearch.jsx`,
  `web/src/pages/content/VodActions.jsx` (moved out of `VodSearch.jsx`,
  unchanged behaviour)
- Modify: `web/src/pages/Content.jsx` (the Search tab renders
  `ContentSearch`). The Ctrl/⌘+K `focusSearch` handling moves into
  `ContentSearch`.
- Delete: `web/src/pages/content/VodSearch.jsx` once its pieces are moved.

**Interfaces:**
- Consumes: Task 1 helpers; `api.shareChannels(instanceId, q)` →
  `{ results: [{ streamId, num, name }] }`; `api.vodSearch(q)` →
  `{ results, errors }`; the instance list from the same source the Shared
  links tab uses; `useTabParam`.
- **Behaviour**, as in the spec's Layout and "When searches fire":
  - One input, kept in `?q=` with replace, and a clear (✕) button.
  - Live search: 250 ms debounce, min 2 characters, one `shareChannels`
    call per instance in parallel. Results merge in as each one arrives.
  - VOD search: 600 ms debounce, min 3 characters, plus `runNow` on Enter.
  - Groups: Live channels, then Series, then Movies. Each shows its first 5
    rows and a "Show all (N)" toggle. Empty groups are hidden. A group still
    loading shows a "Searching movies & series…" row with `LogoLoader`.
  - Every row shows the instance name.
  - A failed instance, live or VOD, gets a muted note naming it.
  - Before typing, show a hint. When nothing matches, show "No results for
    '…'".
  - A live row's **Share** button calls `onShare(instance, channel)`, which
    Task 3 wires up; until then it opens `NewShareDialog` with the instance.
  - A series row calls `onOpenSeries(series)`, which Task 3 wires up.
  - Movie rows use `VodActions` (Download).

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npm test && npm run build` and confirm both pass.
- [ ] **Step 3:** Load check at 390 and 1440 with mocks: two instances, live
  results on both, VOD with a movie and a two-season series, one instance's
  live call returning 500. Check that reload keeps `?q=`. Look at the
  screenshots.

### Task 3: Series sheet and Share with preset channel

**Files:**
- Create: `web/src/pages/content/SeriesSheet.jsx`
- Modify: `web/src/pages/content/NewShareDialog.jsx`,
  `web/src/pages/content/ContentSearch.jsx`

**Interfaces:**
- `<SeriesSheet series open onClose/>`: the `Sheet` is titled with the
  series title, with the instance name below it. Season tabs use
  `Segmented` when there are 4 or fewer seasons, otherwise a horizontally
  scrollable pill row. Season 0 is labelled "Specials". Each episode row
  shows "E02 · Episode title", the size if known, and `VodActions`
  (Download plus status).
- `NewShareDialog` gets an optional `channel` prop (`{ streamId, name }`).
  When it is given, the channel field is prefilled and locked (no search),
  so the user sets only the guest and the time window. Without it, the
  dialog behaves as today.
- In `ContentSearch`, `onShare` opens `NewShareDialog` with `instance` and
  `channel`, and `onOpenSeries` opens `SeriesSheet`.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npm test && npm run build` and confirm both pass.
- [ ] **Step 3:** Load check at 390 and 1440: open a series sheet (both
  seasons) and the share dialog from a live row (channel prefilled). Check
  that the Shared links tab's "New link" still lets you pick a channel.
