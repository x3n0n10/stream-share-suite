import { createContext, useContext, useEffect, useMemo } from "react";
import { usePolling } from "./usePolling.js";
import { api } from "./api.js";
import { hasUpdates } from "./hasUpdates.js";

// The endpoint is expensive, so it polls slower than the page data.
const REFRESH_MS = 60_000;

const UpdatesContext = createContext({ available: false, versions: null, refresh: () => {} });

// One poll for the whole app, so route changes don't restart it. A failed
// poll reads as no update.
export function UpdatesProvider({ children }) {
  const { data, error, refresh } = usePolling(() => api.stackVersions(), REFRESH_MS);
  // Settings fires this after a manual update check so the hint shows at once.
  useEffect(() => {
    window.addEventListener("versions:refresh", refresh);
    return () => window.removeEventListener("versions:refresh", refresh);
  }, [refresh]);
  const value = useMemo(() => ({ available: !error && hasUpdates(data), versions: data, refresh }), [data, error, refresh]);
  return <UpdatesContext.Provider value={value}>{children}</UpdatesContext.Provider>;
}

export const useUpdates = () => useContext(UpdatesContext);
