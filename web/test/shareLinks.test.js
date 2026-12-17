// Pure helpers behind the Share links page. Dates are built with the local-time
// constructor (31 October 2026 is a Saturday) so the tests hold in any timezone.

import { test } from "node:test";
import assert from "node:assert/strict";
import { t } from "./helpers/t.js";
import { formatWeekday } from "../src/lib/format.js";
import {
  shareState, countActive,
  sortShares,
  MAX_WINDOW_MS,
  QUICK_DURATIONS,
  shareType,
  defaultWindow,
  validateWindow,
  toDatetimeLocal,
  formatWindow,
  failedPoll,
} from "../src/lib/shareLinks.js";

const oct = (day, hour, minute = 0) => new Date(2026, 9, day, hour, minute);
const nov1 = (hour, minute = 0) => new Date(2026, 10, 1, hour, minute);

function share(token, startsAt, endsAt, revokedAt = null) {
  return { token, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), revokedAt };
}

test("shareState: revoked wins over the window", () => {
  const s = share("a", oct(31, 20), oct(31, 23), "2026-10-31T10:00:00Z");
  assert.equal(shareState(s, oct(31, 21)), "revoked");
});

test("shareState: the window is [startsAt, endsAt)", () => {
  const s = share("a", oct(31, 20), oct(31, 23));
  assert.equal(shareState(s, oct(31, 19, 59)), "scheduled");
  assert.equal(shareState(s, oct(31, 20)), "active");
  assert.equal(shareState(s, oct(31, 22, 59)), "active");
  assert.equal(shareState(s, oct(31, 23)), "ended");
});

test("shareState accepts epoch milliseconds as well as a Date", () => {
  const s = share("a", oct(31, 20), oct(31, 23));
  assert.equal(shareState(s, oct(31, 21).getTime()), "active");
});

test("sortShares: active, then scheduled by start, then ended and revoked newest end first", () => {
  const now = oct(31, 21);
  const input = [
    share("endedOld", oct(31, 10), oct(31, 12)),
    share("later", nov1(10), nov1(12)),
    share("active", oct(31, 20), oct(31, 23)),
    share("endedNew", oct(31, 16), oct(31, 18)),
    share("soon", oct(31, 22), oct(31, 23, 30)),
    share("revoked", oct(31, 19), oct(31, 23), "2026-10-31T20:30:00Z"),
  ];
  const before = input.map((s) => s.token);

  const sorted = sortShares(input, now).map((s) => s.token);

  assert.deepEqual(sorted, ["active", "soon", "later", "revoked", "endedNew", "endedOld"]);
  assert.deepEqual(
    input.map((s) => s.token),
    before,
    "the input must not be mutated"
  );
});

test("validateWindow rejects each bad window with its code", () => {
  const now = oct(31, 13);
  assert.equal(validateWindow(new Date("nope"), oct(31, 23), now), "pick");
  assert.equal(validateWindow(oct(31, 20), new Date("nope"), now), "pick");
  assert.equal(validateWindow(oct(31, 20), oct(31, 20), now), "order");
  assert.equal(validateWindow(oct(31, 20), oct(31, 19), now), "order");
  const start = oct(31, 20);
  assert.equal(
    validateWindow(start, new Date(start.getTime() + MAX_WINDOW_MS + 1), now),
    "tooLong"
  );
  assert.equal(validateWindow(oct(31, 10), oct(31, 12), now), "over");
});

test("validateWindow accepts exactly 30 days and an ordinary window", () => {
  const now = oct(31, 13);
  const start = oct(31, 14);
  assert.equal(validateWindow(start, new Date(start.getTime() + MAX_WINDOW_MS), now), null);
  assert.equal(validateWindow(oct(31, 20), oct(31, 23), now), null);
});

test("MAX_WINDOW_MS is 30 days", () => {
  assert.equal(MAX_WINDOW_MS, 30 * 24 * 60 * 60 * 1000);
});

test("defaultWindow starts now and lasts two hours", () => {
  const now = oct(31, 20);
  const w = defaultWindow(now);
  assert.equal(w.startsAt.getTime(), now.getTime());
  assert.equal(w.endsAt.getTime() - w.startsAt.getTime(), 2 * 60 * 60 * 1000);
});

test("toDatetimeLocal formats local time for a datetime-local input", () => {
  assert.equal(toDatetimeLocal(oct(31, 9, 5)), "2026-10-31T09:05");
});

const weekday = (d) => formatWeekday(d, "en");

test("formatWindow shows weekday and local times, naming the end day when it differs", () => {
  assert.equal(formatWindow(oct(31, 20), oct(31, 23), t, weekday), "Sat 20:00 to 23:00");
  assert.equal(formatWindow(oct(31, 22), nov1(1), t, weekday), "Sat 22:00 to Sun 01:00");
  const date = (d) => `${d.getDate()}/${d.getMonth() + 1}`;
  const week = new Date(oct(31, 20).getTime() + 7 * 24 * 60 * 60 * 1000);
  assert.equal(formatWindow(oct(31, 20), week, t, weekday, date), "31/10 20:00 to 7/11 20:00");
});

test("failedPoll keeps the last good rows of the same instance and carries the error", () => {
  const lastGood = { instanceId: "a", shares: [{ token: "tok" }], publicBaseUrl: "https://tv.example.com" };
  const data = failedPoll("a", "provider unreachable", lastGood);
  assert.equal(data.instanceId, "a");
  assert.equal(data.error, "provider unreachable");
  assert.deepEqual(data.shares, [{ token: "tok" }]);
  assert.equal(data.publicBaseUrl, "https://tv.example.com");
});

test("failedPoll with no good poll yet is an empty, instance-scoped error", () => {
  const data = failedPoll("b", "timed out", null);
  assert.deepEqual(data, { instanceId: "b", shares: [], publicBaseUrl: null, error: "timed out" });
});

test("failedPoll never reuses another instance's rows", () => {
  const otherInstance = { instanceId: "a", shares: [{ token: "tok" }], publicBaseUrl: "https://tv.example.com" };
  const data = failedPoll("b", "timed out", otherInstance);
  assert.equal(data.instanceId, "b");
  assert.deepEqual(data.shares, []);
  assert.equal(data.publicBaseUrl, null);
});

test("countActive counts only active shares across lists", () => {
  const now = "2026-01-01T12:00:00Z";
  const a = { startsAt: "2026-01-01T11:00:00Z", endsAt: "2026-01-01T13:00:00Z" };
  const ended = { startsAt: "2026-01-01T09:00:00Z", endsAt: "2026-01-01T10:00:00Z" };
  const revoked = { ...a, revokedAt: "2026-01-01T11:30:00Z" };
  assert.equal(countActive([[a, ended], [revoked, a]], now), 2);
});

test("shareType names live, movie and episode links", () => {
  assert.equal(shareType({}), "live");
  assert.equal(shareType({ kind: "live" }), "live");
  assert.equal(shareType({ kind: "vod", vodType: "movie" }), "movie");
  assert.equal(shareType({ kind: "vod", vodType: "series" }), "episode");
});

test("defaultWindow gives movies and episodes a day, and the quick choices fit the cap", () => {
  const { startsAt, endsAt } = defaultWindow(0, true);
  assert.equal(endsAt - startsAt, QUICK_DURATIONS.day);
  for (const ms of Object.values(QUICK_DURATIONS)) assert.ok(ms <= MAX_WINDOW_MS);
});
