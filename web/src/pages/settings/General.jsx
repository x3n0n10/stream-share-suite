import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ErrorNote, FIELD, OnOffToggle } from "../../components/common.jsx";
import { api } from "../../lib/api.js";
import { useFormat } from "../../lib/useFormat.js";
import { errorText } from "../../lib/serverText.js";
import { Field, Section } from "./parts.jsx";

function GeneralForm({ settings, onSave, onReload }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormat();
  const [title, setTitle] = useState(settings.general.title);
  const [pollIntervalMs, setPoll] = useState(settings.general.pollIntervalMs);
  const [instanceTimeoutMs, setTimeout_] = useState(settings.general.instanceTimeoutMs);
  const [autoUpdateCheck, setAutoUpdateCheck] = useState(settings.general.autoUpdateCheck !== false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkNote, setCheckNote] = useState(null); // { partial: true } or { error }

  async function checkNow() {
    setChecking(true);
    setCheckNote(null);
    try {
      const result = await api.checkForUpdates();
      setCheckNote(result.complete ? null : { partial: true });
      window.dispatchEvent(new Event("versions:refresh"));
      await onReload();
    } catch (err) {
      setCheckNote({ error: err });
    }
    setChecking(false);
  }

  return (
    <Section
      title={t("settings.general.title")}
      description={t("settings.general.description")}
      footer={
        <Button
          tone="accent"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            await onSave(
              { general: { title, pollIntervalMs: Number(pollIntervalMs), instanceTimeoutMs: Number(instanceTimeoutMs), autoUpdateCheck } }
            );
            setBusy(false);
          }}
        >
          {t("common.save")}
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("settings.general.siteTitle")} hint={t("settings.general.siteTitleHint")}>
          <input className={FIELD} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t("settings.general.poll")} hint={t("settings.general.pollHint")}>
          <input
            className={FIELD}
            type="number"
            value={pollIntervalMs}
            onChange={(e) => setPoll(e.target.value)}
          />
        </Field>
        <Field label={t("settings.general.timeout")} hint={t("settings.general.timeoutHint")}>
          <input
            className={FIELD}
            type="number"
            value={instanceTimeoutMs}
            onChange={(e) => setTimeout_(e.target.value)}
          />
        </Field>
        <Field
          as="div"
          label={t("settings.general.autoCheck")}
          hint={t("settings.general.autoCheckHint")}
        >
          <OnOffToggle value={autoUpdateCheck} onChange={setAutoUpdateCheck} />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button tone="ghost" loading={checking} disabled={!autoUpdateCheck} onClick={checkNow}>
              {t("settings.general.checkNow")}
            </Button>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {settings.general.updateCheckedAt
                ? t("settings.general.lastChecked", { when: formatDateTime(settings.general.updateCheckedAt) })
                : t("settings.general.notChecked")}
            </span>
          </div>
          {checkNote && <span className="text-[11px] text-amber-600 dark:text-amber-400">{checkNote.partial ? t("settings.general.checksFailed") : errorText(checkNote.error, t)}</span>}
        </Field>
      </div>
    </Section>
  );
}

export default function General({ onConfigChanged }) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);

  async function reload() {
    try {
      const current = await api.settings();
      setSettings(current);
      onConfigChanged?.();
    } catch (err) {
      setError(err);
    }
  }

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveSettings(payload) {
    setError(null);
    try {
      await api.saveSettings(payload);
      setSaved(true);
      setTimeout(() => setSaved(null), 2500);
      reload();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      {error && <ErrorNote message={errorText(error, t)} />}
      {saved && <p className="text-xs text-emerald-700 dark:text-emerald-400">{t("settings.generalSaved")}</p>}
      {settings && <GeneralForm settings={settings} onSave={saveSettings} onReload={reload} />}
    </>
  );
}
