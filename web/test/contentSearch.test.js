import test from "node:test";
import assert from "node:assert/strict";
import { present, metaLine, shouldSearch, groupVod, sortLive, createSequence } from "../src/lib/contentSearch.js";

test("shouldSearch uses trimmed length", () => {
  assert.equal(shouldSearch(" o ", 2), false);
  assert.equal(shouldSearch("of", 2), true);
});

test("groupVod groups series per instance, sorts seasons, missing season is 0", () => {
  const A = { instance_id: "a", instance_name: "Instance A" };
  const g = groupVod([
    { ...A, StreamType: "series", SeriesTitle: "Show", Season: 2, Episode: 1, Title: "x" },
    { ...A, StreamType: "series", SeriesTitle: "Show", Season: 1, Episode: 2, Title: "y" },
    { ...A, StreamType: "series", SeriesTitle: "Show", Episode: 1, Title: "z" },
    { instance_id: "b", instance_name: "Instance B", StreamType: "series", SeriesTitle: "Show", Season: 1, Episode: 1, Title: "w" },
    { ...A, StreamType: "movie", Title: "Film" },
  ]);
  assert.equal(g.series.length, 2);
  assert.deepEqual(g.series[0].seasons.map((s) => s.season), [0, 1, 2]);
  assert.equal(g.series[0].episodeCount, 3);
  assert.equal(g.series[0].instance_name, "Instance A");
  assert.equal(g.movies.length, 1);
});

test("groupVod falls back to Title and sorts episodes", () => {
  const g = groupVod([
    { instance_id: "a", StreamType: "series", Title: "T", Season: 1, Episode: 3 },
    { instance_id: "a", StreamType: "series", Title: "T", Season: 1, Episode: 1 },
  ]);
  assert.equal(g.series[0].seriesTitle, "T");
  assert.deepEqual(g.series[0].seasons[0].episodes.map((e) => e.Episode), [1, 3]);
});

test("movies sort by title then instance name", () => {
  const g = groupVod([
    { instance_id: "b", instance_name: "B", StreamType: "movie", Title: "A" },
    { instance_id: "a", instance_name: "A", StreamType: "movie", Title: "A" },
    { instance_id: "a", instance_name: "A", StreamType: "movie", Title: "0" },
  ]);
  assert.deepEqual(g.movies.map((m) => m.Title + m.instance_name), ["0A", "AA", "AB"]);
});

test("sortLive sorts by name then instance", () => {
  const rows = [
    { name: "b", instance_name: "A" },
    { name: "a", instance_name: "B" },
    { name: "a", instance_name: "A" },
  ];
  assert.deepEqual(sortLive(rows).map((r) => r.name + r.instance_name), ["aA", "aB", "bA"]);
});

test("createSequence marks only the latest as current", () => {
  const s = createSequence();
  const a = s.next();
  const b = s.next();
  assert.equal(s.isCurrent(a), false);
  assert.equal(s.isCurrent(b), true);
});

test("metaLine drops provider placeholders", () => {
  assert.equal(present("<nil>"), false); assert.equal(present(" null "), false); assert.equal(present(""), false);
  assert.equal(present(0), true);
  assert.equal(metaLine(["Movie", "<nil>", "2002", null, "V"]), "Movie · 2002 · V");
});
