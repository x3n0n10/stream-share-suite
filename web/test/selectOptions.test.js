import test from "node:test";
import assert from "node:assert/strict";
import { orderOptions } from "../src/lib/selectOptions.js";

test("boolean-like pairs list off first", () => {
  assert.deepEqual(orderOptions(["true", "false"]), ["false", "true"]);
  assert.deepEqual(orderOptions(["on", "off"]), ["off", "on"]);
  assert.deepEqual(orderOptions(["yes", "no"]), ["no", "yes"]);
  assert.deepEqual(orderOptions(["false", "true"]), ["false", "true"]);
});

test("other option lists keep their order", () => {
  assert.deepEqual(orderOptions(["memory", "disk"]), ["memory", "disk"]);
  assert.deepEqual(orderOptions(["a", "b", "c"]), ["a", "b", "c"]);
});
