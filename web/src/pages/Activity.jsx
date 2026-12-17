import { useTranslation } from "react-i18next";
import Shell from "../components/Shell.jsx";
import Segmented from "../components/Segmented.jsx";
import { useTabParam } from "../lib/useTabParam.js";
import UsersPanel from "./activity/UsersPanel.jsx";
import HistoryPanel from "./activity/HistoryPanel.jsx";
import LeaderboardPanel from "./activity/LeaderboardPanel.jsx";

const TABS = [
  { id: "history", labelKey: "nav.history", Panel: HistoryPanel },
  { id: "live", labelKey: "nav.users", Panel: UsersPanel },
  { id: "top", labelKey: "nav.leaderboard", Panel: LeaderboardPanel },
];
const IDS = TABS.map((x) => x.id);

export default function Activity({ pollIntervalMs }) {
  const { t } = useTranslation();
  const [tab, setTab] = useTabParam("history", IDS);
  const { Panel } = TABS.find((x) => x.id === tab);
  return (
    <Shell title={t("nav.activity")}>
      <div className="mb-4">
        <Segmented value={tab} onChange={setTab} options={TABS.map((x) => ({ id: x.id, label: t(x.labelKey) }))} />
      </div>
      <Panel pollIntervalMs={pollIntervalMs} />
    </Shell>
  );
}
