import { useTranslation } from "react-i18next";
import Sheet from "../../components/Sheet.jsx";
import { Button } from "../../components/common.jsx";
import PlanPanel from "../stack/PlanPanel.jsx";
import { useEffect } from "react";
import { useDesktop } from "../../lib/useDesktop.js";
import { usePlan, usePlanJob } from "./PlanContext.jsx";

function DoneButton() {
  const { t } = useTranslation();
  const { closePlan } = usePlan();
  const job = usePlanJob();
  if (job?.status !== "success") return null;
  return (
    <div className="mt-4 flex justify-end">
      <Button tone="accent" onClick={closePlan}>
        {t("stack.plan.done")}
      </Button>
    </div>
  );
}

// Phone only: unsaved-changes bar above the tab bar, opening the plan sheet.
export default function PlanBar() {
  const { t } = useTranslation();
  const { plan, busy, sheetOpen, openPlan, closePlan } = usePlan();
  const desktop = useDesktop();
  // A job started from anywhere in Settings shows its log in the sheet on phone.
  useEffect(() => {
    if (busy && !desktop) openPlan();
  }, [busy, desktop, openPlan]);
  const count = plan?.summary.changes ?? 0;
  return (
    <>
      {count > 0 && (
        <>
          <div className="h-12 lg:hidden" aria-hidden="true" />
          <button
            onClick={openPlan}
            style={{ bottom: "calc(5rem + env(safe-area-inset-bottom))" }}
            className="glass-strong fixed inset-x-6 z-20 flex items-center justify-between gap-3 rounded-full px-4 py-2.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-accent-500 lg:hidden"
          >
            <span>{t("stack.plan.bar", { count })}</span>
            <span className="text-accent-600 dark:text-accent-400">{t("stack.plan.review")}</span>
          </button>
        </>
      )}
      <Sheet open={sheetOpen && !desktop} onClose={closePlan} title={t("stack.plan.title")}>
        <PlanPanel />
        <DoneButton />
      </Sheet>
    </>
  );
}
