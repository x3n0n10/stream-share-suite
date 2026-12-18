import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api.js";
import { useJobPolling } from "../../lib/useJobPolling.js";

const PlanContext = createContext(null);
// The job changes every 500ms while it runs, so it gets its own context.
const PlanJobContext = createContext(null);
export const usePlan = () => useContext(PlanContext);
export const usePlanJob = () => useContext(PlanJobContext);

// Lives in SettingsLayout, so the plan is only polled while Settings is open.
export function PlanProvider({ pollIntervalMs = 15000, children }) {
  const [reachable, setReachable] = useState(null);
  const [plan, setPlan] = useState(null);
  const [planError, setPlanError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const refreshPlan = useCallback(async () => {
    try {
      const next = await api.stackPlan();
      // Keep the old object when nothing changed so consumers don't re-render per poll.
      setPlan((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      setPlanError(null);
    } catch (err) {
      setPlan(null);
      setPlanError(err);
    }
  }, []);

  // Docker check + plan: on mount and on manual refresh.
  const refresh = useCallback(async () => {
    const status = await api.dockerStatus().catch(() => ({ reachable: false }));
    setReachable(status.reachable);
    if (status.reachable) await refreshPlan();
  }, [refreshPlan]);

  const { job, setJob, poll: pollJob } = useJobPolling(api.job, 500, () => {
    setBusy(false);
    refreshPlan();
    // A pull may have cleared an update: re-read versions now, not on the next minute's poll.
    window.dispatchEvent(new Event("versions:refresh"));
  });

  useEffect(() => {
    refresh();
  }, [refresh]);

  // A container's status can keep settling after a job finishes (a health
  // check's start_period, say), so the plan is polled, not fetched once.
  useEffect(() => {
    if (!reachable) return;
    const id = setInterval(refreshPlan, pollIntervalMs);
    return () => clearInterval(id);
  }, [reachable, refreshPlan, pollIntervalMs]);

  const runJob = useCallback(
    async (start) => {
      setBusy(true);
      setJob(null);
      try {
        const { jobId } = await start();
        pollJob(jobId);
      } catch (err) {
        setBusy(false);
        setJob({ status: "failed", failure: err, log: [] }); // errorText keeps validation lists translatable
      }
    },
    [setJob, pollJob],
  );

  const openPlan = useCallback(() => setSheetOpen(true), []);
  const closePlan = useCallback(() => setSheetOpen(false), []);
  const hasJob = job != null;

  const value = useMemo(
    () => ({ reachable, plan, planError, hasJob, busy, sheetOpen, openPlan, closePlan, refresh, refreshPlan, runJob }),
    [reachable, plan, planError, hasJob, busy, sheetOpen, openPlan, closePlan, refresh, refreshPlan, runJob],
  );
  return (
    <PlanContext.Provider value={value}>
      <PlanJobContext.Provider value={job}>{children}</PlanJobContext.Provider>
    </PlanContext.Provider>
  );
}
