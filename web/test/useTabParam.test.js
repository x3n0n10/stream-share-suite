import test from "node:test";
import assert from "node:assert/strict";
import { withTab } from "../src/lib/useTabParam.js";

test("withTab sets tab and keeps other params", () => {
  assert.equal(withTab("?a=1&tab=x", "y").toString(), "a=1&tab=y");
  assert.equal(withTab("", "y").toString(), "tab=y");
});
