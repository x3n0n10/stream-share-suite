import { useEffect, useState } from "react";
import { Card, Button, ErrorNote, FIELD, OnOffToggle } from "../../components/common.jsx";
import { api } from "../../lib/api.js";
import { describeFailures } from "../../lib/applyToAll.js";
import { useTranslation } from "react-i18next";
import Segmented from "../../components/Segmented.jsx";
import { errorText } from "../../lib/serverText.js";

export default function StepFeatures({ instances, onNext, onBack }) {
  const { t } = useTranslation();
  const [byKey, setByKey] = useState(null); // null until seeded
  const [wanted, setWanted] = useState(false); // the yes/no question; off by default
  const [root, setRoot] = useState("");
  const [savedRoot, setSavedRoot] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all(instances.map((i) => api.componentFields("instance", i.key))).then((results) => {
      const seeded = {};
      results.forEach((res, idx) => {
        const values = Object.fromEntries(res.fields.map((f) => [f.key, f.value]));
        seeded[instances[idx].key] = {
          vodCacheEnabled: values.vodCacheEnabled === "true",
          catchupEnabled: values.catchupEnabled === "true",
          catalogStorage: values.catalogStorage || "memory",
        };
      });
      setByKey(seeded);
      setWanted(Object.values(seeded).some((v) => v.vodCacheEnabled || v.catchupEnabled));
    });
    api.stackSettings().then((st) => {
      setRoot(st.cacheRoot || "");
      setSavedRoot(st.cacheRoot || "");
    }, () => {});
    // Runs once, when this step is first shown — the instance list doesn't
    // change while this step is on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function patch(key, fields) {
    setByKey((prev) => ({ ...prev, [key]: { ...prev[key], ...fields } }));
  }

  // A disk catalogue lives in the cache folder too, so the folder is needed then.
  const anyDisk = byKey !== null && Object.values(byKey).some((v) => v.catalogStorage === "disk");
  const needsRoot = wanted || anyDisk;

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      // Instances already caching under the old folder stay there; moving them
      // is a deliberate choice made in Settings, never a side effect here.
      if (needsRoot && root.trim() !== savedRoot) {
        try {
          await api.saveStackSettings({ cacheRoot: root, keepExisting: true });
        } catch (err) {
          setError(errorText(err, t));
          return;
        }
      }
      const results = await Promise.allSettled(
        instances.map((i) => {
          // Answering "no" switches caching off everywhere.
          const values = wanted ? byKey[i.key] : { ...byKey[i.key], vodCacheEnabled: false, catchupEnabled: false };
          return api.updateStackInstance(i.key, {
            vodCacheEnabled: values.vodCacheEnabled ? "true" : "false",
            catchupEnabled: values.catchupEnabled ? "true" : "false",
            catalogStorage: values.catalogStorage,
          });
        })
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
      onNext();
    } finally {
      setSaving(false);
    }
  }

  if (byKey === null) {
    return (
      <Card className="p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t("setup.features.title")}</h2>
        <p className="mt-5 text-sm text-slate-400">{t("common.loading")}</p>
      </Card>
    );
  }

  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t("setup.features.title")}</h2>
      <p className="mt-1.5 max-w-prose text-sm text-slate-500 dark:text-slate-400">
        {t("setup.features.intro")}
      </p>

      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-sm text-slate-700 dark:text-slate-300">{t("setup.features.use")}</span>
        <OnOffToggle value={wanted} onChange={setWanted} />
      </div>

      {wanted && (
      <div className="wizard-rise mt-5 border-t border-slate-200 pt-5 dark:border-slate-800">
      <div className="flex flex-col gap-5">
        {instances.map((instance) => {
          const values = byKey[instance.key];
          return (
            <div
              key={instance.key}
              className="border-t border-slate-200 pt-4 first:border-t-0 first:pt-0 dark:border-slate-800"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{instance.displayName}</h3>
              <div className="mt-2 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-slate-700 dark:text-slate-300">{t("setup.features.vodCache")}</span>
                  <OnOffToggle
                    value={values.vodCacheEnabled}
                    onChange={(vodCacheEnabled) => patch(instance.key, { vodCacheEnabled })}
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-slate-700 dark:text-slate-300">
                    {t("setup.features.catchup")}
                  </span>
                  <OnOffToggle
                    value={values.catchupEnabled}
                    onChange={(catchupEnabled) => patch(instance.key, { catchupEnabled })}
                  />
                </div>
              </div>

            </div>
          );
        })}
      </div>
      </div>
      )}

      <div className="mt-5 border-t border-slate-200 pt-5 dark:border-slate-800">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t("setup.features.catalog")}</h3>
        <p className="mt-1 max-w-prose text-xs text-slate-500 dark:text-slate-400">{t("setup.features.catalogHelp")}</p>
        <div className="mt-3 flex flex-col gap-2">
          {instances.map((instance) => (
            <div key={instance.key} className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-700 dark:text-slate-300">{instance.displayName}</span>
              <Segmented
                value={byKey[instance.key].catalogStorage}
                onChange={(catalogStorage) => patch(instance.key, { catalogStorage })}
                options={[
                  { id: "memory", label: t("setup.features.memory") },
                  { id: "disk", label: t("setup.features.disk") },
                ]}
              />
            </div>
          ))}
        </div>
      </div>

      {needsRoot && (
      <div className="wizard-rise mt-5 border-t border-slate-200 pt-5 dark:border-slate-800">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{t("setup.features.root")}</span>
        <input
          className={FIELD}
          value={root}
          placeholder={t("setup.features.rootPlaceholder")}
          onChange={(e) => setRoot(e.target.value)}
        />
        <span className="text-[11px] text-slate-400 dark:text-slate-500">{t("setup.features.rootHelp")}</span>
      </label>
      </div>
      )}

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      <div className="mt-5 flex items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        {onBack && (
          <Button tone="ghost" onClick={onBack}>
            {t("common.back")}
          </Button>
        )}
        <div className="ml-auto">
          <Button tone="accent" onClick={submit} loading={saving} disabled={saving}>
            {t("common.continue")}
          </Button>
        </div>
      </div>
    </Card>
  );
}
