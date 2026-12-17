import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorNote } from "../../components/common.jsx";
import Segmented from "../../components/Segmented.jsx";
import Sheet from "../../components/Sheet.jsx";
import { pad } from "../../lib/shareLinks.js";
import { present } from "../../lib/contentSearch.js";
import { errorText } from "../../lib/serverText.js";
import VodActions, { resultKey, useVodActions } from "./VodActions.jsx";

const MAX_SEGMENTS = 4;

// Keyed by series by the caller, so the season and per-episode state reset per series.
function Body({ series, onShare }) {
  const { t } = useTranslation();
  const { rowState, download } = useVodActions();
  const [season, setSeason] = useState(series.seasons[0]?.season);
  const current = series.seasons.find((s) => s.season === season);
  const options = series.seasons.map((s) => ({
    id: s.season,
    label: s.season === 0 ? t("contentSearch.specials") : t("contentSearch.season", { count: s.season }),
  }));

  return (
    <>
      <p className="-mt-2 mb-3 text-xs text-slate-400">{series.instance_name}</p>
      {options.length > 1 && (
        <Segmented value={season} onChange={setSeason} options={options} scroll={options.length > MAX_SEGMENTS} className="mb-3" />
      )}
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {current?.episodes.map((ep) => {
          const state = rowState[resultKey(ep)] || {};
          return (
            <div key={resultKey(ep)} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
              <div className="min-w-0 flex-1 basis-full sm:basis-0">
                <p className="text-sm font-medium">
                  {`E${pad(ep.Episode || 0)}`}
                  {present(ep.EpisodeTitle) ? ` · ${ep.EpisodeTitle}` : ""}
                </p>
                {present(ep.Size) && <p className="text-xs text-slate-400">{ep.Size}</p>}
              </div>
              <VodActions result={ep} state={state} onDownload={download} onShare={onShare} />
              {state.error && <div className="w-full"><ErrorNote message={errorText(state.error, t)} /></div>}
            </div>
          );
        })}
      </div>
    </>
  );
}

export default function SeriesSheet({ series, open, onClose, onShare }) {
  return (
    <Sheet open={open} onClose={onClose} title={series.seriesTitle}>
      <Body key={series.key} series={series} onShare={onShare} />
    </Sheet>
  );
}
