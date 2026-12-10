import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, ErrorNote, Toolbar, RefreshButton } from "../../components/common.jsx";
import Segmented from "../../components/Segmented.jsx";
import { useTabParam } from "../../lib/useTabParam.js";
import { useDesktop } from "../../lib/useDesktop.js";
import { usePlan } from "./PlanContext.jsx";
import { useTranslation } from "react-i18next";
import { api } from "../../lib/api.js";
import PlanPanel from "../stack/PlanPanel.jsx";
import InstancesTab from "../stack/InstancesTab.jsx";
import ComponentsTab from "../stack/ComponentsTab.jsx";
import ImportTab from "../stack/ImportTab.jsx";

const TABS = [{ id: "instances" }, { id: "components" }, { id: "import" }];

// Draggable split between the tab content and the plan panel. Both sides
// keep a 380px floor via CSS minmax — that holds even if a width restored
// from localStorage no longer fits a narrower window, no JS re-check needed.
const SPLIT_STORAGE_KEY = "stack.planPanelWidth";
const SPLIT_MIN_PX = 380;
const SPLIT_HANDLE_PX = 16; // matches gap-4, so the resizer track reads as the original column gap

function ColumnResizer({ containerRef, onResize, onResizeEnd }) {
  function handlePointerDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId) || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const raw = e.clientX - rect.left - SPLIT_HANDLE_PX / 2;
    const max = rect.width - SPLIT_HANDLE_PX - SPLIT_MIN_PX;
    onResize(Math.round(Math.min(Math.max(raw, SPLIT_MIN_PX), max)));
  }

  function handlePointerUp(e) {
    e.currentTarget.releasePointerCapture(e.pointerId);
    onResizeEnd();
  }

  return (
    <div
      className="hidden lg:block lg:self-stretch cursor-col-resize border-x-[7.5px] border-transparent bg-clip-content bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
      style={{ touchAction: "none" }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    />
  );
}

export default function StackSettings() {
  const { t } = useTranslation();
  const { reachable, plan, hasJob, busy, refresh, refreshPlan, runJob, openPlan } = usePlan();
  const desktop = useDesktop();
  const [components, setComponents] = useState([]);
  const [settings, setSettings] = useState(null);
  const [instances, setInstances] = useState([]);
  const [portBand, setPortBand] = useState(null);
  const [activeTab, setActiveTab] = useTabParam("instances", TABS.map((tab) => tab.id));
  const [highlight, setHighlight] = useState(false);
  const [params, setParams] = useSearchParams();
  const panelRef = useRef(null);
  const [leftWidth, setLeftWidth] = useState(() => Number(localStorage.getItem(SPLIT_STORAGE_KEY)) || null); // px; null = 1fr
  const splitRef = useRef(null);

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

  // ?plan=1 (the Home update card) opens the plan: the sheet on phone, the
  // side panel on desktop (scrolled to and briefly highlighted).
  useEffect(() => {
    if (!params.get("plan")) return;
    if (!desktop) openPlan();
    else {
      panelRef.current?.scrollIntoView({ block: "center" });
      setHighlight(true);
    }
    setParams((prev) => { const p = new URLSearchParams(prev); p.delete("plan"); return p; }, { replace: true });
  }, [params, setParams, desktop, openPlan]);

  useEffect(() => {
    if (!highlight) return;
    const id = setTimeout(() => setHighlight(false), 2000);
    return () => clearTimeout(id);
  }, [highlight]);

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

  const collapsed = !!plan && plan.summary.changes === 0 && plan.plans.length > 0 && !hasJob;
  const tabOptions = TABS.map((tab) => ({ id: tab.id, label: t(`stack.tabs.${tab.id}`) }));

  return (
    <>
      <Toolbar>
        <Segmented value={activeTab} onChange={setActiveTab} options={tabOptions} className="mr-auto" />
        <Button onClick={openPlan} className="lg:hidden">{t("stack.tabs.plan")}</Button>
        <RefreshButton onClick={() => reload()} />
      </Toolbar>
      {collapsed && (
        <p className="mb-4 hidden text-sm text-[var(--smuted)] lg:block">{t("stack.plan.allMatch")}</p>
      )}

      <div
        ref={splitRef}
        className={collapsed ? "" : "lg:grid lg:items-start"}
        style={collapsed ? undefined : { gridTemplateColumns: `minmax(${SPLIT_MIN_PX}px, ${leftWidth ? `${leftWidth}px` : "1fr"}) ${SPLIT_HANDLE_PX}px minmax(${SPLIT_MIN_PX}px, 1fr)` }}
      >
        <div>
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
        </div>

        {!collapsed && (
          <>
            <ColumnResizer
              containerRef={splitRef}
              onResize={setLeftWidth}
              onResizeEnd={() => {
                if (leftWidth) localStorage.setItem(SPLIT_STORAGE_KEY, leftWidth);
              }}
            />

            <div
              ref={panelRef}
              className={`hidden rounded-2xl transition-shadow lg:sticky lg:top-20 lg:block ${highlight ? "ring-2 ring-accent-500" : ""}`}
            >
              <PlanPanel components={components} />
            </div>
          </>
        )}
      </div>
    </>
  );
}
