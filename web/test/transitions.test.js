import { test } from "node:test";
import assert from "node:assert/strict";
import { installNavDirection } from "../src/lib/transitions.js";

test("installNavDirection sets data-nav only for view transitions", () => {
  let call;
  const root = { dataset: {} };
  const vt = { viewTransitionOpts: { currentLocation: { pathname: "/settings" }, nextLocation: { pathname: "/settings/vpn" } } };
  installNavDirection({ subscribe: (fn) => ((call = fn), () => {}) }, root);
  call({ historyAction: "PUSH" }, vt);
  assert.equal(root.dataset.nav, "push");
  call({ historyAction: "POP" }, {});
  assert.equal(root.dataset.nav, "push");
  call({ historyAction: "POP" }, vt);
  assert.equal(root.dataset.nav, "pop");
});
