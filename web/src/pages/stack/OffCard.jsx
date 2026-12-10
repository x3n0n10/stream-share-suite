import { Card, Badge, OnOffToggle } from "../../components/common.jsx";
import { useTranslation } from "react-i18next";

// Collapsed one-row card for a component that is switched off.
export default function OffCard({ label, disabled, onChange }) {
  const { t } = useTranslation();
  return (
    <Card className="flex items-center justify-between gap-3 p-4">
      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{label}</h2>
      <div className="flex items-center gap-3">
        <Badge tone="slate">{t("common.off")}</Badge>
        <OnOffToggle value={false} disabled={disabled} onChange={onChange} />
      </div>
    </Card>
  );
}
