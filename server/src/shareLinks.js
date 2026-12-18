// Shapes a stream-share instance's share links for the Suite's API.
//
// The instance puts its own `urls` on each share, built from the request it
// saw — from here that is the internal address the Suite reaches it on, which
// is useless to a guest. Addresses are therefore built from the instance's
// public base URL instead, or reported as paths only when that is unknown.

// Live links have a `stream`, VOD links (movie or episode) a direct `vod` file.
export function shareAddresses(publicBaseUrl, token, kind = "live") {
  const paths =
    kind === "vod"
      ? { playlist: `/share/${token}.m3u`, vod: `/share/${token}/vod` }
      : { playlist: `/share/${token}.m3u`, stream: `/share/${token}/live.ts` };
  const base = String(publicBaseUrl || "").replace(/\/+$/, "");
  const urls = base ? Object.fromEntries(Object.entries(paths).map(([k, p]) => [k, base + p])) : null;
  return { paths, urls };
}

export function shapeShare(raw, publicBaseUrl) {
  // Instances older than VOD shares send no kind: their links are live.
  const kind = raw.kind || "live";
  return {
    token: raw.token,
    kind,
    vodType: raw.vod_type || "",
    streamId: raw.stream_id,
    title: raw.title,
    createdBy: raw.created_by,
    guest: raw.guest || "",
    startsAt: raw.starts_at,
    endsAt: raw.ends_at,
    revokedAt: raw.revoked_at || null,
    createdAt: raw.created_at,
    state: raw.state,
    ...shareAddresses(publicBaseUrl, raw.token, kind),
  };
}
