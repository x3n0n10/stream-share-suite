// recoverStaleNamespaces() against a fake Docker daemon: which instances are
// restarted (and which requests that takes) for each state of gluetun and
// the instances sharing its namespace.

import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { recoverStaleNamespaces, runRecoveryRound, _resetStoppedForTests } from "../src/watchdog/namespaceRecovery.js";
import { componentNodes, VPN_ENABLED_SETTING } from "../src/reconcile/catalog.js";
import { managedLabels, LABEL_SUITE } from "../src/docker/labels.js";
import { saveComponentValues } from "../src/store/components.js";
import { setSetting } from "../src/store/settings.js";
import { setApplyRunning } from "../src/reconcile/jobs.js";
import { freshDatabase } from "./helpers.js";

const GLUETUN_CONFIG = {
  networks: "ssbackend",
  vpnServiceProvider: "nordvpn",
  vpnType: "wireguard",
  wireguardPrivateKey: "a-key",
};

const OLD = "2026-01-01T10:00:00.000000000Z";
const NEW = "2026-01-01T11:00:00.000000000Z";

let server;
let requests; // "METHOD /path"
let containers; // name -> { State, Config }
let stopGate; // when set, stop requests wait for it
let failing; // names whose inspect answers 500
let startFailing; // names whose start answers 500
let gluetunName;
let a;
let b;

before(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    requests.push(`${req.method} ${url.pathname.replace("/v1.43/containers/", "")}`);
    const m = url.pathname.match(/^\/v1\.43\/containers\/([^/]+)\/(json|start|stop)$/);
    const name = m && decodeURIComponent(m[1]);
    if (!m || !containers.has(name)) return res.writeHead(404, { "Content-Type": "application/json" }).end("{}");
    if (m[2] === "stop" && stopGate) await stopGate;
    if (m[2] === "start" && startFailing.has(name)) return res.writeHead(500, { "Content-Type": "application/json" }).end("{}");
    if (m[2] !== "json") return res.writeHead(204).end();
    if (failing.has(name)) return res.writeHead(500, { "Content-Type": "application/json" }).end("{}");
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(containers.get(name)));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  process.env.DOCKER_PROXY_URL = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

const container = (startedAt, { running = true, health, labels = {} } = {}) => ({
  State: { Running: running, StartedAt: startedAt, ...(health ? { Health: { Status: health } } : {}) },
  Config: { Labels: labels },
});
const ours = (key) => managedLabels("instance", "hash", key);

beforeEach(() => {
  freshDatabase();
  requests = [];
  containers = new Map();
  failing = new Set();
  startFailing = new Set();
  _resetStoppedForTests();
  stopGate = null;
  setSetting(VPN_ENABLED_SETTING, "true");
  saveComponentValues("gluetun", GLUETUN_CONFIG);
  saveComponentValues("instance", { displayName: "Instance A", port: "8081" }, "a");
  saveComponentValues("instance", { displayName: "Instance B", port: "8082" }, "b");
  const names = (kind, key = "") => componentNodes().find((n) => n.kind === kind && n.key === key).containerName;
  gluetunName = names("gluetun");
  a = names("instance", "a");
  b = names("instance", "b");
  containers.set(gluetunName, container(NEW, { health: "healthy" }));
  containers.set(a, container(OLD, { labels: ours("a") }));
  containers.set(b, container(NEW.replace("11", "12"), { labels: ours("b") }));
});

afterEach(() => setApplyRunning(false));

const actions = () => requests.filter((r) => r.startsWith("POST"));

test("restarts an instance that started before a healthy gluetun", async () => {
  const logged = [];
  const restarted = await recoverStaleNamespaces({ log: (m) => logged.push(m) });

  assert.deepEqual(restarted, ["Instance A"]);
  assert.deepEqual(logged, ["Instance A: Gluetun (VPN) restarted after it; rejoining its network"]);
  assert.deepEqual(actions(), [`POST ${a}/stop`, `POST ${a}/start`]);
});

test("leaves an instance that started after gluetun alone", async () => {
  containers.set(a, container(NEW.replace("11", "12"), { labels: ours("a") }));

  assert.deepEqual(await recoverStaleNamespaces({ log() {} }), []);
  assert.deepEqual(actions(), []);
});

test("waits while gluetun is starting or unhealthy", async () => {
  for (const health of ["starting", "unhealthy"]) {
    containers.set(gluetunName, container(NEW, { health }));
    assert.deepEqual(await recoverStaleNamespaces({ log() {} }), [], health);
  }
  assert.deepEqual(actions(), []);
});

test("treats a running gluetun without a healthcheck as ready", async () => {
  containers.set(gluetunName, container(NEW));

  assert.deepEqual(await recoverStaleNamespaces({ log() {} }), ["Instance A"]);
  assert.deepEqual(actions(), [`POST ${a}/stop`, `POST ${a}/start`]);
});

test("does nothing when gluetun is not running", async () => {
  containers.set(gluetunName, container(NEW, { running: false }));

  assert.deepEqual(await recoverStaleNamespaces({ log() {} }), []);
  assert.deepEqual(actions(), []);
});

test("does nothing with the VPN off", async () => {
  setSetting(VPN_ENABLED_SETTING, "false");

  assert.deepEqual(await recoverStaleNamespaces({ log() {} }), []);
  assert.deepEqual(requests, []);
});

test("does nothing when gluetun was never configured", async () => {
  freshDatabase();
  saveComponentValues("instance", { displayName: "Instance A", port: "8081" }, "a");

  assert.deepEqual(await recoverStaleNamespaces({ log() {} }), []);
  assert.deepEqual(actions(), []);
});

test("skips unmanaged and foreign containers", async () => {
  containers.set(a, container(OLD));
  containers.set(b, container(OLD, { labels: { ...ours("b"), [LABEL_SUITE]: "another-suite-" } }));

  assert.deepEqual(await recoverStaleNamespaces({ log() {} }), []);
  assert.deepEqual(actions(), []);
});

test("skips a missing or stopped instance", async () => {
  containers.delete(a);
  containers.set(b, container(OLD, { running: false, labels: ours("b") }));

  assert.deepEqual(await recoverStaleNamespaces({ log() {} }), []);
  assert.deepEqual(actions(), []);
});

test("retries only the start of an instance whose start failed after the stop", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  startFailing.add(a);
  assert.deepEqual(await recoverStaleNamespaces({ log() {} }), []);
  assert.match(warn.mock.calls[0].arguments[0], /Instance A.*stopped.*start failed/);

  startFailing.clear();
  requests = [];
  containers.set(a, container(OLD, { running: false, labels: ours("a") }));
  const logged = [];
  assert.deepEqual(await recoverStaleNamespaces({ log: (m) => logged.push(m) }), ["Instance A"]);
  assert.deepEqual(actions(), [`POST ${a}/start`]);
  assert.match(logged[0], /Instance A.*recovered/);

  requests = [];
  assert.deepEqual(await recoverStaleNamespaces({ log() {} }), []);
  assert.deepEqual(actions(), []);
});

test("one failing inspect does not stop the other instance", async (t) => {
  failing.add(a);
  containers.set(b, container(OLD, { labels: ours("b") }));
  const warn = t.mock.method(console, "warn", () => {});
  assert.deepEqual(await recoverStaleNamespaces({ log() {} }), ["Instance B"]);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /Instance A/);
  assert.deepEqual(actions(), [`POST ${b}/stop`, `POST ${b}/start`]);
});

test("skips a round while a Stack apply is running", async () => {
  setApplyRunning(true);
  assert.equal(await runRecoveryRound(), null);
  assert.deepEqual(requests, []);
});

test("skips a round while the previous one is still running", { timeout: 5000 }, async (t) => {
  t.mock.method(console, "log", () => {});
  let release;
  stopGate = new Promise((resolve) => (release = resolve));
  const first = runRecoveryRound();
  while (!requests.some((r) => r.startsWith("POST"))) await new Promise((r) => setTimeout(r, 5));

  assert.equal(await runRecoveryRound(), null);
  release();
  assert.deepEqual(await first, ["Instance A"]);
});

test("a round never rejects", async (t) => {
  t.mock.method(console, "warn", () => {});
  const saved = process.env.DOCKER_PROXY_URL;
  process.env.DOCKER_PROXY_URL = "http://127.0.0.1:1";
  try {
    await assert.doesNotReject(runRecoveryRound());
  } finally {
    process.env.DOCKER_PROXY_URL = saved;
  }
});
