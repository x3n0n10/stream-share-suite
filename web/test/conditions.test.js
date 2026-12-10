import { test } from "node:test";
import assert from "node:assert/strict";
import { allMet, isDisabled } from "../src/lib/conditions.js";

const field = { key: "catchupEnabled", disabledWhen: { key: "passThrough", equals: "true" } };

test("disabledWhen: disabled when the condition holds, enabled otherwise", () => {
  assert.equal(isDisabled(field, { passThrough: "true", catchupEnabled: "true" }), true);
  assert.equal(isDisabled(field, { passThrough: "false", catchupEnabled: "true" }), false);
  assert.equal(isDisabled({ key: "x" }, { passThrough: "true" }), false);
});

test("disabledWhen never touches the value", () => {
  const values = { passThrough: "true", catchupEnabled: "true" };
  isDisabled(field, values);
  assert.deepEqual(values, { passThrough: "true", catchupEnabled: "true" });
});

test("allMet: single, array and any shapes", () => {
  const v = { a: "1", b: "2" };
  assert.equal(allMet({ key: "a", equals: "1" }, v), true);
  assert.equal(allMet([{ key: "a", equals: "1" }, { key: "b", equals: "3" }], v), false);
  assert.equal(allMet({ any: [{ key: "a", equals: "9" }, { key: "b", oneOf: ["2"] }] }, v), true);
  assert.equal(allMet(undefined, v), true);
});
