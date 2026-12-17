import { test } from "node:test";
import assert from "node:assert/strict";
import { DESTINATIONS, SETTINGS_SECTIONS, redirectTarget, isVisible, navDirection } from "../src/lib/nav.js";

test("redirectTarget merges old search params into the target", () => {
  assert.equal(redirectTarget("/history", "?q=abc"), "/activity?q=abc");
  assert.equal(redirectTarget("/users", ""), "/activity?tab=live");
  assert.equal(redirectTarget("/vpn", "?x=1"), "/settings/vpn?x=1");
  assert.equal(redirectTarget("/activity", "?a=1"), "/activity?a=1");
});

test("isVisible mirrors the sidebar gating", () => {
  assert.equal(isVisible({ requiresInstances: true }, { hasInstances: false, vpnAvailable: true }), false);
  assert.equal(isVisible({ requiresVpn: true }, { hasInstances: true, vpnAvailable: false }), false);
  assert.equal(isVisible({ requiresVpn: true }, { hasInstances: true, vpnAvailable: true }), true);
  assert.equal(isVisible({}, { hasInstances: false, vpnAvailable: false }), true);
});

test("navDirection", () => {
  assert.equal(navDirection("/settings", "/settings/vpn", "PUSH"), "push");
  assert.equal(navDirection("/settings/vpn", "/settings", "PUSH"), "back");
  assert.equal(navDirection("/", "/activity", "PUSH"), "fade");
  assert.equal(navDirection("/settings/vpn", "/settings", "POP"), "pop");
  assert.equal(navDirection("/settings", "/settings", "REPLACE"), "fade");
});

test("model shape", () => {
  assert.deepEqual(DESTINATIONS.map((d) => d.to), ["/", "/activity", "/content", "/settings"]);
  assert.deepEqual(SETTINGS_SECTIONS.map((s) => s.id), ["stack", "wizard", "vpn", "appearance", "aliases", "general", "backup", "password", "api"]);
});

test("redirectTarget ignores prototype keys", () => {
  assert.equal(redirectTarget("/constructor", ""), "/constructor");
  assert.equal(redirectTarget("/__proto__", "?a=1"), "/__proto__?a=1");
});
