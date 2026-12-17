import { useState } from "react";
import { useTranslation } from "react-i18next";
import ChannelSearchInput from "./ChannelSearchInput.jsx";
import { FIELD } from "./common.jsx";

// The health check's probe channel: a name search that fills the stream ID,
// with the ID itself tucked into a small line below. A stream ID can't be
// turned back into a name, so typing one by hand clears the name.
export default function ProbeChannelField({ instanceKey, channel, streamId, onChange }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <ChannelSearchInput
        instanceKey={instanceKey}
        value={channel}
        onChange={(name) => onChange({ channel: name, streamId })}
        pickValue={(m) => m.name}
        onPick={(m) => onChange({ channel: m.name, streamId: `${m.id}.ts` })}
        hideCaption
      />
      {editing ? (
        <div className="w-40">
        <input
          className={FIELD}
          onBlur={() => setEditing(false)}
          value={streamId}
          onChange={(e) => onChange({ channel: "", streamId: e.target.value })}
          placeholder="12345.ts"
          aria-label={t("probeChannel.streamId")}
          autoFocus
        />
        </div>
      ) : (
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {t("probeChannel.streamId")}: {streamId || "—"} ·{" "}
          <button type="button" className="text-accent-600 hover:underline dark:text-accent-400" onClick={() => setEditing(true)}>
            {t("common.edit")}
          </button>
        </span>
      )}
    </div>
  );
}
