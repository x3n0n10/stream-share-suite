// Thin client for gluetun's control server HTTP API.
// https://github.com/qdm12/gluetun-wiki/blob/main/setup/advanced/control-server.md

import { setTimeout as sleep } from "node:timers/promises";
import { withTimeout } from "./http.js";

class GluetunError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "GluetunError";
    this.status = status;
  }
}

// Basic Auth takes precedence over the API key when both are configured,
// since gluetun's roles config ties a client to exactly one auth method.
function authHeaders(gluetun) {
  if (gluetun.basicAuth) {
    const encoded = Buffer.from(`${gluetun.basicAuth.user}:${gluetun.basicAuth.password}`).toString("base64");
    return { Authorization: `Basic ${encoded}` };
  }
  if (gluetun.apiKey) {
    return { "X-Api-Key": gluetun.apiKey };
  }
  return {};
}

async function request(gluetun, path, options = {}) {
  const url = `${gluetun.url}${path}`;

  return withTimeout(gluetun.timeoutMs, GluetunError, async (signal) => {
    const res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(gluetun),
        ...(options.headers || {}),
      },
      signal,
    });

    const text = await res.text();
    let body;
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      throw new GluetunError(`Non-JSON response (HTTP ${res.status}): ${text.slice(0, 200)}`, res.status);
    }

    if (!res.ok) {
      throw new GluetunError(body.error || body.message || `HTTP ${res.status}`, res.status);
    }
    return body;
  });
}

export async function getVpnStatus(gluetun) {
  const data = await request(gluetun, gluetun.statusPath);
  return data;
}

export async function setVpnStatus(gluetun, status) {
  const data = await request(gluetun, gluetun.statusPath, {
    method: "PUT",
    body: JSON.stringify({ status }),
  });
  return data;
}

export async function getPublicIP(gluetun) {
  return request(gluetun, "/v1/publicip/ip");
}

// Unstable gluetun builds report a placeholder instead of a version; the
// commit is the only thing that identifies them then.
const PLACEHOLDER_VERSIONS = new Set(["", "latest", "unknown", "dev"]);

export function gluetunVersionFrom(body) {
  const version = String(body?.version ?? "").trim();
  const raw = String(body?.commit ?? "").trim();
  const commit = raw && raw.toLowerCase() !== "unknown" ? raw.slice(0, 7) : null;
  // A release-branch build (image tag `v3.41`) reports the branch as its version;
  // keep the commit too, so the update check follows that branch.
  if (/^v\d+\.\d+$/.test(version) && commit) return `${version}-g${commit}`;
  if (!PLACEHOLDER_VERSIONS.has(version.toLowerCase())) return version;
  return commit;
}

export async function getVersion(gluetun) {
  return gluetunVersionFrom(await request(gluetun, "/v1/version"));
}

async function waitForVpnStatus(gluetun, desired, deadline) {
  for (;;) {
    try {
      const data = await getVpnStatus(gluetun);
      if (data.status === desired) return data;
    } catch {
      // Transient (e.g. control server momentarily unreachable mid-restart)
      // — keep polling until the deadline instead of failing on the first miss.
    }
    if (Date.now() >= deadline) {
      throw new GluetunError(`Timed out waiting for VPN status "${desired}"`, 504);
    }
    await sleep(1000);
  }
}

// Collapses the manual "stop, wait for it to confirm, start, wait for it to
// confirm again" routine into one call: stop, confirm stopped, start,
// confirm running. Deliberately doesn't touch /v1/publicip/ip at all —
// polling that endpoint in a tight loop here (on top of the dashboard's own
// regular status polling) was hammering gluetun's public IP lookup.
// "Reconnected" is purely the VPN status flipping to "running"; the exit IP
// simply shows up whenever it next appears via the dashboard's normal
// (much less frequent) status polling, same as any other status change.
//
// One cycle at a time: a caller arriving mid-cycle (dashboard, API client,
// watchdog) joins the one in flight instead of stopping the tunnel again
// underneath it.
let inFlight = null;

export function reconnectVpn(gluetun) {
  inFlight ??= runReconnect(gluetun).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function runReconnect(gluetun) {
  const deadline = Date.now() + gluetun.reconnectTimeoutMs;

  await setVpnStatus(gluetun, "stopped");
  await waitForVpnStatus(gluetun, "stopped", deadline);

  await setVpnStatus(gluetun, "running");
  const vpn = await waitForVpnStatus(gluetun, "running", deadline);

  return { vpn };
}

export { GluetunError };
