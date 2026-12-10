import { test } from "node:test";
import assert from "node:assert/strict";
import { hasUpdates } from "../src/lib/hasUpdates.js";

test("hasUpdates", () => {
  assert.equal(hasUpdates(null), false);
  assert.equal(hasUpdates({ suite: { latest: null }, components: [] }), false);
  assert.equal(hasUpdates({ suite: { latest: "2.1" }, components: [] }), true);
  assert.equal(hasUpdates({ suite: {}, components: [{ latest: "x" }] }), true);
  assert.equal(hasUpdates({}), false);
});
