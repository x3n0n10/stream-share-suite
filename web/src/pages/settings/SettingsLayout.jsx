import { Navigate, NavLink, Outlet, useOutletContext, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Shell from "../../components/Shell.jsx";
import { SETTINGS_SECTIONS, isVisible } from "../../lib/nav.js";
import { useNavCaps } from "../../lib/useNavCaps.js";
import { DESKTOP_QUERY } from "../../lib/useDesktop.js";
import { IconChevronDown } from "../../components/Icons.jsx";
import StackSettings from "./StackSettings.jsx";
import { PlanProvider } from "./PlanContext.jsx";
import PlanBar from "./PlanBar.jsx";
import VpnSettings from "./VpnSettings.jsx";
import AliasesSettings from "./AliasesSettings.jsx";
import General from "./General.jsx";
import Backup from "./Backup.jsx";
import Password from "./Password.jsx";
import Api from "./Api.jsx";
import Appearance from "./Appearance.jsx";
import { useSignOut } from "../../lib/useSignOut.jsx";
import { IconSignOut } from "../../components/Icons.jsx";
import VersionBlock from "../../components/VersionBlock.jsx";

const PAGES = { stack: StackSettings, vpn: VpnSettings, aliases: AliasesSettings, general: General, backup: Backup, password: Password, api: Api, appearance: Appearance };
const GROUPS = ["system", "suite"];

const row = "flex items-center justify-between gap-3 rounded-xl px-3 py-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-accent-500";
const idle = "text-slate-700 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10";

function useVisibleSections() {
  const caps = useNavCaps();
  return SETTINGS_SECTIONS.filter((s) => isVisible(s, caps));
}

// Index route: desktop jumps to the first section, phone shows the list.
export function SettingsIndex() {
  const first = useVisibleSections()[0];
  return first && window.matchMedia(DESKTOP_QUERY).matches ? <Navigate replace to={`/settings/${first.id}`} /> : null;
}

function SectionList({ sections }) {
  const { t } = useTranslation();
  const [askSignOut, signOutDialog] = useSignOut();
  return (
    <nav aria-label={t("nav.settings")} className="flex flex-col gap-4">
      {GROUPS.map((g) => {
        const items = sections.filter((s) => s.group === g);
        return (
          items.length > 0 && (
            <div key={g} className="flex flex-col gap-1">
              <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t(`settings.groups.${g}`)}</h2>
              {items.map((s) => (
                <NavLink
                  viewTransition
                  key={s.id}
                  to={s.to ?? `/settings/${s.id}`}
                  className={({ isActive }) => `${row} ${isActive ? "lg:bg-accent-500/15 lg:text-accent-700 dark:lg:text-accent-300" : ""} ${idle}`}
                >
                  {t(s.labelKey)}
                  <IconChevronDown className="h-4 w-4 -rotate-90 text-slate-400 lg:hidden" />
                </NavLink>
              ))}
            </div>
          )
        );
      })}
      <button onClick={askSignOut} className={`${row} ${idle} w-full text-left lg:hidden`}>
        {t("nav.signOut")}
        <IconSignOut className="h-4 w-4 text-slate-400" />
      </button>
      {/* The sidebar (and its version block) is desktop-only, so phones get it here. */}
      <div className="lg:hidden">
        <VersionBlock />
      </div>
      {signOutDialog}
    </nav>
  );
}

export default function SettingsLayout() {
  const { t } = useTranslation();
  const { section } = useParams();
  const context = useOutletContext();
  const sections = useVisibleSections();
  const def = SETTINGS_SECTIONS.find((s) => s.id === section);
  if (section && !sections.some((s) => s.id === section && !s.to)) return <Navigate replace to="/settings" />;

  return (
    <PlanProvider pollIntervalMs={context?.pollIntervalMs}>
    <Shell title={def ? t(def.labelKey) : t("nav.settings")} back={def ? "/settings" : undefined}>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          <div className={`glass rounded-2xl p-3 lg:block lg:w-60 lg:shrink-0 ${section ? "hidden" : ""}`}>
            <SectionList sections={sections} />
          </div>
          <div className={`min-w-0 flex-1 flex-col gap-4 lg:flex ${section ? "flex" : "hidden"}`}>
            <Outlet context={context} />
          </div>
        </div>
        <PlanBar />
    </Shell>
    </PlanProvider>
  );
}

export function SettingsSection() {
  const { section } = useParams();
  const { pollIntervalMs, onConfigChanged } = useOutletContext();
  const Page = PAGES[section];
  if (!Page) return <Navigate replace to="/settings" />;
  return <Page pollIntervalMs={pollIntervalMs} onConfigChanged={onConfigChanged} />;
}
