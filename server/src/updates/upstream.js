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

  return {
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
    // With `paths` (prefixes), only commits touching one of them count, for repos
    // whose image is rebuilt only when those change.
    async commitsAhead(repo, sha, branch, paths) {
      const body = await get(`/repos/${repo}/compare/${sha}...${branch}`);
      if (!body) return null;
      let ahead = body.ahead_by > 0;
      // GitHub lists at most 300 files; a longer diff is assumed to touch the image.
      if (ahead && paths && Array.isArray(body.files) && body.files.length < 300) {
        ahead = body.files.some((f) => paths.some((p) => f.filename.startsWith(p)));
      }
      return { ahead, head: await head(repo, branch) };
    },
  };
}
