import { useCallback, useEffect, useMemo, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import Beams from "./components/Beams.jsx";
import SignIn from "./pages/SignIn.jsx";
import { api, setCsrfToken, setUnauthorizedHandler } from "./lib/api.js";
import { ConfigProvider } from "./lib/ConfigContext.jsx";
import { UpdatesProvider } from "./lib/updates.jsx";
import { ThemeContext, useThemeState } from "./lib/useTheme.js";
import { ActiveStreamsProvider } from "./lib/ActiveStreamsContext.jsx";
import { HealthNudgeProvider } from "./components/HealthSetupCard.jsx";

// Four states, and they have to be distinguished: still checking, no admin
// exists yet, signed out, signed in. Collapsing the first into the third
// flashes a login form on every reload.
const CHECKING = "checking";
const SETUP = "setup";
const SIGNED_OUT = "signed-out";
const SIGNED_IN = "signed-in";

// Theme state lives here (not in Shell) so sign-in, which has no Shell, gets it too.
export default function App() {
  return (
    <ThemeContext.Provider value={useThemeState()}>
      <AppInner />
    </ThemeContext.Provider>
  );
}

function AppInner() {
  const [authState, setAuthState] = useState(CHECKING);
  const [config, setConfig] = useState(null);
  const navigate = useNavigate();

  const loadConfig = useCallback(async () => {
    try {
      const c = await api.config();
      setConfig(c);
      document.title = c.title;
      // iOS uses this as the home screen app name.
      document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", c.title);
    } catch {
      // A 401 here is already handled by the unauthorized handler below; any
      // other failure should still leave the shell usable.
      setConfig((prev) => prev || { title: "StreamShare Suite", pollIntervalMs: 15000 });
    }
  }, []);

  // Any 401 from anywhere returns the whole UI to the right auth screen,
  // rather than leaving a page polling into a void.
  useEffect(() => {
    setUnauthorizedHandler((payload) => {
      setConfig(null);
      setAuthState(payload?.setupRequired ? SETUP : SIGNED_OUT);
    });
  }, []);

  useEffect(() => {
    api
      .authStatus()
      .then((status) => {
        setCsrfToken(status.csrfToken);
        if (status.setupRequired) setAuthState(SETUP);
        else if (status.authenticated) setAuthState(SIGNED_IN);
        else setAuthState(SIGNED_OUT);
      })
      .catch(() => setAuthState(SIGNED_OUT));
  }, []);

  useEffect(() => {
    if (authState === SIGNED_IN) loadConfig();
  }, [authState, loadConfig]);

  // Nothing to manage yet — send a freshly signed-in user straight to the
  // wizard instead of an empty Overview. Fires once per sign-in transition,
  // not on every render, so navigating away from /setup afterward sticks.
  useEffect(() => {
    if (authState !== SIGNED_IN) return;
    api
      .stackInstances()
      .then((result) => {
        if (result.instances.length === 0) navigate("/setup");
      })
      .catch(() => {});
  }, [authState, navigate]);

  const pollIntervalMs = config?.pollIntervalMs || 15000;
  const outletContext = useMemo(() => ({ pollIntervalMs, onConfigChanged: loadConfig }), [pollIntervalMs, loadConfig]);

  // Wait for config too: nav caps (aliases/vpn routes) and the poll interval
  // depend on it, and loadConfig always sets a fallback on error.
  if (authState === CHECKING || (authState === SIGNED_IN && !config)) {
    return <div className="min-h-dvh" />;
  }

  if (authState !== SIGNED_IN) {
    return (
      <>
        <Beams />
        <SignIn
          setupRequired={authState === SETUP}
          onAuthenticated={(result) => {
            setCsrfToken(result.csrfToken);
            setAuthState(SIGNED_IN);
          }}
        />
      </>
    );
  }

  return (
    <ConfigProvider config={config}>
      <ActiveStreamsProvider pollIntervalMs={pollIntervalMs}>
        <UpdatesProvider>
          <HealthNudgeProvider>
            <Beams />
            <Outlet context={outletContext} />
          </HealthNudgeProvider>
        </UpdatesProvider>
      </ActiveStreamsProvider>
    </ConfigProvider>
  );
}
