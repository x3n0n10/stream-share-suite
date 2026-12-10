import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

// Pure part of the setter: next query string with ?tab= set, other params kept.
export function withTab(search, id) {
  const p = new URLSearchParams(search);
  p.set("tab", id);
  return p;
}

// `ids` (optional) lists the valid tabs; an unknown ?tab= falls back to the default.
export function useTabParam(defaultId, ids) {
  const [params, setParams] = useSearchParams();
  const setId = useCallback((id) => setParams((prev) => withTab(prev, id), { replace: true }), [setParams]);
  const tab = params.get("tab");
  return [tab && (!ids || ids.includes(tab)) ? tab : defaultId, setId];
}
