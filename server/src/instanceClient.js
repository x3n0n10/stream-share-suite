// Thin client for a single stream-share instance's internal API.
// Every call is made fresh at request time — nothing is persisted here.

import { withTimeout } from "./http.js";

class InstanceError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "InstanceError";
    this.status = status;
  }
}

async function callInstance(instance, path, { timeoutMs, query, method, body } = {}) {
  const url = new URL(`${instance.url}/api/internal${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return withTimeout(timeoutMs, InstanceError, async (signal) => {
    const res = await fetch(url, {
      method: method || "GET",
      headers: {
        "X-API-Key": instance.apiKey,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });

    let responseBody;
    try {
      responseBody = await res.json();
    } catch {
      throw new InstanceError(`Non-JSON response (HTTP ${res.status})`, res.status);
    }

    if (!res.ok || responseBody.success === false) {
      throw new InstanceError(responseBody.error || `HTTP ${res.status}`, res.status);
    }

    return responseBody.data;
  });
}

// Reads an instance's provider subscription. Normally that is a cache read on
// the instance, costing the IPTV provider nothing.
//
// With refresh, the instance re-reads it from the provider instead — a live
// call, so it can outlast INSTANCE_TIMEOUT_MS on a slow provider where the
// cached read never would. Rather than let that blank the subscription panel on
// exactly the load that asked for fresh numbers, fall back to the cached read
// and show the last known state.
async function fetchProviderInfo(instance, { timeoutMs, refresh }) {
  if (!refresh) return callInstance(instance, "/provider", { timeoutMs });
  try {
    return await callInstance(instance, "/provider", { timeoutMs, query: { refresh: "true" } });
  } catch {
    return callInstance(instance, "/provider", { timeoutMs });
  }
}

// Live status only (stream and viewer counts): one request, for callers that
// poll often and need nothing else, like the sidebar's active-streams badge.
export async function fetchStatus(instance, { timeoutMs }) {
  return callInstance(instance, "/status", { timeoutMs });
}

// Fetches the small set of endpoints the Overview page needs in one shot.
// Failures are captured per-call (Promise.allSettled) so a partially-broken
// instance (e.g. DB down but sessions up) still surfaces what it can.
export async function fetchInstanceSnapshot(instance, { timeoutMs, hours, refreshProvider }) {
  const [instanceInfo, status, stats, provider] = await Promise.allSettled([
    callInstance(instance, "/instance", { timeoutMs }),
    fetchStatus(instance, { timeoutMs }),
    callInstance(instance, "/stats", { timeoutMs, query: { hours } }),
    fetchProviderInfo(instance, { timeoutMs, refresh: refreshProvider }),
  ]);

  // /provider is deliberately excluded from the error/online verdict: an
  // instance running a stream-share older than the endpoint returns 404, and a
  // plain-M3U deployment has no subscription at all. Neither is a fault, and
  // neither should make an otherwise healthy instance look broken — the UI just
  // omits the subscription block when this is null.
  const firstError = [instanceInfo, status, stats].find((r) => r.status === "rejected");

  return {
    id: instance.id,
    name: instance.name,
    url: instance.url,
    online: instanceInfo.status === "fulfilled" || status.status === "fulfilled",
    error: firstError ? firstError.reason.message : null,
    instance: instanceInfo.status === "fulfilled" ? instanceInfo.value : null,
    status: status.status === "fulfilled" ? status.value : null,
    stats: stats.status === "fulfilled" ? stats.value : null,
    // The instance serves this from its own cache (it refreshes upstream on a
    // slow background timer), so polling it every tick costs the IPTV provider
    // nothing — see fetchProviderInfo for the cold-load exception.
    provider: provider.status === "fulfilled" ? provider.value : null,
  };
}

export async function fetchHistory(instance, { timeoutMs, hours, limit, offset }) {
  return callInstance(instance, "/history", { timeoutMs, query: { hours, limit, offset } });
}

export async function fetchStats(instance, { timeoutMs, hours }) {
  return callInstance(instance, "/stats", { timeoutMs, query: { hours } });
}

export async function fetchUsers(instance, { timeoutMs }) {
  return callInstance(instance, "/users", { timeoutMs });
}

export async function fetchStreams(instance, { timeoutMs }) {
  return callInstance(instance, "/streams", { timeoutMs });
}

export async function fetchUserHistory(instance, username, { timeoutMs, hours, limit, offset }) {
  return callInstance(instance, `/history/${encodeURIComponent(username)}`, {
    timeoutMs,
    query: { hours, limit, offset },
  });
}

// Search is fast and never includes file sizes — stream-share only prefills
// sizes it already has cached, keeping the request cheap across instances.
export async function searchVOD(instance, query, { timeoutMs, username }) {
  return callInstance(instance, "/vod/search", {
    timeoutMs,
    method: "POST",
    body: { username, query },
  });
}

// Suggests live channels by name for the health-check wizard step, so an
// operator doesn't have to already know a raw Xtream stream ID.
export async function searchChannels(instance, query, { timeoutMs }) {
  return callInstance(instance, "/channels", {
    timeoutMs,
    query: { q: query },
  });
}

export async function createVODDownload(instance, { username, streamId, title, type }, { timeoutMs }) {
  return callInstance(instance, "/vod/download", {
    timeoutMs,
    method: "POST",
    body: { username, stream_id: streamId, title, type },
  });
}

// Share links: a channel, movie or episode link that only works inside a time window.
// `username` is the creator label; the instance lists every creator's links
// when it is not given.
export async function listShares(instance, { timeoutMs }) {
  return callInstance(instance, "/shares", { timeoutMs });
}

// kind "vod" shares a movie (vodType "movie") or an episode (vodType "series",
// naming its seriesId); the instance looks up the title itself.
export async function createShare(instance, { username, guest, kind, vodType, seriesId, streamId, startsAt, endsAt }, { timeoutMs }) {
  return callInstance(instance, "/shares", {
    timeoutMs,
    method: "POST",
    body: { username, guest, kind, vod_type: vodType, series_id: seriesId, stream_id: streamId, starts_at: startsAt, ends_at: endsAt },
  });
}

export async function revokeShare(instance, token, { timeoutMs }) {
  return callInstance(instance, `/shares/${encodeURIComponent(token)}`, { timeoutMs, method: "DELETE" });
}

export async function searchShareChannels(instance, query, { timeoutMs }) {
  return callInstance(instance, "/shares/channels", { timeoutMs, query: { q: query } });
}

// IP aliases are per-instance (each instance has its own DB), not shared —
// an alias set on one instance has no effect on another.
export async function fetchIPAliases(instance, { timeoutMs }) {
  return callInstance(instance, "/ip-aliases", { timeoutMs });
}

export async function upsertIPAlias(instance, { ipAddress, alias }, { timeoutMs }) {
  return callInstance(instance, "/ip-aliases", {
    timeoutMs,
    method: "POST",
    body: { ip_address: ipAddress, alias },
  });
}

export async function deleteIPAlias(instance, ipAddress, { timeoutMs }) {
  return callInstance(instance, `/ip-aliases/delete/${encodeURIComponent(ipAddress)}`, {
    timeoutMs,
    method: "POST",
  });
}

// Forces a fresh provider-health probe and reads the verdict, for the VPN
// watchdog. This cannot go through the shared callInstance() above: stream-
// share answers with HTTP 503 (not 200) exactly when the provider is blocked
// or erroring, and the verdict is in the body either way — callInstance's
// generic "any non-2xx is an error, discard the body" behaviour would throw
// away the one response this call actually needs to read. 200 and 503 both
// read normally; anything else really is a failure to reach the instance.
export async function fetchHealth(instance, { timeoutMs }) {
  const url = `${instance.url}/api/internal/health`;

  return withTimeout(timeoutMs, InstanceError, async (signal) => {
    const res = await fetch(url, { headers: { "X-API-Key": instance.apiKey }, signal });

    let body;
    try {
      body = await res.json();
    } catch {
      throw new InstanceError(`Non-JSON response (HTTP ${res.status})`, res.status);
    }

    if (res.status !== 200 && res.status !== 503) {
      throw new InstanceError(body.error || `HTTP ${res.status}`, res.status);
    }

    return { status: body.status || "unknown", detail: body.detail || null };
  });
}

// Asks the instance itself which version it is running. Older stream-share
// releases have no such endpoint (a 404), which the caller treats as "fall
// back to what the image says" rather than as an error worth showing.
export async function fetchVersion(instance, { timeoutMs }) {
  const url = `${instance.url}/api/internal/version`;

  return withTimeout(timeoutMs, InstanceError, async (signal) => {
    const res = await fetch(url, { headers: { "X-API-Key": instance.apiKey }, signal });
    if (!res.ok) throw new InstanceError(`HTTP ${res.status}`, res.status);

    let body;
    try {
      body = await res.json();
    } catch {
      throw new InstanceError(`Non-JSON response (HTTP ${res.status})`, res.status);
    }

    const version = typeof body?.data?.version === "string" ? body.data.version.trim() : "";
    if (!version) throw new InstanceError("Response carried no version", 502);
    return version;
  });
}

// Whether the instance's StreamShare version supports failover; same request
// as fetchVersion, which an old release answers without the flag.
export async function fetchFailoverSupport(instance, { timeoutMs }) {
  const url = `${instance.url}/api/internal/version`;

  return withTimeout(timeoutMs, InstanceError, async (signal) => {
    const res = await fetch(url, { headers: { "X-API-Key": instance.apiKey }, signal });
    if (!res.ok) throw new InstanceError(`HTTP ${res.status}`, res.status);
    const body = await res.json().catch(() => {
      throw new InstanceError(`Non-JSON response (HTTP ${res.status})`, res.status);
    });
    return body?.data?.failover === true;
  });
}

export { InstanceError };

// Verifies a URL + API key pair against a live instance, used by the "Test
// connection" button before an operator commits credentials they have just
// typed. /instance is the cheapest authenticated endpoint that proves both the
// address and the key: it returns the instance's own identity and touches
// neither the database nor the upstream provider.
export async function pingInstance(instance, { timeoutMs = 8000 } = {}) {
  return callInstance(instance, "/instance", { timeoutMs });
}
