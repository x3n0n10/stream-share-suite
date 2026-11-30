# Stale VPN Namespace Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every minute, restart Suite-managed containers that run inside a namespace host (today: instances inside gluetun) when that host started after them and is ready.

**Architecture:** One pure-ish async function `recoverStaleNamespaces()` in `server/src/watchdog/namespaceRecovery.js` that walks `componentNodes()` for nodes with a `namespaceHost`, inspects host and dependents through `docker/client.js`, and restarts stale ones with `stopContainer` + `startContainer`. A small scheduler in the same file runs it every 60 s with an in-flight guard and skips rounds while a Stack apply holds the existing lock, which moves from `routes/stack.js` into `reconcile/jobs.js`.

**Tech Stack:** Node (ESM), `node:test`, the Suite's Docker Engine API client over the socket proxy.

**Spec:** `docs/superpowers/specs/2026-11-30-stale-vpn-namespace-recovery-design.md`

## Global Constraints

- Only acts when the VPN option is on: guaranteed by `namespaceHost` returning `null` when `isVpnEnabled()` is false (`reconcile/catalog.js`); additionally no-op when the host component has no stored values (never configured on the Stack page).
- Host ready = `State.Running && (!State.Health || State.Health.Status === "healthy")`.
- Stale = host `State.StartedAt` later than the dependent's `State.StartedAt` (compare as `Date.parse`).
- Only touch dependents where `isManaged(labels) && !belongsToAnotherSuite(labels)` (`docker/labels.js`).
- Restart = existing `stopContainer` then `startContainer`. No new Docker client function.
- Interval 60 s, first run not awaited at startup, interval `unref()`ed.
- Log line per restart in the server log (`console.log`), naming the instance label and reason "gluetun restarted after it; rejoining its network" (use the host node's label/kind in the message, not a hard-coded "gluetun").
- No UI changes; no new settings.

## Review Focus

- Docker inspect of one dependent throws (proxy hiccup): others still processed, no unhandled rejection. Test in Task 1.
- Dependent container is missing (404 → `inspectContainer` returns `null`) or stopped: skipped, no restart. Test in Task 1.
- Host has `State.Health.Status === "starting"` right after a host reboot: nothing restarted until a later round sees `healthy`. Test in Task 1.
- A round that takes longer than 60 s (slow stop): next tick skipped, not overlapped. Test in Task 2.
- A Stack apply in progress: round skipped. Test in Task 2.

---

### Task 1: `recoverStaleNamespaces()`

**Files:**
- Create: `server/src/watchdog/namespaceRecovery.js`
- Test: `server/test/namespace-recovery.test.js`

**Interfaces:**
- Consumes: `componentNodes()` (`reconcile/catalog.js`), `getComponentValues(kind, key)` (`store/components.js`), `inspectContainer`, `stopContainer`, `startContainer` (`docker/client.js`), `isManaged`, `belongsToAnotherSuite` (`docker/labels.js`).
- Produces: `export async function recoverStaleNamespaces({ log = console.log } = {}): Promise<string[]>` — returns the labels of the nodes it restarted (for tests and the scheduler).

- [ ] **Step 1: Write the failing tests**

Fake Docker daemon as in `test/reconciler.test.js` (real `createServer`, `DOCKER_PROXY_URL` pointed at it, `freshDatabase()` in `beforeEach`). It serves `GET /v1.43/containers/{name}/json` from a `Map` of name → `{ State: { Running, StartedAt, Health? }, Config: { Labels } }` (404 if absent, 500 for a name in a `failing` set) and records `POST .../stop` and `.../start`. Store setup: `setSetting(VPN_ENABLED_SETTING, "true")`, `saveComponentValues("gluetun", GLUETUN_CONFIG)` (copy the config from `test/stack-plan.test.js`), and two instances via `saveComponentValues("instance", {...minimal values}, key)`; get container names from `componentNodes()` so the test doesn't hard-code naming. Managed labels via `managedLabels("instance", "hash", key)`.

Tests (each asserts on returned labels and on recorded stop/start requests):
- `restarts an instance that started before a healthy gluetun` → stop then start for that instance only.
- `leaves an instance that started after gluetun alone` → no stop/start.
- `waits while gluetun is starting or unhealthy` → two sub-cases, no stop/start.
- `treats a running gluetun without a healthcheck as ready` → restart happens.
- `does nothing when gluetun is not running`.
- `does nothing with the VPN off` → `VPN_ENABLED_SETTING` "false", returns `[]`, no inspect requests at all.
- `does nothing when gluetun was never configured` → no `saveComponentValues("gluetun")`, returns `[]`.
- `skips unmanaged and foreign containers` → one with no labels, one with `LABEL_SUITE` set to another suite's prefix.
- `skips a missing or stopped instance`.
- `one failing inspect does not stop the other instance` → first instance 500, second stale → second restarted, function resolves.

- [ ] **Step 2: Run to verify they fail**

Run: `cd server && node --test test/namespace-recovery.test.js`
Expected: FAIL, cannot find module `../src/watchdog/namespaceRecovery.js`.

- [ ] **Step 3: Implement `recoverStaleNamespaces` in `server/src/watchdog/namespaceRecovery.js`**

Group nodes with `namespaceHost` by host id; resolve the host node from `componentNodes()` by `id`; skip a host whose `getComponentValues(host.kind, host.key)` is empty. Inspect host; skip unless ready. Process dependents with `Promise.allSettled`; each: inspect, skip null / not running / not ours / not stale, else stop + start and log. A rejected entry is logged (`console.warn`) and ignored. Header comment: why (stale namespace after an outside restart; Docker healthcheck can't see it) and a pointer to the spec.

- [ ] **Step 4: Run to verify they pass**

Run: `cd server && node --test test/namespace-recovery.test.js`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add server/src/watchdog/namespaceRecovery.js server/test/namespace-recovery.test.js
git commit -m "feat(watchdog): restart instances stranded on a stale gluetun namespace"
```

### Task 2: Schedule it, honouring the apply lock

**Files:**
- Modify: `server/src/reconcile/jobs.js` (add lock)
- Modify: `server/src/routes/stack.js:95-120` (use the moved lock)
- Modify: `server/src/watchdog/namespaceRecovery.js` (scheduler)
- Modify: `server/src/index.js` (start it next to `startWatchdogScheduler()`)
- Test: `server/test/namespace-recovery.test.js`

**Interfaces:**
- Consumes: `recoverStaleNamespaces` from Task 1.
- Produces:
  - `reconcile/jobs.js`: `export function isApplyRunning(): boolean`, `export function setApplyRunning(running: boolean): void`. `routes/stack.js` replaces its private `jobRunning` with these; behaviour (409 `apply_in_progress`) unchanged.
  - `namespaceRecovery.js`: `export async function runRecoveryRound(): Promise<string[] | null>` — returns `null` when skipped (apply running or previous round still in flight), else the result of `recoverStaleNamespaces()`; never rejects. `export function startNamespaceRecovery(): void` — calls `runRecoveryRound()` once without awaiting, then every `60 * 1000` ms via an `unref()`ed `setInterval`.

- [ ] **Step 1: Write the failing tests** (append to the Task 1 test file)

- `skips a round while a Stack apply is running` → `setApplyRunning(true)`, stale instance present, `runRecoveryRound()` resolves `null`, no stop/start; reset with `setApplyRunning(false)` in `afterEach`.
- `skips a round while the previous one is still running` → make the fake daemon delay the stop response (e.g. hold it until a promise resolves); start round A, call round B before releasing → B resolves `null`; release, A resolves with the instance label.
- `never rejects` → `DOCKER_PROXY_URL` pointed at a closed port, `runRecoveryRound()` resolves (any value).

- [ ] **Step 2: Run to verify they fail**

Run: `cd server && node --test test/namespace-recovery.test.js`
Expected: FAIL, `runRecoveryRound` / `setApplyRunning` not exported.

- [ ] **Step 3: Implement the lock move, `runRecoveryRound`, `startNamespaceRecovery`, and wire `startNamespaceRecovery()` into `index.js`**

Move the existing "One at a time" comment with the lock into `jobs.js`.

- [ ] **Step 4: Run the whole suite**

Run: `cd server && npm test`
Expected: all PASS (including `stack-routes.test.js`, which covers the 409).

- [ ] **Step 5: Commit**

```bash
git add server/src/reconcile/jobs.js server/src/routes/stack.js server/src/watchdog/namespaceRecovery.js server/src/index.js server/test/namespace-recovery.test.js
git commit -m "feat(watchdog): run stale-namespace recovery every minute"
```
