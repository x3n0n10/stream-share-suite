import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Card, Button, ErrorNote, FIELD, OnOffToggle } from "./common.jsx";
import Sheet from "./Sheet.jsx";
import ChannelSearchInput from "./ChannelSearchInput.jsx";
import ListInput from "./ListInput.jsx";
import { api } from "../lib/api.js";
import { describeFailures } from "../lib/applyToAll.js";
import { useTranslation } from "react-i18next";
import { errorText } from "../lib/serverText.js";

// Shown after an apply leaves the stack with no pending changes, while the VPN
// is on and some instance has no health check yet. The probe channel can only
// be picked from a running instance, which is why this isn't a wizard step.
const DISMISS_KEY = "healthNudgeDismissed";

const HealthNudgeContext = createContext({ instances: null, dismiss: () => {} });

// Decides once, above the routes, whether the nudge shows: the Home card and
// the sidebar "!" badge both read it, so dismissing hides both at once.
export function HealthNudgeProvider({ children }) {
  const [instances, setInstances] = useState(null);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === "1");

  useEffect(() => {
    if (dismissed) return;
    Promise.all([api.stackSettings(), api.stackPlan(), api.stackInstances()])
      .then(async ([settings, plan, { instances: list }]) => {
        if (!settings.vpnEnabled || plan.summary.changes > 0 || list.length === 0) return;
        const fields = await Promise.all(list.map((i) => api.componentFields("instance", i.key)));
        const missing = fields.some((r) => r.fields.find((f) => f.key === "healthCheckEnabled")?.value !== "true");
        if (missing) setInstances(list);
      })
      .catch(() => {});
  }, [dismissed]);

  const value = useMemo(() => ({
    instances: dismissed ? null : instances,
    dismiss: () => {
      localStorage.setItem(DISMISS_KEY, "1");
      setDismissed(true);
    },
  }), [dismissed, instances]);
  return <HealthNudgeContext.Provider value={value}>{children}</HealthNudgeContext.Provider>;
}

export function useHealthNudge() {
  return useContext(HealthNudgeContext);
}

export default function HealthSetupCard() {
  const { t } = useTranslation();
  const { instances, dismiss } = useHealthNudge();
  const [open, setOpen] = useState(false);

  if (!instances) return null;

  return (
    <>
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-medium">{t("healthNudge.title")}</p>
          <p className="mt-0.5 max-w-prose text-xs text-slate-500 dark:text-slate-400">{t("healthNudge.body")}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button tone="ghost" onClick={dismiss}>{t("healthNudge.dismiss")}</Button>
          <Button tone="accent" onClick={() => setOpen(true)}>{t("healthNudge.action")}</Button>
        </div>
      </Card>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("healthNudge.title")}>
        {open && <HealthSetupForm instances={instances} onDone={dismiss} />}
      </Sheet>
    </>
  );
}

function HealthSetupForm({ instances, onDone }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(null); // null until seeded; then key -> bool
  const [streamIds, setStreamIds] = useState({}); // key -> string
  const [checkTimes, setCheckTimes] = useState(null); // null until seeded
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  function setStreamId(key, value) {
    setStreamIds((prev) => ({ ...prev, [key]: value }));
  }

  const [channels, setChannels] = useState({});

  useEffect(() => {
    Promise.all(instances.map((i) => api.componentFields("instance", i.key))).then((results) => {
      const seededSelected = {};
      const seededStreamIds = {};
      const seededChannels = {};
      results.forEach((res, idx) => {
        const byFieldKey = Object.fromEntries(res.fields.map((f) => [f.key, f]));
        const key = instances[idx].key;
        seededSelected[key] = byFieldKey.healthCheckEnabled?.value === "true";
        seededStreamIds[key] = byFieldKey.healthCheckStreamId?.value || "";
        seededChannels[key] = byFieldKey.healthCheckChannelName?.value || "";
      });
      setSelected(seededSelected);
      setStreamIds(seededStreamIds);
      setChannels(seededChannels);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.watchdogSettings().then((s) => setCheckTimes(s.checkTimes));
  }, []);

  function toggle(key, value) {
    setSelected((prev) => ({ ...prev, [key]: value }));
  }

  const loaded = selected !== null && checkTimes !== null;
  const chosen = loaded ? instances.filter((i) => selected[i.key]) : [];
  const allStreamIdsFilled = chosen.every((i) => (streamIds[i.key] || "").trim());

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      // Patch every instance, not just the chosen ones — an instance the
      // user just unchecked still needs healthCheckEnabled: false sent, or
      // turning health checks back off would never actually persist.
      const results = await Promise.allSettled(
        instances.map((i) =>
          api.updateStackInstance(i.key, {
            healthCheckEnabled: selected[i.key] ? "true" : "false",
            ...(selected[i.key] ? { healthCheckStreamId: streamIds[i.key], healthCheckChannelName: channels[i.key] || "" } : {}),
          })
        )
      );
      const failureMessage = describeFailures(
        instances.map((i) => ({ name: i.displayName })),
        results,
        t
      );
      if (failureMessage) {
        setError(failureMessage);
        return;
      }
      await api.saveWatchdogSettings(
        chosen.length > 0 ? { enabled: true, checkTimes } : { enabled: false }
      );
      onDone();
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setSaving(false);
    }
  }

  if (!loaded) return <p className="mt-4 text-sm text-slate-400">{t("common.loading")}</p>;

  return (
    <div>
      <p className="mt-2 max-w-prose text-sm text-slate-500 dark:text-slate-400">
        {t("healthNudge.intro")}
      </p>

      <div className="mt-5 flex flex-col gap-2">
        {instances.map((instance) => (
          <div key={instance.key} className="flex items-center justify-between gap-3">
            <span className="text-sm text-slate-700 dark:text-slate-300">{instance.displayName}</span>
            <OnOffToggle
              value={!!selected[instance.key]}
              onChange={(value) => toggle(instance.key, value)}
            />
          </div>
        ))}
      </div>

      {chosen.length > 0 && (
        <div className="mt-5 border-t border-slate-200 pt-5 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t("healthNudge.probeTitle")}</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t("healthNudge.probeHelp")}
          </p>
          <div className="mt-3 flex flex-col gap-3">
            {chosen.map((instance) => (
              // A <div>, not <label> — ChannelSearchInput is more than one
              // control (input + dropdown + caption), and some browsers
              // (Safari) paint a hover highlight across a whole label's box
              // when any wrapped control is hovered (same reasoning as
              // SchemaForm.jsx's FieldInput).
              <div key={instance.key} className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t("healthNudge.channel", { name: instance.displayName })}
                </span>
                <ChannelSearchInput
                  instanceKey={instance.key}
                  value={channels[instance.key] || ""}
                  onChange={(value) => setChannels((prev) => ({ ...prev, [instance.key]: value }))}
                  pickValue={(m) => m.name}
                  onPick={(m) => setStreamId(instance.key, `${m.id}.ts`)}
                />
                <span className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t("healthNudge.streamId", { name: instance.displayName })}
                </span>
                <input
                  className={FIELD}
                  value={streamIds[instance.key] || ""}
                  onChange={(e) => setStreamId(instance.key, e.target.value)}
                  placeholder="12345.ts"
                />
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {t("healthNudge.checkTimes")}
            </span>
            <ListInput value={checkTimes} onChange={setCheckTimes} itemType="time" sort ariaLabel={t("healthNudge.checkTimesLabel")} />
          </div>
        </div>
      )}

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      <div className="mt-5 flex items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div className="ml-auto">
          <Button
            tone="accent"
            onClick={submit}
            loading={saving}
            disabled={saving || chosen.length === 0 || !allStreamIdsFilled}
          >
            {t("common.save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
