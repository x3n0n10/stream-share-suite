import { createContext, useContext } from "react";
import Shell from "./Shell.jsx";

// Set by SettingsLayout, which already provides the Shell.
export const InShell = createContext(false);

// Adapter for pages not yet moved to Shell; deleted in Task 11.
export default function Layout({ headerExtra, children, ...rest }) {
  if (useContext(InShell)) return children;
  return <Shell actions={headerExtra} {...rest}>{children}</Shell>;
}
