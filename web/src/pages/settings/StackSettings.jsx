import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, ErrorNote, Toolbar, RefreshButton } from "../../components/common.jsx";
import Segmented from "../../components/Segmented.jsx";
import { useTabParam } from "../../lib/useTabParam.js";
import { usePlan } from "./PlanContext.jsx";
import { useTranslation } from "react-i18next";
import { api } from "../../lib/api.js";
import InstancesTab from "../stack/InstancesTab.jsx";
import ComponentsTab from "../stack/ComponentsTab.jsx";
import ImportTab from "../stack/ImportTab.jsx";

const TABS = [{ id: "instances" }, { id: "components" }, { id: "import" }];

export default function StackSettings() {
  const { t } = useTranslation();
  const { reachable, plan, busy, sheetOpen, refresh, refreshPlan, runJob, openPlan } = usePlan();
  const changes = plan?.summary.changes ?? 0;
  // The change count the user last saw in the plan; the Plan button wiggles until they open it.
  const [seenChanges, setSeenChanges] = useState(0);
  useEffect(() => {
    if (sheetOpen) setSeenChanges(changes);
  }, [sheetOpen, changes]);
  const nudge = changes > 0 && changes !== seenChanges;
  const [components, setComponents] = useState([]);
  const [settings, setSettings] = useState(null);
  const [instances, setInstances] = useState([]);
  const [portBand, setPortBand] = useState(null);
  const [activeTab, setActiveTab] = useTabParam("instances", TABS.map((tab) => tab.id));
  const [params, setParams] = useSearchParams();

  // The provider already fetches the plan on mount; later reloads re-check it.
  const reload = useCallback(async (withPlan = true) => {
    const [list, stackSettings, instanceList] = await Promise.all([
      api.stackComponents().catch(() => ({ components: [] })),
      api.stackSettings().catch(() => null),
      api.stackInstances().catch(() => ({ instances: [], portBand: null })),
    ]);
    setComponents(list.components);
    setSettings(stackSettings);
    setInstances(instanceList.instances);
    setPortBand(instanceList.portBand);
    if (withPlan) await refresh();
  }, [refresh]);

  useEffect(() => {
    reload(false);
  }, [reload]);

  // ?plan=1 (the Home update card) opens the plan sheet / dialog.
  useEffect(() => {
    if (!params.get("plan")) return;
    openPlan();
    setParams((prev) => { const p = new URLSearchParams(prev); p.delete("plan"); return p; }, { replace: true });
  }, [params, setParams, openPlan]);

  async function saveSettings(patch) {
    const next = await api.saveStackSettings(patch);
    setSettings(next);
    await reload();
  }

  async function addInstance(patch) {
    await api.createStackInstance(patch);
    await reload();
  }

  async function editInstance(key, patch) {
    await api.updateStackInstance(key, patch);
    await reload();
  }

  async function removeInstance(key, opts) {
    await runJob(() => api.removeStackInstance(key, opts));
    await reload();
  }

  if (reachable === false) {
    return (
      <>
        <Toolbar>
          <RefreshButton onClick={() => reload()} />
        </Toolbar>
        <ErrorNote message={t("stack.dockerUnreachable")} />
      </>
    );
  }

  const tabOptions = TABS.map((tab) => ({ id: tab.id, label: t(`stack.tabs.${tab.id}`) }));

  return (
    <>
      <Toolbar>
        <Segmented value={activeTab} onChange={setActiveTab} options={tabOptions} className="mr-auto" />
        {/* key replays the wiggle each time the number of pending changes goes up or down */}
        <Button key={changes} tone={changes > 0 ? "accent" : undefined} className={nudge ? "animate-wiggle" : ""} onClick={openPlan}>
          {t("stack.tabs.plan")}{changes > 0 && ` · ${changes}`}
        </Button>
        <RefreshButton onClick={() => reload()} />
      </Toolbar>

      {activeTab === "instances" && (
        <InstancesTab
          settings={settings}
          onSaveSettings={saveSettings}
          instances={instances}
          portBand={portBand}
          containerPrefix={settings?.containerPrefix || ""}
          busy={busy}
          onAdd={addInstance}
          onEdit={editInstance}
          onConfirmRemove={removeInstance}
          onPull={(key) => runJob(() => api.pullComponent("instance", key))}
          onPullAll={() => runJob(() => api.pullAllInstances())}
          onRestored={() => reload()}
        />
      )}
      {activeTab === "components" && (
        <ComponentsTab
          components={components}
          settings={settings}
          onSaveSettings={saveSettings}
          busy={busy}
          onSaved={refreshPlan}
          plan={plan}
          onApplyTakeover={(kind) => runJob(() => api.applyComponent(kind, { takeover: true }))}
          onPull={(kind) => runJob(() => api.pullComponent(kind))}
        />
      )}
      {activeTab === "import" && <ImportTab onImported={() => reload()} />}
    </>
  );
}
