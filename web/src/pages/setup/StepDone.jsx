import { useTranslation } from "react-i18next";
import { Card, Button } from "../../components/common.jsx";
import { IconCheck } from "../../components/Icons.jsx";

export default function StepDone({ navigate, onBack }) {
  const { t } = useTranslation();
  return (
    <Card className="p-6 text-center">
      <div className="wizard-done-badge mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-accent-100 text-accent-700 dark:bg-accent-900/40 dark:text-accent-400">
        <IconCheck className="h-7 w-7" />
      </div>
      <h2 style={{ "--d": "250ms" }} className="wizard-rise text-base font-semibold text-slate-900 dark:text-white">{t("setup.done.title")}</h2>
      <p style={{ "--d": "310ms" }} className="wizard-rise mx-auto mt-2 max-w-prose text-sm text-slate-500 dark:text-slate-400">
        {t("setup.done.body")}
      </p>
      <div style={{ "--d": "370ms" }} className="wizard-rise mt-5 flex items-center justify-center gap-2 border-t border-slate-200 pt-5 dark:border-slate-800">
        {onBack && (
          <Button tone="ghost" onClick={onBack}>
            {t("common.back")}
          </Button>
        )}
        <Button tone="accent" onClick={() => navigate("/stack")}>
          {t("setup.done.review")}
        </Button>
      </div>
    </Card>
  );
}
