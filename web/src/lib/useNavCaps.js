import { useConfig } from "./ConfigContext.jsx";

// What the config says exists, for nav visibility (see isVisible in nav.js).
export function useNavCaps() {
  const config = useConfig();
  return { hasInstances: (config?.instances?.length ?? 0) > 0, vpnAvailable: !!config?.gluetun?.enabled };
}
