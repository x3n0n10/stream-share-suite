# Recover instances stranded on a stale gluetun namespace

## Why

With the VPN enabled, every instance runs inside gluetun's network namespace
(`network_mode: container:<gluetun>`). When gluetun restarts outside the Suite
(for example a host that restarts all containers on a schedule), gluetun gets a
fresh namespace but already-running instances stay attached to the old one,
which has only loopback left. From then on:

- every DNS lookup inside the instance fails (`lookup ... on 127.0.0.1:53:
  connection refused`), including the postgres container name;
- the Docker healthcheck still passes, because `/healthz` is called over
  loopback, so Docker never notices;
- the Suite cannot reach the instance ("fetch failed"), and the VPN watchdog
  deliberately ignores "unreachable", so nothing ever recovers it.

A manual restart of the instance fixes it. The Suite already handles this rule
for its own applies (`graph.js` cascades a gluetun replacement to every
container sharing its namespace); it just never checks for it when gluetun is
restarted by someone else.

## Goal

Within about a minute of gluetun becoming healthy again, every Suite-managed
instance stranded on gluetun's old namespace is restarted onto the new one,
without operator action.

## Non-goals

- Restarting instances for any other kind of trouble (crashes, provider
  blocks, unreachable for other reasons).
- Changing the VPN watchdog or its schedule.
- Anything when the Suite's VPN option is off: instances then have their own
  network and cannot be stranded.

## Anti-goals

- Restart loops, or restarting a healthy setup. The check must only act on
  proof that the namespace is stale.
- Restarting instances while gluetun is still coming up, only to strand or
  break them again.

## Approaches considered

1. **Start-time comparison, polled every minute (picked).** Inspect gluetun
   and each VPN instance via the Docker socket; if gluetun started after an
   instance, that instance's namespace is stale. A handful of local inspect
   calls, no traffic to instances, provider or VPN. Covers both gluetun
   restarting alone and the whole host (Suite included) restarting.
2. **Restart an instance when the Suite can't reach it.** Too broad: also
   fires while gluetun itself is down or connecting, where a restart doesn't
   help, and masks real crashes behind restarts.
3. **Listen to Docker's event stream for gluetun starts.** Instant, but misses
   restarts that happen while the Suite is down (the host-restart case), so it
   would still need approach 1 as a backstop.

The operator picked 1, every minute, independent of whether the VPN watchdog
is enabled; and asked that the Suite wait for gluetun to report healthy before
restarting instances.

## Design

A new recurring check in `server/src/watchdog/` (next to the VPN watchdog),
started from `index.js` without awaiting its first run, every 60 seconds:

1. Find every catalog node that declares a `namespaceHost`
   (`reconcile/catalog.js`; the same edge the `graph.js` cascade uses). Today
   that is each instance, pointing at `gluetun`, and only while the Suite's VPN
   option is on, so "VPN off" needs no separate test. Also do nothing when
   gluetun has never been configured on the Stack page (the guard `config.js`
   uses: `isVpnEnabled()` alone defaults to true on a fresh install).
2. Inspect the host container. It counts as ready only when
   `State.Running && (!State.Health || State.Health.Status === "healthy")`:
   wait for gluetun's own healthcheck, and treat a gluetun without one (e.g.
   an adopted one with it disabled) as ready once running. Not ready: do
   nothing this round; the next minute checks again.
3. Inspect the dependent containers in parallel (`Promise.allSettled`, so one
   failure never stops the others). Skip one that is missing, not running, or
   not ours (`isManaged` and not `belongsToAnotherSuite` from
   `docker/labels.js`, the same rule that makes the cascade warn rather than
   act on adopted containers).
4. If the host's `State.StartedAt` is later than the dependent's, restart the
   dependent with the existing `stopContainer` + `startContainer` from
   `docker/client.js`, the way the reconciler already does. Stale dependents
   are restarted in parallel.
5. Log each restart in the Suite's server log with the instance name and the
   reason ("gluetun restarted after it; rejoining its network").

After a restart the instance's start time is later than gluetun's, so the check
is self-limiting: one restart per gluetun restart.

## Builder's calls

- Skip a round while a Stack apply is running. The lock already exists
  (`jobRunning` in `routes/stack.js`); export a getter for it (or move it
  next to the job store) rather than adding a second flag.
- Skip a round while the previous one is still running (stop timeouts can
  make a round outlast 60 s); a simple in-flight flag or a `setTimeout` chain.
- Every instance is inspected every round rather than only when gluetun's
  start time changes: with a handful of local inspect calls a minute, the
  extra state isn't worth it, and a failed restart is simply retried next
  round.
- Whether the last recovery is also shown in the UI (e.g. next to the watchdog
  result) is out of scope for this change; server log only.
- Tests with a stubbed Docker client: stale instance restarted; gluetun
  `starting`/`unhealthy` -> nothing; gluetun without healthcheck -> treated as
  ready; VPN off -> nothing; unmanaged instance skipped; instance newer than
  gluetun -> nothing; one failing inspect doesn't stop the others.
