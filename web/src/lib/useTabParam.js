import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

// Pure part of the setter: next query string with ?tab= set, other params kept.
export function withTab(search, id) {
  const p = new URLSearchParams(search);
  p.set("tab", id);
  return p;
}

export function useTabParam(defaultId) {
  const [params, setParams] = useSearchParams();
  const setId = useCallback((id) => setParams((prev) => withTab(prev, id), { replace: true }), [setParams]);
  return [params.get("tab") || defaultId, setId];
}
