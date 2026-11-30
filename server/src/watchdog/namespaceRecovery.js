// Restarts instances stranded on a stale gluetun network namespace.
//
// With the VPN on, instances run inside gluetun's namespace. If gluetun is
// restarted outside the Suite it gets a fresh namespace while running
// instances stay on the dead one, and Docker's healthcheck (loopback only)
// never notices. Proof of staleness is simple: gluetun started after the
// instance did. See docs/superpowers/specs/2026-11-30-stale-vpn-namespace-recovery-design.md.

import { componentNodes } from "../reconcile/catalog.js";
import { getComponentValues } from "../store/components.js";
import { inspectContainer, stopContainer, startContainer } from "../docker/client.js";
import { isApplyRunning } from "../reconcile/jobs.js";
import { isManaged, belongsToAnotherSuite } from "../docker/labels.js";

const startedAt = (container) => Date.parse(container.State.StartedAt);

// A gluetun without a healthcheck counts as ready once it is running.
function isReady(host) {
  return host.State.Running && (!host.State.Health || host.State.Health.Status === "healthy");
}

// Never set up on the Stack page: nothing of ours can be in its namespace yet.
const isConfigured = (node) => Object.keys(getComponentValues(node.kind, node.key) || {}).length > 0;

// Never rejects: one dependent's Docker error must not stop the others.
async function recoverNode(node, hostNode, host, log) {
  try {
    return await restartIfStale(node, hostNode, host, log);
  } catch (err) {
    console.warn(`namespace recovery: ${node.label}: ${err.message}`);
    return null;
  }
}

// Containers we stopped whose start failed: `unless-stopped` won't bring them
// back, so later rounds retry only the start.
const stoppedByUs = new Set();
export const _resetStoppedForTests = () => stoppedByUs.clear();

async function restartIfStale(node, hostNode, host, log) {
  const container = await inspectContainer(node.containerName);
  if (!container) {
    stoppedByUs.delete(node.containerName); // removed or recreated meanwhile: not ours to start
    return null;
  }
  if (!container.State.Running) {
    if (!stoppedByUs.has(node.containerName)) return null;
    await startContainer(node.containerName);
    stoppedByUs.delete(node.containerName);
    log(`${node.label}: recovered; started again after a failed restart`);
    return node.label;
  }
  if (!isManaged(container.Config.Labels) || belongsToAnotherSuite(container.Config.Labels)) return null;
  if (!(startedAt(host) > startedAt(container))) return null;

  await stopContainer(node.containerName);
  try {
    await startContainer(node.containerName);
  } catch (err) {
    stoppedByUs.add(node.containerName);
    throw new Error(`stopped, but start failed (retrying next round): ${err.message}`);
  }
  log(`${node.label}: ${hostNode.label} restarted after it; rejoining its network`);
  return node.label;
}

export async function recoverStaleNamespaces({ log = console.log } = {}) {
  const nodes = componentNodes();
  const byHost = new Map();
  for (const node of nodes) {
    if (!node.namespaceHost) continue;
    if (!byHost.has(node.namespaceHost)) byHost.set(node.namespaceHost, []);
    byHost.get(node.namespaceHost).push(node);
  }

  const restarted = [];
  for (const [hostId, dependents] of byHost) {
    const hostNode = nodes.find((n) => n.id === hostId);
    if (!hostNode || !isConfigured(hostNode)) continue;

    const host = await inspectContainer(hostNode.containerName);
    if (!host || !isReady(host)) continue;

    const results = await Promise.all(dependents.map((node) => recoverNode(node, hostNode, host, log)));
    restarted.push(...results.filter(Boolean));
  }
  return restarted;
}

const INTERVAL_MS = 60 * 1000;
let roundRunning = false;

// null = skipped. A Stack apply recreates these containers itself, and a slow
// round must not overlap the next. Never rejects: it runs unattended.
export async function runRecoveryRound() {
  // Checked only at round start: an apply starting mid-round can overlap (worst case one extra restart).
  if (isApplyRunning() || roundRunning) return null;
  roundRunning = true;
  try {
    return await recoverStaleNamespaces();
  } catch (err) {
    console.warn(`namespace recovery: ${err.message}`);
    return [];
  } finally {
    roundRunning = false;
  }
}

export function startNamespaceRecovery() {
  runRecoveryRound();
  setInterval(runRecoveryRound, INTERVAL_MS).unref();
}
