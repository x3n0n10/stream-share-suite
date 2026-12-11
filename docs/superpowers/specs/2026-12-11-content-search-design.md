# UI refresh, part 2: Content search

## Why

Part 1 put VOD search and Shared links under a Content tab, unchanged. Part
2 turns Content into the one place to find anything watchable. You type once
and see matching live channels, series and movies from every instance. From
a result you act directly: share a live channel, download a movie or an
episode. It should feel like the search in any streaming app.

Part 3 (VOD share links) is separate and needs a StreamShare change. Part 2
must not wait for it.

## Goals

- One search box over live channels, series and movies, across all instances.
- Live results appear as soon as they are known. Slow movie/series results
  follow without blocking them.
- Series are grouped. Tapping one opens its seasons and episodes.
- Actions on results: **Share** for live channels (the existing share-link
  flow) and **Download** for movies and episodes (the existing download flow).
- A result shows **once per instance**, labelled with the instance name.

## Non-goals

- Browsing by category or group.
- Share links for movies or episodes (that is part 3).
- Server changes. Part 2 uses only existing Suite and StreamShare endpoints.
- Merging the same title across instances into one row.

## Anti-goals

- Firing a provider request on every keystroke.
- A results page where a series name buries everything else under hundreds
  of episode rows.
- Losing anything the current VOD search page can do: download, file size,
  status, errors per instance.

## What exists today

- **Live channel search:** `GET /api/instances/:id/shares/channels?q=`
  (Suite) proxies the instance's own local channel list. It is fast and
  returns `{ streamId, num, name }` per channel. There is one request per
  instance.
- **Movie/series search:** `GET /api/vod/search?q=` (Suite) fans out to every
  instance, which asks its IPTV provider live. It is slow and has its own
  longer timeout (`vodSearchTimeoutMs`). It returns
  `{ query, results[], errors[] }`. Each result carries `instance_id`,
  `instance_name`, `Title`, a type (movie or episode), stream id, and for
  episodes `SeriesTitle`, `Season`, `Episode` and `EpisodeTitle`, plus a
  cached size where one is known.
  - StreamShare matches series **by series name**, then fetches each matching
    series' **full** episode list. It looks up at most 40 series per search
    (the closest names), so a series that matches comes back complete.
- **Download:** `api.vodDownload(instanceId, streamId, title, type)`, used by
  today's `content/VodSearch.jsx`.
- **Share:** the `NewShareDialog` sheet with `api.createShare`. Today you pick
  the channel inside the dialog.
- Content today is `Content.jsx` with a segmented control (`search` |
  `shares`). The shortcut Ctrl/⌘+K focuses the search through router state
  `focusSearch`.

## Approaches

- **A. Use the existing endpoints and group in the browser (picked).** The
  page fires the live search (per instance) and the VOD search in parallel.
  Live results render first. Series grouping uses the episode fields. There
  are no server changes. Trade-off: movies and series appear only once the
  slowest instance has answered, because `/api/vod/search` returns
  everything at once.
- **B. A new streaming search endpoint in the Suite server.** Results arrive
  per instance as each answers. This feels best with one very slow provider,
  but it means new server code and a streaming protocol. It can be added
  later without changing the page.

The owner picked A.

## Design

### Layout

```
┌ Content ───────────────────────────────────┐
│ [ Search | Shared links ]                   │
│ 🔍 office                              ✕   │
│ LIVE CHANNELS                               │
│  Channel X Office TV   Instance A  Share ›  │
│  Channel X Office TV   Instance B  Share ›  │
│ SERIES                                      │
│  The Office (US) · 9 seasons  Instance A  › │  → sheet
│ MOVIES                                      │
│  Office Space          Instance B  Download │
│  ⋯ Searching movies & series…               │
└─────────────────────────────────────────────┘
```

- The segmented control stays as it is (`Search` | `Shared links`).
- One search input at the top, with a clear (✕) button. On phones it is 16 px.
- Three groups, in this order: **Live channels**, **Series**, **Movies**.
  - Each shows its first 5 results and a "Show all (N)" toggle.
  - A group with no results is hidden.
  - A group whose search is still running shows a single
    "Searching movies & series…" row with the logo loader.
- **Once per instance:** every row shows its instance name. Rows are not
  merged across instances. Within a group, sort by title, then by instance.
- **Empty states:** before typing, a short hint explains what the search
  covers. When nothing matches, show "No results for '…'". When an instance
  fails (from `errors[]`), show a small muted note naming that instance; the
  other instances' results still show. A live-search failure for one
  instance shows the same note. Live search covers the same instance list
  the Shared links tab uses.

### When searches fire

- **Live:** after typing pauses (about 250 ms) and the query is at least 2
  characters. One request per instance runs in parallel, and results render
  as each one arrives.
- **Movies and series:** after typing pauses (about 600 ms), or immediately on
  Enter, for queries of at least 3 characters.
- A newer query aborts older requests where the API helper accepts an abort
  signal, and otherwise ignores their responses, so stale results never
  overwrite fresh ones. Reuse the debounce and stale-response guard already
  in `components/ChannelSearchInput.jsx` rather than writing a second one.
- The query is kept in the URL (`/content?q=office`), so Back and reload keep
  the results. Ctrl/⌘+K still focuses the input.

### Series grouping

- Episode results are grouped by `(instance_id, SeriesTitle)`. A row shows the
  series title, "N seasons · M episodes" and the instance name.
- Tapping a row opens a `Sheet` titled with the series name and instance. It
  has season tabs (a `Segmented` control, or a scrollable row when there are
  many seasons) and the episode list for the selected season:
  - "E02 · Episode title", with the size if known;
  - a **Download** button, and the same status/progress feedback today's
    VOD search shows.
- Movies stay flat rows with **Download**.

### Share a live channel

- **Share** opens the existing `NewShareDialog` with the instance and channel
  already filled in, so the user only sets the guest and time window.
  `NewShareDialog` gets props for the preset instance and channel. Opened
  without them, it behaves as today (the Shared links tab still uses it that
  way).

### What goes away

- `content/VodSearch.jsx` is replaced by the new search. Its download and
  status logic is reused, not rewritten.

## Constraints

- No new runtime dependencies and no server changes.
- Every string goes in all five locales.
- Reuse the shared UI: `Sheet`, `Segmented`, `Card`, `Button`, `LogoLoader`
  and `useTabParam`.
- Respect light/dark and reduced motion. Phone means below `lg`.

## Left to the builder

- Exact debounce values within the ranges above.
- Component split (`SearchResults`, `ResultGroup`, `SeriesSheet` and so on)
  and where the grouping helper lives. The grouping and the "which response
  is current" logic are pure functions with node tests.
- How season tabs scroll when a series has many seasons.
- Desktop layout width: the groups can sit in one column; a wide screen does
  not need columns.
