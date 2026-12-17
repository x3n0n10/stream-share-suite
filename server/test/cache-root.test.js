import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase } from "./helpers.js";
import { saveComponentValues, getComponentValues } from "../src/store/components.js";
import { customCachePath, cacheRoot, cacheRootUsers, setCacheRoot } from "../src/reconcile/instance.js";

beforeEach(() => freshDatabase());

test("cache path: override wins, else <root>/<key>, else none", () => {
  const on = { vodCacheEnabled: "true" };
  assert.equal(customCachePath(on, "one"), null);
  setCacheRoot("/mnt/cache/");
  assert.equal(cacheRoot(), "/mnt/cache");
  assert.equal(customCachePath(on, "one"), "/mnt/cache/one");
  assert.equal(customCachePath({ ...on, cachePath: " /fast/x " }, "one"), "/fast/x");
  assert.equal(customCachePath({ vodCacheEnabled: "false" }, "one"), null);
});

test("changing the root: switch moves users, keepExisting pins them", () => {
  saveComponentValues("instance", { displayName: "A", vodCacheEnabled: "true" }, "a");
  saveComponentValues("instance", { displayName: "B", catchupEnabled: "true", cachePath: "/own" }, "b");
  saveComponentValues("instance", { displayName: "C" }, "c");
  setCacheRoot("/old");
  assert.deepEqual(cacheRootUsers().map((u) => u.key), ["a"]);

  setCacheRoot("/new");
  assert.equal(customCachePath(getComponentValues("instance", "a"), "a"), "/new/a");

  setCacheRoot("/newer", { keepExisting: true });
  assert.equal(getComponentValues("instance", "a").cachePath, "/new/a");
  assert.equal(getComponentValues("instance", "b").cachePath, "/own");
  assert.equal(getComponentValues("instance", "c").cachePath, undefined);
  assert.deepEqual(cacheRootUsers(), []);
});
