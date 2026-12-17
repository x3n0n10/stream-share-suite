import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ConfirmDialog, ErrorNote } from "../../components/common.jsx";
import { api } from "../../lib/api.js";

import { errorText } from "../../lib/serverText.js";
import { Field, Section } from "./parts.jsx";

export default function Backup() {
  const { t } = useTranslation();
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function restore() {
    setConfirming(false);
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      await api.restoreBackup(file);
      setFile(null);
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title={t("settings.backup.title")}
      description={t("settings.backup.description")}
    >
      <div>
        <Button tone="default" onClick={() => window.location.assign("/api/backup")}>
          {t("settings.backup.download")}
        </Button>
      </div>

      <div className="mt-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        <Field
          label={t("settings.backup.restoreLabel")}
          hint={t("settings.backup.restoreHint")}
        >
          <input
            type="file"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-200 dark:text-slate-400 dark:file:bg-slate-800 dark:file:text-slate-300 dark:hover:file:bg-slate-700"
          />
        </Field>
        <div className="mt-3">
          <Button tone="rose" loading={busy} disabled={!file} onClick={() => setConfirming(true)}>
            {t("settings.backup.restore")}
          </Button>
        </div>
      </div>

      {error && <ErrorNote message={errorText(error, t)} />}
      {done && (
        <p className="text-xs text-emerald-700 dark:text-emerald-400">
          {t("settings.backup.restored")}
        </p>
      )}

      <ConfirmDialog
        open={confirming}
        title={t("settings.backup.confirmTitle")}
        body={t("settings.backup.confirmBody")}
        confirmLabel={t("settings.backup.confirm")}
        onConfirm={restore}
        onCancel={() => setConfirming(false)}
      />
    </Section>
  );
}
