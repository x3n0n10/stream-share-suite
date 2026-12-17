import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/common.jsx";
import { IconDownload } from "../../components/Icons.jsx";
import { api } from "../../lib/api.js";

export const resultKey = (r) => `${r.instance_id}::${r.StreamType}::${r.StreamID}`;

// Per-result download state: key -> { downloading, error }.
export function useVodActions() {
  const [rowState, setRowState] = useState({});

  const patchRow = (key, patch) => setRowState((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));

  // Fetches the download URL for a result and opens it, tracking errors.
  async function download(result) {
    const key = resultKey(result);
    patchRow(key, { downloading: true, error: null });
    try {
      const data = await api.vodDownload(result.instance_id, result.StreamID, result.Title, result.StreamType);
      window.open(data.download_url, "_blank", "noopener");
    } catch (err) {
      patchRow(key, { error: err });
    } finally {
      patchRow(key, { downloading: false });
    }
  }

  return { rowState, download };
}

// The share link preset for a movie or episode search result (see NewShareDialog).
export const vodPreset = (r) => ({ streamId: r.StreamID, name: r.Title, vodType: r.StreamType === "series" ? "series" : "movie", seriesId: r.SeriesID });

// Share / Download controls for one result.
export default function VodActions({ result, state, onDownload, onShare }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <Button tone="ghost" onClick={() => onShare(result)}>
        {t("contentSearch.share")}
      </Button>
      <Button tone="ghost" loading={state.downloading} onClick={() => onDownload(result)}>
        <IconDownload className="h-3.5 w-3.5" />
        {t("vod.download")}
      </Button>
    </div>
  );
}
