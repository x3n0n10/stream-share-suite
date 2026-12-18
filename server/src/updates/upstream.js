// Minimal GitHub client for the update check. `fetch` is injectable so tests
// never touch the network. Every failure (network, timeout, 403, 429, 5xx)
// throws; only a 404 is a meaningful answer.

const API = "https://api.github.com";
const TIMEOUT_MS = 10_000;

export function createUpstream({ fetch = globalThis.fetch, userAgent = "stream-share-suite" } = {}) {
  async function get(pathname) {
    const res = await fetch(`${API}${pathname}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": userAgent,
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${pathname}`);
    return res.json();
  }

  // One head lookup per repo per client, however many commit rows ask.
  const heads = new Map();
  function head(repo, branch) {
    const key = `${repo}@${branch}`;
    if (!heads.has(key)) {
      const p = get(`/repos/${repo}/commits/${branch}`).then((body) => {
        if (!body?.sha) throw new Error(`No head commit for ${key}`);
        return body.sha.slice(0, 7);
      });
      heads.set(key, p);
    }
    return heads.get(key);
  }

  async function registry(url, token, accept) {
    const res = await fetch(url, {
      headers: { Accept: accept, ...(token && { Authorization: `Bearer ${token}` }) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`ghcr.io answered ${res.status}`);
    return res.json();
  }

  return {
    // The full commit a ghcr.io image tag was built from (its
    // org.opencontainers.image.revision label), or null when the tag or label is missing.
    async imageRevision(image, tag) {
      const base = `https://ghcr.io/v2/${image}`;
      const { token } = await registry(`https://ghcr.io/token?scope=repository:${image}:pull`, null, "application/json");
      const INDEX = "application/vnd.oci.image.index.v1+json,application/vnd.docker.distribution.manifest.list.v2+json";
      const MANIFEST = "application/vnd.oci.image.manifest.v1+json,application/vnd.docker.distribution.manifest.v2+json";
      let manifest = await registry(`${base}/manifests/${tag}`, token, `${INDEX},${MANIFEST}`);
      if (manifest?.manifests) {
        const pick = manifest.manifests.find((m) => m.platform?.os !== "unknown") ?? manifest.manifests[0];
        manifest = pick && (await registry(`${base}/manifests/${pick.digest}`, token, MANIFEST));
      }
      if (!manifest?.config?.digest) return null;
      const config = await registry(`${base}/blobs/${manifest.config.digest}`, token, "application/json");
      return config?.config?.Labels?.["org.opencontainers.image.revision"] || null;
    },

    // `git describe` for a commit against the first of `tags` it equals or descends
    // from ("v3.41.0-405-g2c0628e"), or null when it does neither.
    async describe(repo, sha, tags) {
      for (const tag of tags) {
        const body = await get(`/repos/${repo}/compare/${tag}...${sha}`);
        if (body?.status === "identical") return tag;
        if (body?.status === "ahead") return `${tag}-${body.ahead_by}-g${sha}`;
      }
      return null;
    },

    // Tag name of the latest published release, or null when there is none.
    async latestRelease(repo) {
      const body = await get(`/repos/${repo}/releases/latest`);
      return body?.tag_name || null;
    },

    // null when GitHub does not know the commit (e.g. a local dirty build).
    async commitsAhead(repo, sha, branch) {
      const body = await get(`/repos/${repo}/compare/${sha}...${branch}`);
      if (!body) return null;
      return { ahead: body.ahead_by > 0, head: await head(repo, branch) };
    },
  };
}
