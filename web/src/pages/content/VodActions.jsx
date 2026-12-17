import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/common.jsx";
import { IconDownload, IconCopy, IconCheck } from "../../components/Icons.jsx";
import { api } from "../../lib/api.js";
import { copyToClipboard } from "../../lib/clipboard.js";

export const resultKey = (r) => `${r.instance_id}::${r.StreamType}::${r.StreamID}`;

// Per-result download / copy-URL state: key -> { downloading, copying, copied, error }.
export function useVodActions() {
  const [rowState, setRowState] = useState({});

  const patchRow = (key, patch) => setRowState((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));

  // Fetches the download URL for a result and hands it to `use`, tracking `busy` and errors.
  async function withUrl(result, busy, use) {
    const key = resultKey(result);
    patchRow(key, { [busy]: true, error: null });
    try {
      const data = await api.vodDownload(result.instance_id, result.StreamID, result.Title, result.StreamType);
      await use(data.download_url, key);
    } catch (err) {
      patchRow(key, { error: err });
    } finally {
      patchRow(key, { [busy]: false });
    }
  }

  const download = (r) => withUrl(r, "downloading", (url) => window.open(url, "_blank", "noopener"));
  const copyUrl = (r) =>
    withUrl(r, "copying", async (url, key) => {
      await copyToClipboard(url);
      patchRow(key, { copied: true });
      setTimeout(() => patchRow(key, { copied: false }), 2000);
    });

  return { rowState, download, copyUrl };
}

// Download / Copy URL controls for one result.
export default function VodActions({ result, state, onDownload, onCopy }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <Button tone="ghost" loading={state.copying} onClick={() => onCopy(result)}>
        {state.copied ? <IconCheck className="h-3.5 w-3.5" /> : <IconCopy className="h-3.5 w-3.5" />}
        {state.copied ? t("common.copied") : t("vod.copyUrl")}
      </Button>
      <Button tone="ghost" loading={state.downloading} onClick={() => onDownload(result)}>
        <IconDownload className="h-3.5 w-3.5" />
        {t("vod.download")}
      </Button>
    </div>
  );
}
