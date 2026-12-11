# UI refresh, part 3: VOD share links

## Why

Live channels can be shared through a share link: guest name, optional
start, end time, device limit, listed under Content › Shared links,
revocable. Movies and episodes only have the "Copy URL" temporary download
link: always valid for 24 hours, not listed, not revocable, and viewers show
up as the creator.

The owner wants VOD shares **aligned with live shares**, so they are the same
thing from the user's point of view and easy to explain: one kind of link,
one list, one set of rules.

## Goals

- Share links get a **type**: `live` (as today) or `vod` (movie or episode).
- A VOD share supports everything a live share has: optional guest name,
  optional start (default now), end time, the device limit, listing,
  revoking, and viewers shown as "<creator> (share: <guest>)" in /status and
  history.
- Opening a VOD share's link plays the file in a player or browser, with
  seeking (HTTP Range). An IPTV player can open the `.m3u` playlist just as it
  can for live.
- In the Suite, movies and episodes get a **Share** button that opens the same
  share sheet as live, with quick end-time choices: **1 hour · 1 day ·
  1 week**.
- **Shared links** lists both types. Each row shows its type (live, movie or
  episode), and Revoke works for both.
- While in that StreamShare code, stop provider fields that are missing from
  reaching clients as the literal text `"<nil>"`.

## Non-goals

- Changing live share behaviour, apart from the shared 30-day maximum below.
- Removing today's `/download/<token>` temporary links. They stay, because the
  Discord bot and the Download flow use them.
- Category or bulk sharing (a whole season in one link).

## Anti-goals

- Two parallel systems with different rules for live and VOD.
- A VOD share taking the provider connection from the household. VOD shares
  use the same provider priority class as live shares.
- A link that can be valid indefinitely. The end time is required and capped.

## Approaches

- **A. One share model with a type (picked).** Extend StreamShare's existing
  live shares with a `kind` and the VOD fields, and reuse their storage, API,
  list, revoke, identity and device-limit logic. The VOD share stream reuses
  the serving path of `/download/<token>`: local cache first, then a range
  proxy to the provider that also fills the cache.
- **B. Keep download links separate, and add listing and revoking to them.**
  Less change to the share logic, but two systems. Download links have no
  guest, start time, device limit or guest identity, so the alignment would
  only be cosmetic.

The owner picked A: "easiest to explain because they're the same from that
point on."

## What exists today (StreamShare)

- `types.LiveShare {Token, StreamID, Title, CreatedBy, Guest, StartsAt, EndsAt, RevokedAt, CreatedAt}`,
  stored in the `live_shares` table (Postgres).
- API: `POST /api/shares {username, guest?, stream_id, starts_at?, ends_at}`,
  `GET /api/shares`, `DELETE /api/shares/:token`, and
  `GET /api/shares/channels?q=`.
- Public routes: `GET /share/:token` returns an `.m3u` with one entry
  pointing at `/share/:token/live.ts`, and `GET /share/:token/live.ts` is the
  stream. Both check the window, revocation, `shareMaxDevices = 3` and
  provider-slot priority (`provider.Share`). Viewers get the identity
  `share:<token prefix>`.
- `GET /download/:token` (`handleTemporaryLink`) serves VOD from the local
  cache (`serveLocalFileRange`) or proxies the provider while caching.
- The Discord bot creates live shares through the same code.

## Design

### StreamShare

**Data**
- `live_shares` gets three new columns, added with the existing
  `ALTER TABLE … ADD COLUMN IF NOT EXISTS` pattern so existing rows keep
  working:
  - `kind TEXT NOT NULL DEFAULT 'live'`, either `live` or `vod`;
  - `vod_type TEXT NOT NULL DEFAULT ''`, either `movie` or `series` (the
    episode kind StreamShare already uses);
  - `ext TEXT NOT NULL DEFAULT ''`, the container extension looked up from the
    catalog at creation time, used for the provider URL and the filename.
- The table keeps its name (renaming it is churn). `types.LiveShare` gets
  `Kind`, `VodType` and `Ext`.

**API**
- `POST /api/shares` accepts an optional `kind` (default `live`). With
  `kind: "vod"` it also takes `vod_type` and `title`, and `stream_id` is the
  VOD stream id. Validation is the same as for live, with two additions:
  `ends_at` is required and at most **30 days** after the start. *(Owner's
  decision:)* one rule for both kinds, so the live cap
  (`shareMaxWindow`, 24 h today) also becomes 30 days. `vod_type` must be
  `movie` or `series`.
- **Server-side lookup** *(call)*: for `kind: "vod"` the client sends only
  `stream_id` and `vod_type`. StreamShare looks up the real title and
  extension in its own catalog, rejects unknown ids, and applies the VOD and
  series catalog filter (403), the same way live checks its catalog.
  Client-sent `title`/`ext` are ignored.
- `GET /api/shares` returns the new fields.
- Revoke is unchanged.

**Public routes**
- `GET /share/:token`:
  - live: as today;
  - vod: an `.m3u` with one entry, titled with the VOD title, pointing at
    `/share/:token/vod`.
- `GET /share/:token/vod` (new, fixed path) *(call)*. The extension only
  appears in the `Content-Disposition` filename, so nothing client-controlled
  reaches the URL. The route runs the same window, revocation and identity
  checks as `live.ts` (one shared check helper used by both routes; the VOD
  `.m3u` reuses the live playlist builder), then serves the file through a serving function
  extracted from `handleTemporaryLink` and shared by both routes:
  - local cache first, otherwise a range proxy that fills the cache, the same
    "always cache" policy *(call)*;
  - `inline` vs `attachment` is a parameter: share = `inline`, download =
    `attachment` *(call)*;
  - Range requests work.
- **Device limit** *(call)*: a device is one client IP per share. Concurrent
  Range connections from the same IP count once, so `shareMaxDevices = 3`
  means three distinct addresses.
- **Provider slot** *(call)*: while proxying from the provider, a VOD share
  holds a `provider.Share` slot for the transfer (released when the response
  ends or the client disconnects). When the household needs the only
  connection, the share gets 503 "busy, try again later", like live. Serving
  from the local cache takes no slot.
- A live token on the vod route, or the other way round, gets 404.

**"<nil>" fix** (its own commit, independent of the share work)
- Find where provider VOD/series fields are stringified with `fmt.Sprint` or
  `%v` (rating, duration, category and similar). Missing or nil values must
  become `""`. Add a unit test with a nil field.

### Suite server

- `createShare` (`server/src/instanceClient.js`) and the
  `POST /api/instances/:id/shares` route pass `kind`, `vodType` and `title`
  through.
- `shapeShare` exposes `kind`, `vodType` and the playable URLs: the `.m3u`
  for both kinds, plus the direct `vod` file URL for VOD shares, built from
  `publicBaseUrl` the way the live stream URL is today.

### Suite web

- **Content search, movie and episode rows:** a **Share** button opens
  `NewShareDialog` with the item preset: instance, title, `kind: "vod"`,
  `vodType` and stream id, locked like the live channel preset. The dialog
  shows the end-time quick choices **1 hour · 1 day · 1 week** (default 1
  day) above the existing start/end fields; picking one sets the end
  relative to the start. Live shares get the same quick choices.
- *(Call:)* **Copy URL is removed** from movie and episode rows, because
  Share replaces it. **Download** stays.
- **Shared links:** each row shows a type label (Live, Movie or Episode).
  The copied/opened URLs follow the kind: the playlist for both, plus a
  "Direct link" for VOD. Revoke is unchanged.
- **Mixed versions:** if an instance runs an older StreamShare without VOD
  shares, creating one fails with the server's error, shown in the dialog.
  Nothing else breaks. Live shares keep working on old and new instances.

## Constraints

- StreamShare: Go, Postgres, the existing migration style, the existing
  share/session/provider-slot code. Tests sit next to the code (`*_test.go`).
  CI lint must pass.
- Suite: no new runtime dependencies. Every string goes in all five locales.
  The plan, commit and review process is the same as parts 1 and 2.
- No private names in anything pushed.
- Two repositories, two PRs: StreamShare first, then the Suite. The Suite PR
  must not break against an older StreamShare.

## Left to the builder

- How the serving code is extracted from `handleTemporaryLink`.
- The exact `.m3u` attributes for VOD entries (logo if known, duration).
- Whether the Discord bot gets a VOD share command (not required).
- Visual treatment of the type label in Shared links.
