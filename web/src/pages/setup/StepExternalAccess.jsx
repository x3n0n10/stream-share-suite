import { useEffect, useState } from "react";
import { Card, Button, ErrorNote, FIELD, OnOffToggle } from "../../components/common.jsx";
import { api } from "../../lib/api.js";
import { describeFailures } from "../../lib/applyToAll.js";
import { useTranslation } from "react-i18next";
import { fieldText } from "../../lib/schemaKeys.js";
import { errorText } from "../../lib/serverText.js";

export default function StepExternalAccess({ instances, onNext, onBack }) {
  const { t } = useTranslation();
  const [byKey, setByKey] = useState(null); // null until seeded
  const [wanted, setWanted] = useState(false); // the yes/no question
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [caddyEnabled, setCaddyEnabled] = useState(null); // null until seeded
  const [caddyDraft, setCaddyDraft] = useState(null); // null until seeded

  useEffect(() => {
    Promise.all(instances.map((i) => api.componentFields("instance", i.key))).then((results) => {
      const seeded = {};
      results.forEach((res, idx) => {
        const byFieldKey = Object.fromEntries(res.fields.map((f) => [f.key, f]));
        seeded[instances[idx].key] = {
          publicBaseUrl: byFieldKey.publicBaseUrl?.value || "",
        };
      });
      setByKey(seeded);
      setWanted((w) => w || Object.values(seeded).some((v) => v.publicBaseUrl));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.stackSettings().then((s) => {
      setCaddyEnabled(s.caddyEnabled);
      if (s.caddyEnabled) setWanted(true);
    });
  }, []);

  useEffect(() => {
    if (!caddyEnabled || caddyDraft) return;
    api.componentFields("caddy").then((r) => {
      const byFieldKey = Object.fromEntries(r.fields.map((f) => [f.key, f]));
      setCaddyDraft({
        tlsMode: byFieldKey.tlsMode?.value || "internal",
        acmeEmail: byFieldKey.acmeEmail?.value || "",
      });
    });
  }, [caddyEnabled, caddyDraft]);

  function patch(key, fields) {
    setByKey((prev) => ({ ...prev, [key]: { ...prev[key], ...fields } }));
  }

  function patchCaddy(fields) {
    setCaddyDraft((prev) => ({ ...prev, ...fields }));
  }

  const caddyValid = !wanted || !caddyEnabled || !caddyDraft || caddyDraft.tlsMode !== "acme" || caddyDraft.acmeEmail.trim();

  async function saveAccessAndContinue() {
    setSaving(true);
    setError(null);
    try {
      // "No" leaves the stored URLs alone and only switches Caddy publishing off.
      if (!wanted) {
        try {
          if (caddyEnabled) await api.saveStackSettings({ caddyEnabled: false });
          onNext();
        } catch (err) {
          setError(errorText(err, t));
        }
        return;
      }
      const targets = instances.map((i) => ({ name: i.displayName }));
      const tasks = instances.map((i) => api.updateStackInstance(i.key, { publicBaseUrl: byKey[i.key].publicBaseUrl }));
      if (caddyEnabled) {
        targets.push({ name: "Caddy" });
        const p = { tlsMode: caddyDraft.tlsMode };
        if (caddyDraft.tlsMode === "acme") p.acmeEmail = caddyDraft.acmeEmail;
        tasks.push(api.saveComponent("caddy", p));
      }
      const results = await Promise.allSettled(tasks);
      const failureMessage = describeFailures(targets, results, t);
      if (failureMessage) {
        setError(failureMessage);
        return;
      }
      onNext();
    } finally {
      setSaving(false);
    }
  }

  async function toggleCaddy(enabled) {
    setError(null);
    try {
      await api.saveStackSettings({ caddyEnabled: enabled });
      setCaddyEnabled(enabled);
    } catch (err) {
      setError(errorText(err, t));
    }
  }

  if (byKey === null || caddyEnabled === null) {
    return (
      <Card className="p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t("setup.access.title")}</h2>
        <p className="mt-5 text-sm text-slate-400">{t("common.loading")}</p>
      </Card>
    );
  }

  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t("setup.access.title")}</h2>
      <p className="mt-1.5 max-w-prose text-sm text-slate-500 dark:text-slate-400">
        {t("setup.access.intro")}
      </p>
      <p className="mt-3 max-w-prose rounded-lg border border-accent-500/30 bg-accent-50/50 px-3 py-2 text-xs text-slate-600 dark:bg-accent-900/20 dark:text-slate-300">
        {t("setup.access.privateNetwork")}
      </p>

      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-sm text-slate-700 dark:text-slate-300">{t("setup.access.use")}</span>
        <OnOffToggle value={wanted} onChange={setWanted} />
      </div>

      {wanted && (
      <div className="wizard-rise">
      <div className="mt-5 flex flex-col gap-6 border-t border-slate-200 pt-5 dark:border-slate-800">
        {instances.map((instance) => {
          const values = byKey[instance.key];
          return (
            <div
              key={instance.key}
              className="border-t border-slate-200 pt-4 first:border-t-0 first:pt-0 dark:border-slate-800"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{instance.displayName}</h3>
              <label className="mt-3 flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{fieldText(t, "instance", "publicBaseUrl", "label")}</span>
                <input
                  className={FIELD}
                  value={values.publicBaseUrl}
                  onChange={(e) => patch(instance.key, { publicBaseUrl: e.target.value })}
                  placeholder="https://tv.example.com/provider-1"
                />
              </label>

            </div>
          );
        })}
      </div>

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          {t("setup.access.caddyTitle")}
        </h3>
        <p className="mt-1 max-w-prose text-xs text-slate-500 dark:text-slate-400">
          {t("setup.access.caddyHelp")}
        </p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-sm text-slate-700 dark:text-slate-300">{t("setup.access.caddyPublish")}</span>
          <OnOffToggle value={caddyEnabled} onChange={toggleCaddy} />
        </div>

        {caddyEnabled && (
          <div className="mt-3">
            {caddyDraft === null ? (
              <p className="text-sm text-slate-400">{t("common.loading")}</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{fieldText(t, "caddy", "tlsMode", "label")}</span>
                  <div className="flex flex-wrap gap-2">
                    {["internal", "acme"].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => patchCaddy({ tlsMode: mode })}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                          caddyDraft.tlsMode === mode
                            ? "bg-accent-600 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {fieldText(t, "caddy", "tlsMode", `options.${mode}`)}
                      </button>
                    ))}
                  </div>
                </label>
                {caddyDraft.tlsMode === "acme" && (
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      {fieldText(t, "caddy", "acmeEmail", "label")}
                    </span>
                    <input
                      className={FIELD}
                      value={caddyDraft.acmeEmail}
                      onChange={(e) => patchCaddy({ acmeEmail: e.target.value })}
                    />
                  </label>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      </div>
      )}

      <div className="mt-6 flex items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        {onBack && (
          <Button tone="ghost" onClick={onBack}>
            {t("common.back")}
          </Button>
        )}
        <div className="ml-auto">
          <Button
            tone="accent"
            onClick={saveAccessAndContinue}
            loading={saving}
            disabled={saving || !caddyValid}
          >
            {t("common.continue")}
          </Button>
        </div>
      </div>
    </Card>
  );
}
