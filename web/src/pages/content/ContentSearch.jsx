import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Select, Button, Card, EmptyState, ErrorNote, FIELD } from "../../components/common.jsx";
import { IconClose, IconSearch } from "../../components/Icons.jsx";
import LogoLoader from "../../components/LogoLoader.jsx";
import { api } from "../../lib/api.js";
import { streamTypeText } from "../../lib/format.js";
import { errorText } from "../../lib/serverText.js";
import { useConfig } from "../../lib/ConfigContext.jsx";
import { createSequence, groupVod, metaLine, present, shouldSearch, sortLive } from "../../lib/contentSearch.js";
import { useLatestSearch } from "../../lib/useLatestSearch.js";
import Segmented from "../../components/Segmented.jsx";
import VodActions, { resultKey, useVodActions, vodPreset } from "./VodActions.jsx";
import NewShareDialog from "./NewShareDialog.jsx";
import SeriesSheet from "./SeriesSheet.jsx";

const LIVE = { delay: 250, min: 2 };
const VOD = { delay: 600, min: 3 };
const LIMIT = 5;
const NO_INSTANCES = [];
const EMPTY_LIVE = { q: "", rows: [], failed: [], pending: 0 };

function Group({ title, rows, children }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</h2>
      <Card className="divide-y divide-slate-100 dark:divide-slate-800">
        {(all ? rows : rows.slice(0, LIMIT)).map(children)}
        {rows.length > LIMIT && (
          <button
            onClick={() => setAll(!all)}
            className="w-full px-4 py-2.5 text-left text-xs font-medium text-accent-600 hover:underline dark:text-accent-400"
          >
            {all ? t("contentSearch.showLess") : t("contentSearch.showAll", { count: rows.length })}
          </button>
        )}
      </Card>
    </section>
  );
}

const Row = ({ title, meta, instance, children, onClick, stack }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3">
    {/* stack: wide action buttons go under the title on phones instead of squeezing it */}
    <div className={`min-w-0 flex-1 ${stack ? "basis-full sm:basis-0" : ""}`}>
      {onClick ? (
        <button onClick={onClick} className="text-left text-sm font-medium text-slate-900 hover:underline dark:text-white">
          {title}
        </button>
      ) : (
        <p className="text-sm font-medium text-slate-900 dark:text-white">{title}</p>
      )}
      <p className="text-xs text-slate-400">{metaLine([meta, instance])}</p>
    </div>
    {children}
  </div>
);

export default function ContentSearch() {
  const { t } = useTranslation();
  const config = useConfig();
  const instances = useMemo(() => config?.instances ?? NO_INSTANCES, [config?.instances]);
  const [params, setParams] = useSearchParams();
  const q = params.get("q") || "";
  const inputRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const [shareFor, setShareFor] = useState(null); // { instance, channel } or { instance, vod }
  const [openSeries, setOpenSeries] = useState(null); // kept after closing so the sheet animates out with its content
  const [seriesOpen, setSeriesOpen] = useState(false);
  const { rowState, download } = useVodActions();
  const shareVod = (r) => {
    const instance = instances.find((i) => i.id === r.instance_id);
    if (!instance) return;
    setSeriesOpen(false); // one sheet at a time
    setShareFor({ instance, vod: vodPreset(r) });
  };

  const focusSearch = location.state?.focusSearch; // set by the Ctrl/Cmd+K shortcut in Shell
  useEffect(() => {
    if (!focusSearch) return;
    inputRef.current?.focus();
    // Clear it so Back/reload doesn't refocus (and pop the phone keyboard).
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [focusSearch, navigate, location.pathname, location.search]);

  const vod = useLatestSearch(async (query) => ({ ...(await api.vodSearch(query)), q: query }), VOD);

  // Live search: one request per instance, merged in as each answers.
  // shortcut: hand-rolled debounce + sequence, not useLatestSearch, because results merge per instance as each arrives.
  const [live, setLive] = useState(EMPTY_LIVE);
  const liveSeq = useRef(createSequence()).current;
  const liveTimer = useRef(null);

  const runLive = useCallback((query, now) => {
    clearTimeout(liveTimer.current);
    const n = liveSeq.next();
    if (!shouldSearch(query, LIVE.min)) return setLive(EMPTY_LIVE);
    const go = () => {
      const list = instances;
      const text = query.trim();
      const merge = (fn) => liveSeq.isCurrent(n) && setLive((s) => ({ ...s, pending: s.pending - 1, ...fn(s) }));
      setLive({ ...EMPTY_LIVE, q: text, pending: list.length });
      for (const inst of list) {
        api.shareChannels(inst.id, text).then(
          ({ results }) =>
            merge((s) => ({
              rows: [...s.rows, ...(results || []).map((r) => ({ ...r, instance_id: inst.id, instance_name: inst.name, instance: inst }))],
            })),
          (err) => merge((s) => ({ failed: [...s.failed, { name: inst.name, detail: errorText(err, t) }] })),
        );
      }
    };
    if (now) go();
    else liveTimer.current = setTimeout(go, LIVE.delay);
  }, [instances, liveSeq, t]);
  useEffect(() => () => { liveSeq.next(); clearTimeout(liveTimer.current); }, [liveSeq]);

  // Run what ?q= already holds (reload, Back); live re-runs when the instance list arrives.
  const qRef = useRef(q);
  useEffect(() => { qRef.current = q; });
  useEffect(() => runLive(qRef.current, true), [runLive]);
  const { runNow: vodRunNow } = vod;
  useEffect(() => { vodRunNow(qRef.current); }, [vodRunNow]);

  function setQuery(value) {
    setParams((p) => {
      const next = new URLSearchParams(p);
      if (value) next.set("q", value);
      else next.delete("q");
      return next;
    }, { replace: true });
    runLive(value);
    vod.run(value);
  }

  function setInstanceFilter(id) {
    setParams((p) => {
      const next = new URLSearchParams(p);
      if (id) next.set("instance", id);
      else next.delete("instance");
      return next;
    }, { replace: true });
  }

  const text = q.trim();
  // live.q lags q until the debounced search starts, so a stale result set never counts as done.
  const livePending = shouldSearch(q, LIVE.min) && (live.q !== text || live.pending > 0);
  const vodData = vod.results?.q === text ? vod.results : null;
  const vodPending = shouldSearch(q, VOD.min) && !vod.error && (vod.loading || !vodData);
  const vodResults = vodData?.results;
  // One instance filter for all three groups; "" means every instance.
  // A stale ?instance= (instance removed, or only one left) must not hide everything.
  const wanted = params.get("instance") || "";
  const instanceFilter = instances.length > 1 && instances.some((i) => String(i.id) === wanted) ? wanted : "";
  const inFilter = useCallback((r) => !instanceFilter || String(r.instance_id) === instanceFilter, [instanceFilter]);
  const { movies, series } = useMemo(() => groupVod((vodResults || []).filter(inFilter)), [vodResults, inFilter]);
  const liveRows = useMemo(() => (live.q === text ? sortLive(live.rows.filter(inFilter)) : []), [live.rows, live.q, text, inFilter]);
  const instanceOptions = useMemo(() => instances.map((i) => ({ id: String(i.id), label: i.name })), [instances]);
  const notes = [...live.failed, ...(vodData?.errors || []).map((e) => ({ name: e.instanceName, detail: e.error }))];
  const empty = shouldSearch(q, LIVE.min) && !livePending && !vodPending && !liveRows.length && !series.length && !movies.length;

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runLive(q, true);
          vod.runNow(q);
        }}
        className="relative max-w-xl"
      >
        <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          ref={inputRef}
          value={q}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("contentSearch.placeholder")}
          aria-label={t("contentSearch.placeholder")}
          className={`${FIELD} !pl-9 !pr-9 !text-base sm:!text-sm [&::-webkit-search-cancel-button]:appearance-none`}
        />
        {q && (
          <button
            type="button"
            onClick={() => { setQuery(""); inputRef.current?.focus(); }}
            aria-label={t("contentSearch.clear")}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <IconClose className="h-4 w-4" />
          </button>
        )}
      </form>

      {instances.length > 1 && (
        <div className="mt-3 max-w-xl">
          {/* Chips stay readable up to 4 instances; beyond that a dropdown scales better. */}
          {instances.length <= 4 ? (
            <Segmented
              value={instanceFilter}
              onChange={setInstanceFilter}
              options={[{ id: "", label: t("contentSearch.allInstances") }, ...instanceOptions]}
            />
          ) : (
            <Select
              value={instanceFilter}
              onChange={setInstanceFilter}
              ariaLabel={t("contentSearch.instanceFilter")}
              className="w-full !text-base sm:w-auto sm:!text-sm"
              options={[{ value: "", label: t("contentSearch.allInstancesLong") }, ...instanceOptions.map((o) => ({ value: o.id, label: o.label }))]}
            />
          )}
        </div>
      )}

      {notes.length > 0 && (
        <div className="mt-3 space-y-0.5 text-xs text-slate-400">
          {notes.map((n, i) => (
            <p key={i}>{t("contentSearch.instanceFailed", { instance: n.name })}{n.detail && ` ${n.detail}`}</p>
          ))}
        </div>
      )}
      {vod.error && <div className="mt-3"><ErrorNote message={`${t("contentSearch.vodFailed")} ${errorText(vod.error, t)}`} /></div>}

      {!shouldSearch(q, LIVE.min) ? (
        <div className="mt-6">
          <EmptyState title={t("contentSearch.hintTitle")} subtitle={t("contentSearch.hint")} />
        </div>
      ) : (
        <>
          <Group key={`live${text}`} title={t("contentSearch.live")} rows={liveRows}>
            {(r) => (
              <Row key={`${r.instance_id}::${r.streamId}`} title={r.name} meta={r.num ? `#${r.num}` : ""} instance={r.instance_name}>
                <Button tone="ghost" onClick={() => setShareFor({ instance: r.instance, channel: { streamId: r.streamId, name: r.name } })}>{t("contentSearch.share")}</Button>
              </Row>
            )}
          </Group>
          <Group key={`series${text}`} title={t("contentSearch.series")} rows={series}>
            {(s) => (
              <Row
                key={s.key}
                title={s.seriesTitle}
                meta={`${t("contentSearch.seasons", { count: s.seasons.length })} · ${t("vod.episodeCount", { count: s.episodeCount })}`}
                instance={s.instance_name}
                onClick={() => { setOpenSeries(s); setSeriesOpen(true); }}
              />
            )}
          </Group>
          <Group key={`movies${text}`} title={t("contentSearch.movies")} rows={movies}>
            {(m) => {
              const state = rowState[resultKey(m)] || {};
              return (
                <Row
                  key={resultKey(m)}
                  title={m.Title}
                  meta={metaLine([streamTypeText(t, m.StreamType), m.Category, m.Year, present(m.Rating) && `★ ${m.Rating}`, m.Duration])}
                  stack
                  instance={m.instance_name}
                >
                  <VodActions result={m} state={state} onDownload={download} onShare={shareVod} />
                  {state.error && <div className="w-full"><ErrorNote message={errorText(state.error, t)} /></div>}
                </Row>
              );
            }}
          </Group>
          {vodPending && (
            <div className="mt-6 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <LogoLoader className="h-6 w-6" label={t("contentSearch.searchingVod")} />
              {t("contentSearch.searchingVod")}
            </div>
          )}
          {empty && (
            <div className="mt-6">
              <EmptyState title={t("vod.noResults", { query: text })} subtitle={t("vod.noResultsHint")} />
            </div>
          )}
        </>
      )}

      {shareFor && <NewShareDialog open instance={shareFor.instance} channel={shareFor.channel} vod={shareFor.vod} onClose={() => setShareFor(null)} />}
      {openSeries && <SeriesSheet series={openSeries} open={seriesOpen} onClose={() => setSeriesOpen(false)} onShare={shareVod} />}
    </>
  );
}
