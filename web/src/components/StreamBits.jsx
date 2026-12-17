import { useTranslation } from "react-i18next";
import { failoverNote } from "../lib/failover.js";

// Row bits shared by Home's now-playing rows and History rows.
// asOverview picks failoverNote's Overview wording (true) or History's (false).
export function FailoverNote({ s, truncate = false, asOverview = true, className = "" }) {
  const { t } = useTranslation();
  return s.via ? (
    <p className={`${truncate ? "truncate" : ""} text-xs text-amber-600 dark:text-amber-400 ${className}`}>{failoverNote(s, asOverview, t)}</p>
  ) : null;
}

export const viaBar = (s) => (s.via ? " shadow-[inset_3px_0_0_theme(colors.amber.500)]" : "");
