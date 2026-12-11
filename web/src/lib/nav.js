// Navigation model for the UI refresh: top-level destinations, settings
// sections, legacy-route redirects and the page-transition direction.

export const DESTINATIONS = [
  { to: "/", labelKey: "nav.home", icon: "home", end: true, badge: "activeStreams" },
  { to: "/activity", labelKey: "nav.activity", icon: "activity", requiresInstances: true },
  { to: "/content", labelKey: "nav.content", icon: "content", requiresInstances: true },
  { to: "/settings", labelKey: "nav.settings", icon: "settings", badge: "updates" },
];

export const SETTINGS_SECTIONS = [
  { group: "system", id: "stack", labelKey: "settings.sections.stack" },
  // Not a section page: links straight to the setup wizard.
  { group: "system", id: "wizard", labelKey: "settings.wizard", to: "/setup" },
  { group: "system", id: "vpn", labelKey: "settings.sections.vpn", requiresVpn: true },
  { group: "suite", id: "appearance", labelKey: "settings.sections.appearance" },
  { group: "suite", id: "aliases", labelKey: "settings.sections.aliases", requiresInstances: true },
  { group: "suite", id: "general", labelKey: "settings.sections.general" },
  { group: "suite", id: "backup", labelKey: "settings.sections.backup" },
  { group: "suite", id: "password", labelKey: "settings.sections.password" },
  { group: "suite", id: "api", labelKey: "settings.sections.api" },
];

export const REDIRECTS = {
  "/users": "/activity?tab=live",
  "/history": "/activity",
  "/leaderboard": "/activity?tab=top",
  "/instances": "/",
  "/vod": "/content",
  "/shares": "/content?tab=shares",
  "/aliases": "/settings/aliases",
  "/vpn": "/settings/vpn",
  "/stack": "/settings/stack",
};

// Old search params are appended to the target's; the target's own win on a clash.
export function redirectTarget(pathname, search) {
  const [path, query = ""] = (Object.hasOwn(REDIRECTS, pathname) ? REDIRECTS[pathname] : pathname).split("?");
  const params = new URLSearchParams(query);
  for (const [k, v] of new URLSearchParams(search)) if (!params.has(k)) params.append(k, v);
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

// Ungated items always show; requiresInstances/requiresVpn hide until config confirms.
export function isVisible(item, { hasInstances, vpnAvailable }) {
  if (item.requiresInstances && !hasInstances) return false;
  if (item.requiresVpn && !vpnAvailable) return false;
  return true;
}

const segments = (p) => p.split("/").filter(Boolean);

export function navDirection(fromPath, toPath, historyAction) {
  if (historyAction === "POP") return "pop";
  const from = segments(fromPath);
  const to = segments(toPath);
  if (from[0] !== to[0]) return "fade";
  if (to.length > from.length) return "push";
  if (to.length < from.length) return "back";
  return "fade";
}
