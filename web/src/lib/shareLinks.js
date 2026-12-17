// Pure logic behind the Share links page: where a link is in its life, how the
// list is ordered, and whether a window is acceptable. Kept apart from the
// page so it can be tested without a browser.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
export const MAX_WINDOW_MS = 30 * DAY_MS;
// The dialog's quick end times, as a length after the start.
export const QUICK_DURATIONS = { hour: HOUR_MS, day: DAY_MS, week: 7 * DAY_MS };
const DEFAULT_WINDOW_MS = 2 * 60 * 60 * 1000;

// The instance's own rule: revoked first, then by where `now` falls in the
// window [startsAt, endsAt). Recomputed in the browser so a link flips on time
// without waiting for the next poll.
export function shareState(share, now) {
  if (share.revokedAt) return "revoked";
  const t = new Date(now).getTime();
  if (t < new Date(share.startsAt).getTime()) return "scheduled";
  if (t < new Date(share.endsAt).getTime()) return "active";
  return "ended";
}

const ORDER = { active: 0, scheduled: 1, ended: 2, revoked: 2 };

export function sortShares(shares, now) {
  const time = (iso) => new Date(iso).getTime();
  return [...shares].sort((a, b) => {
    const sa = shareState(a, now);
    const sb = shareState(b, now);
    if (ORDER[sa] !== ORDER[sb]) return ORDER[sa] - ORDER[sb];
    // Scheduled: soonest first. Everything else: most recently over first.
    return sa === "scheduled" ? time(a.startsAt) - time(b.startsAt) : time(b.endsAt) - time(a.endsAt);
  });
}

// Movies and episodes default to a day, enough to watch at leisure.
export function defaultWindow(now, vod = false) {
  const startsAt = new Date(now);
  return { startsAt, endsAt: new Date(startsAt.getTime() + (vod ? QUICK_DURATIONS.day : DEFAULT_WINDOW_MS)) };
}

// The shareLinks.type.* key of a link: live, movie or episode.
export function shareType(share) {
  if (share.kind !== "vod") return "live";
  return share.vodType === "series" ? "episode" : "movie";
}

// Mirrors the instance's checks so a bad window is caught before the request.
// Returns a shareLinks.windowProblem.* key suffix, or null.
export function validateWindow(startsAt, endsAt, now) {
  const start = startsAt.getTime();
  const end = endsAt.getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return "pick";
  if (end <= start) return "order";
  if (end - start > MAX_WINDOW_MS) return "tooLong";
  if (end <= new Date(now).getTime()) return "over";
  return null;
}

// A poll that failed, as data of its own instance. The page polls one instance
// at a time, and a slow answer for the instance just left must never put its
// error on the tab now showing, so a failure travels with its instanceId
// instead of being thrown. Rows of the last good poll of the same instance stay
// on screen next to the error.
export function failedPoll(instanceId, error, lastGood) {
  const sameInstance = lastGood?.instanceId === instanceId;
  return {
    instanceId,
    shares: sameInstance ? lastGood.shares : [],
    publicBaseUrl: sameInstance ? lastGood.publicBaseUrl : null,
    error,
  };
}

export const pad = (n) => String(n).padStart(2, "0");

// The value format of <input type="datetime-local">, in local time.
export function toDatetimeLocal(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// "Sat 20:00 to 23:00", or "Sat 22:00 to Sun 01:00" when the end is another
// local day. `weekday` formats a Date as a short weekday name (useFormat().formatWeekday).
// From six days on a weekday is ambiguous ("Thu 15:00 to Thu 15:00" for a
// week), so `date` (useFormat().formatDate) names the days instead.
export function formatWindow(startsAt, endsAt, t, weekday, date) {
  const clock = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const long = date && endsAt - startsAt >= 6 * DAY_MS;
  const day = (d) => `${long ? date(d) : weekday(d)} ${clock(d)}`;
  const sameDay = startsAt.toDateString() === endsAt.toDateString();
  return t("shareLinks.windowRange", { start: day(startsAt), end: sameDay ? clock(endsAt) : day(endsAt) });
}

// Active links across several instances' share lists (arrays of share objects).
export function countActive(lists, now) {
  return lists.flat().filter((s) => shareState(s, now) === "active").length;
}
