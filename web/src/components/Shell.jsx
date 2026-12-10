import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { DESTINATIONS, isVisible } from "../lib/nav.js";
import { ConfirmDialog } from "./common.jsx";
import VersionBlock from "./VersionBlock.jsx";
import LogoMark from "./LogoMark.jsx";
import LanguagePicker from "./LanguagePicker.jsx";
import { IconOverview, IconActivity, IconContent, IconSettings, IconSun, IconMoon, IconSignOut, IconChevronDown } from "./Icons.jsx";
import { useTheme } from "../lib/useTheme.js";
import { useConfig } from "../lib/ConfigContext.jsx";
import { useActiveStreams } from "../lib/ActiveStreamsContext.jsx";
import { useUpdates } from "../lib/updates.jsx";
import { api } from "../lib/api.js";

const ICONS = { home: IconOverview, activity: IconActivity, content: IconContent, settings: IconSettings };

// Icon with its badge: active-streams count (Home) or the update dot (Settings).
function DestIcon({ item }) {
  const { t } = useTranslation();
  const activeStreams = useActiveStreams();
  const { available } = useUpdates();
  const Icon = ICONS[item.icon];
  const count = item.badge === "activeStreams" ? activeStreams : 0;
  return (
    <span className="relative shrink-0">
      <Icon className="h-5 w-5" />
      {count > 0 && (
        <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-bold leading-none text-white">
          {count > 99 ? "99+" : count}
          <span className="sr-only"> {t("nav.activeStreams")}</span>
        </span>
      )}
      {item.badge === "updates" && available && (
        <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-accent-500">
          <span className="sr-only">{t("versions.updateAvailable")}</span>
        </span>
      )}
    </span>
  );
}

const sideBase = "outline-none focus-visible:ring-2 focus-visible:ring-accent-500 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors";
const sideIdle = "text-slate-600 hover:bg-black/5 dark:text-slate-400 dark:hover:bg-white/10";
const sideLink = (collapsed) => ({ isActive }) =>
  `${sideBase} ${collapsed ? "justify-center" : ""} ${
    isActive ? "bg-accent-500/15 text-accent-700 dark:text-accent-300" : sideIdle
  }`;

export default function Shell({ title, back, actions, children }) {
  const { t } = useTranslation();
  const [theme, toggleTheme] = useTheme();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("layout.sidebarCollapsed") === "1");
  const [signOutOpen, setSignOutOpen] = useState(false);
  const config = useConfig();
  const siteTitle = config?.title ?? "";
  const hasInstances = (config?.instances?.length ?? 0) > 0;
  const vpnAvailable = !!config?.gluetun?.enabled;
  const items = DESTINATIONS.filter((d) => isVisible(d, { hasInstances, vpnAvailable }));
  const main = items.filter((d) => d.icon !== "settings");
  const settings = items.find((d) => d.icon === "settings");
  const isHome = useLocation().pathname === "/";
  const heading = isHome ? siteTitle : title;

  // Ctrl/Cmd+K: jump to the VOD search and focus it (not while typing elsewhere).
  const navigate = useNavigate();
  useEffect(() => {
    function onKey(e) {
      if (!(e.key === "k" && (e.ctrlKey || e.metaKey))) return;
      const el = document.activeElement;
      if (el?.matches?.("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      navigate("/content?tab=search", { state: { focusSearch: Date.now() } });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  useEffect(() => {
    localStorage.setItem("layout.sidebarCollapsed", collapsed ? "1" : "0");
  }, [collapsed]);

  // The api layer's 401 handler is what actually returns the UI to the sign-in
  // screen, so this only has to make the next request unauthenticated.
  async function signOut() {
    setSignOutOpen(false);
    try {
      await api.logout();
    } finally {
      window.location.assign("/");
    }
  }

  const sideBtn = `${sideBase} ${sideIdle} w-full ${collapsed ? "justify-center" : ""}`;
  const lbl = collapsed ? "sr-only" : "";
  const iconBtn = "rounded-lg p-2 text-slate-600 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10";
  const themeBtn = (
    <button onClick={toggleTheme} className={iconBtn} aria-label={t("nav.toggleTheme")}>
      {theme === "dark" ? <IconSun className="h-4 w-4" /> : <IconMoon className="h-4 w-4" />}
    </button>
  );

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside
        style={{ viewTransitionName: "sidebar" }}
        className={`glass-strong fixed inset-y-3 left-3 z-30 hidden flex-col rounded-2xl py-5 transition-[width] duration-200 lg:flex ${collapsed ? "w-16" : "w-56"}`}
      >
        <div className={`mb-6 flex min-w-0 items-center gap-2 px-4 ${collapsed ? "justify-center px-0" : ""}`}>
          <LogoMark className="h-7 w-7 shrink-0" />
          <span className={`truncate text-sm font-semibold text-slate-900 dark:text-white ${lbl}`}>{siteTitle}</span>
        </div>
        <nav aria-label={t("nav.main")} className="flex flex-col gap-1 px-3">
          {main.map((d) => (
            <NavLink viewTransition key={d.to} to={d.to} end={d.end} title={collapsed ? t(d.labelKey) : undefined} className={sideLink(collapsed)}>
              <DestIcon item={d} />
              <span className={lbl}>{t(d.labelKey)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="min-h-0 flex-1" />
        {!collapsed && <VersionBlock />}
        <div className="flex flex-col gap-1 px-3 pt-4">
          {settings && (
            <NavLink viewTransition to={settings.to} title={collapsed ? t(settings.labelKey) : undefined} className={sideLink(collapsed)}>
              <DestIcon item={settings} />
              <span className={lbl}>{t(settings.labelKey)}</span>
            </NavLink>
          )}
          <button onClick={() => setSignOutOpen(true)} title={collapsed ? t("nav.signOut") : undefined} className={sideBtn}>
            <IconSignOut className="h-5 w-5 shrink-0" />
            <span className={lbl}>{t("nav.signOut")}</span>
          </button>
          <button onClick={() => setCollapsed((c) => !c)} title={collapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")} className={sideBtn}>
            <IconChevronDown className={`h-5 w-5 shrink-0 transition-transform ${collapsed ? "-rotate-90" : "rotate-90"}`} />
            <span className={lbl}>{t("nav.collapse")}</span>
          </button>
        </div>
      </aside>

      <div className={`transition-[padding] duration-200 ${collapsed ? "lg:pl-20" : "lg:pl-60"}`}>
        {/* Top bar */}
        <header
          style={{ viewTransitionName: "topbar", paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}
          className="glass-strong sticky top-0 z-20 mx-3 mt-0 flex items-center justify-between gap-3 rounded-b-2xl px-4 pb-2 lg:mx-4 lg:mt-3 lg:rounded-2xl lg:pt-2"
        >
          <div className="flex min-w-0 items-center gap-2">
            {back ? (
              <Link viewTransition to={back} aria-label={t("nav.back")} className={`${iconBtn} -ml-2`}>
                <IconChevronDown className="h-5 w-5 rotate-90" />
              </Link>
            ) : (
              isHome && <LogoMark className="h-7 w-7 shrink-0 lg:hidden" />
            )}
            <h1 title={heading} className="truncate text-lg font-semibold text-slate-900 dark:text-white">
              {heading}
            </h1>
          </div>
          <div className="flex items-center justify-end gap-1 sm:gap-2">
            {actions}
            <LanguagePicker />
            {themeBtn}
            <button onClick={() => setSignOutOpen(true)} className={`${iconBtn} lg:hidden`} aria-label={t("nav.signOut")}>
              <IconSignOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 pb-28 sm:px-6 lg:pb-6">{children}</main>
      </div>

      {/* Phone tab bar */}
      <nav
        aria-label={t("nav.main")}
        style={{ viewTransitionName: "tabbar", paddingBottom: "env(safe-area-inset-bottom)" }}
        className="glass-strong fixed inset-x-3 bottom-3 z-30 flex rounded-2xl lg:hidden"
      >
        {items.map((d) => (
          <NavLink
            viewTransition
            key={d.to}
            to={d.to}
            end={d.end}
            className={({ isActive }) =>
              `relative flex flex-1 flex-col rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-accent-500 items-center gap-0.5 py-2 text-[10px] font-medium ${
                isActive ? "text-accent-600 dark:text-accent-400" : "text-slate-500"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <DestIcon item={d} />
                {t(d.labelKey)}
                {isActive && (
                  <span aria-hidden="true" className="absolute -bottom-1.5 h-0 w-0 border-x-[6px] border-b-[6px] border-x-transparent border-b-accent-500" />
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <ConfirmDialog
        open={signOutOpen}
        title={t("nav.signOutTitle")}
        body={t("nav.signOutBody")}
        confirmLabel={t("nav.signOut")}
        onConfirm={signOut}
        onCancel={() => setSignOutOpen(false)}
      />
    </div>
  );
}
