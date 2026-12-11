export const shouldSearch = (query, min) => query.trim().length >= min;

const collator = new Intl.Collator();
const byText = (a, b) => collator.compare(a || "", b || "");
const byTitleThenInstance = (title) => (a, b) => byText(title(a), title(b)) || byText(a.instance_name, b.instance_name);

// stream-share returns one VODResult per episode, so series are rebuilt here:
// one entry per instance + series title, with episodes bucketed by season.
export function groupVod(results) {
  const movies = [];
  const byKey = new Map();
  for (const r of results) {
    if (r.StreamType !== "series") {
      movies.push(r);
      continue;
    }
    const seriesTitle = r.SeriesTitle || r.Title;
    const key = `${r.instance_id}::series::${seriesTitle}`;
    let s = byKey.get(key);
    if (!s) {
      s = { key, seriesTitle, instance_id: r.instance_id, instance_name: r.instance_name, seasons: [], episodeCount: 0 };
      byKey.set(key, s);
    }
    const season = r.Season || 0;
    let bucket = s.seasons.find((x) => x.season === season);
    if (!bucket) s.seasons.push((bucket = { season, episodes: [] }));
    bucket.episodes.push(r);
    s.episodeCount += 1;
  }
  const series = [...byKey.values()];
  for (const s of series) {
    s.seasons.sort((a, b) => a.season - b.season);
    for (const b of s.seasons) b.episodes.sort((a, c) => (a.Episode || 0) - (c.Episode || 0));
  }
  movies.sort(byTitleThenInstance((m) => m.Title));
  series.sort(byTitleThenInstance((s) => s.seriesTitle));
  return { movies, series };
}

export const sortLive = (rows) => [...rows].sort(byTitleThenInstance((r) => r.name));

// Stale-response guard: only the most recent next() is current.
export function createSequence() {
  let n = 0;
  return { next: () => ++n, isCurrent: (i) => i === n };
}

// Providers send missing fields as "<nil>"/"null"; treat those as absent.
export const present = (v) => v != null && !/^(<nil>|null|undefined)?$/i.test(String(v).trim());

export const metaLine = (parts) => parts.filter(present).join(" · ");
