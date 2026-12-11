import { useTranslation } from "react-i18next";
import Shell from "../components/Shell.jsx";
import Segmented from "../components/Segmented.jsx";
import { useTabParam } from "../lib/useTabParam.js";
import ContentSearch from "./content/ContentSearch.jsx";
import SharedLinks from "./content/SharedLinks.jsx";

const TABS = [
  { id: "search", labelKey: "contentSearch.tab", Panel: ContentSearch },
  { id: "shares", labelKey: "nav.shares", Panel: SharedLinks },
];
const IDS = TABS.map((x) => x.id);

export default function Content({ pollIntervalMs }) {
  const { t } = useTranslation();
  const [tab, setTab] = useTabParam("search", IDS);
  const { Panel } = TABS.find((x) => x.id === tab);
  return (
    <Shell title={t("nav.content")}>
      <div className="mb-4">
        <Segmented value={tab} onChange={setTab} options={TABS.map((x) => ({ id: x.id, label: t(x.labelKey) }))} />
      </div>
      <Panel pollIntervalMs={pollIntervalMs} />
    </Shell>
  );
}
