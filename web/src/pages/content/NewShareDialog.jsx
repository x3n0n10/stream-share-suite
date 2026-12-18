import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ErrorNote, FIELD } from "../../components/common.jsx";
import ChannelSearchInput from "../../components/ChannelSearchInput.jsx";
import { IconCheck, IconCopy } from "../../components/Icons.jsx";
import { api } from "../../lib/api.js";
import { copyToClipboard } from "../../lib/clipboard.js";
import { QUICK_DURATIONS, defaultWindow, shareType, toDatetimeLocal, validateWindow } from "../../lib/shareLinks.js";
import Segmented from "../../components/Segmented.jsx";
import Sheet from "../../components/Sheet.jsx";
import { errorText } from "../../lib/serverText.js";

const LABEL = "mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400";

// One address of a created link: the full URL with a Copy button, or — when
// the Suite does not know the instance's public address — just the path, with
// Copy disabled rather than handing out an address that would not work.
function AddressRow({ label, hint, url, path }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  async function copy() {
    await copyToClipboard(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div>
      <p className={LABEL}>
        {label} <span className="font-normal text-slate-400">({hint})</span>
      </p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {url || path}
        </code>
        <Button tone="ghost" disabled={!url} onClick={copy}>
          {copied ? <IconCheck className="h-3.5 w-3.5" /> : <IconCopy className="h-3.5 w-3.5" />}
          {copied ? t("common.copied") : t("common.copy")}
        </Button>
      </div>
    </div>
  );
}

// Creates a share link on one instance. Two views: the form, then — once the
// instance has created the link — its addresses. `channel` presets a live
// channel; `vod` ({ streamId, name, vodType, seriesId }) a movie or episode.
export default function NewShareDialog({ open, instance, channel, vod, onClose, onCreated = () => {} }) {
  const { t } = useTranslation();
  const [channelText, setChannelText] = useState("");
  const [picked, setPicked] = useState(null); // { streamId, name }
  const [guest, setGuest] = useState("");
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  // Every opening starts from a clean form with the default window.
  useEffect(() => {
    if (!open) return;
    const w = defaultWindow(Date.now(), !!vod);
    const preset = vod ?? channel;
    setChannelText(preset?.name ?? "");
    setPicked(preset ?? null);
    setGuest("");
    setFrom(toDatetimeLocal(w.startsAt));
    setUntil(toDatetimeLocal(w.endsAt));
    setSaving(false);
    setError(null);
    setCreated(null);
  }, [open, channel, vod]);

  const startsAt = new Date(from);
  const endsAt = new Date(until);
  const windowProblem = from && until ? validateWindow(startsAt, endsAt, Date.now()) : null; // a shareLinks.windowProblem.* suffix
  const canSubmit = !!picked && !!from && !!until && !windowProblem;
  const length = endsAt.getTime() - startsAt.getTime();
  const quick = Object.keys(QUICK_DURATIONS).find((k) => QUICK_DURATIONS[k] === length) ?? null;
  const pickQuick = (k) => {
    const start = Number.isNaN(startsAt.getTime()) ? new Date() : startsAt;
    setUntil(toDatetimeLocal(new Date(start.getTime() + QUICK_DURATIONS[k])));
  };

  async function submit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError(null);
    try {
      const share = await api.createShare(instance.id, {
        guest: guest.trim() || undefined,
        ...(vod && { kind: "vod", vodType: vod.vodType, seriesId: vod.seriesId }),
        streamId: picked.streamId,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      });
      setCreated(share);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  // The list refreshes once the dialog is done with, whichever way it closes.
  function finish() {
    if (created) onCreated(created);
    onClose();
  }

  async function searchChannels(query) {
    const { results } = await api.shareChannels(instance.id, query);
    return (results || []).map((r) => ({ id: r.streamId, name: r.name }));
  }

  return (
    <Sheet open={open} onClose={finish} title={created ? t("shareLinks.dialog.created") : t("shareLinks.dialog.newTitle", { instance: instance.name })}>
        {created ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t("shareLinks.dialog.createdBody", { title: created.title, instance: instance.name })}
            </p>
            <AddressRow
              label={t("shareLinks.dialog.playlistLink")}
              hint={t("shareLinks.dialog.playlistHint")}
              url={created.urls?.playlist}
              path={created.paths.playlist}
            />
            {created.kind === "vod" ? (
              <AddressRow label={t("shareLinks.dialog.directLink")} hint={t("shareLinks.dialog.directHint")} url={created.urls?.vod} path={created.paths.vod} />
            ) : (
              <AddressRow label={t("shareLinks.dialog.streamLink")} hint={t("shareLinks.dialog.streamHint")} url={created.urls?.stream} path={created.paths.stream} />
            )}
            {!created.urls && (
              <ErrorNote message={t("shareLinks.dialog.pathsOnly")} />
            )}
            <div className="flex justify-end">
              <Button onClick={finish}>{t("common.close")}</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className={LABEL}>
                {vod ? t(`shareLinks.type.${shareType({ kind: "vod", vodType: vod.vodType })}`) : t("shareLinks.dialog.channel")}
              </label>
              <ChannelSearchInput
                instanceKey={instance.id}
                value={channelText}
                onChange={(text) => {
                  setChannelText(text);
                  setPicked(null);
                }}
                search={searchChannels}
                pickValue={(match) => match.name}
                onPick={(match) => setPicked({ streamId: match.id, name: match.name })}
                placeholder={t("shareLinks.dialog.channelPlaceholder")}
                autoFocus={!channel && !vod}
                readOnly={!!channel || !!vod}
              />
            </div>
            <div>
              <label className={LABEL}>{t("shareLinks.dialog.guest")}</label>
              <input
                className={FIELD}
                type="text"
                maxLength={40}
                placeholder={t("shareLinks.dialog.guestPlaceholder")}
                value={guest}
                onChange={(e) => setGuest(e.target.value)}
              />
            </div>
            <div>
              <label className={LABEL}>{t("shareLinks.dialog.lasts")}</label>
              <Segmented
                value={quick}
                onChange={pickQuick}
                options={Object.keys(QUICK_DURATIONS).map((k) => ({ id: k, label: t(`shareLinks.dialog.quick.${k}`) }))}
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="min-w-0 flex-1">
                <label className={LABEL}>{t("shareLinks.dialog.from")}</label>
                <input className={`${FIELD} min-w-0`} type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="min-w-0 flex-1">
                <label className={LABEL}>{t("shareLinks.dialog.until")}</label>
                <input className={`${FIELD} min-w-0`} type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} />
              </div>
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-500">
              {t("shareLinks.dialog.limits")}
            </p>
            {windowProblem && <ErrorNote message={t(`shareLinks.windowProblem.${windowProblem}`)} />}
            {error && <ErrorNote message={errorText(error, t)} />}
            <div className="flex justify-end gap-2">
              <Button tone="ghost" onClick={finish}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" loading={saving} disabled={!canSubmit}>
                {t("shareLinks.dialog.create")}
              </Button>
            </div>
          </form>
        )}
    </Sheet>
  );
}
