import { useCallback, useEffect, useRef, useState } from "react";
import { createSequence, shouldSearch } from "./contentSearch.js";

// Debounced search where only the latest call may set state. A query shorter
// than `min` clears results. clear() drops any pending/in-flight search and
// empties results. fn(query, signal) gets an AbortSignal that fires when the
// call is superseded, cleared or unmounted (fn may ignore it).
export function useLatestSearch(fn, { delay = 300, min = 1 } = {}) {
  const [state, setState] = useState({ results: [], loading: false, error: null });
  const seq = useRef(createSequence()).current;
  const timer = useRef(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const ctrl = useRef(null);

  const supersede = useCallback(() => {
    clearTimeout(timer.current);
    ctrl.current?.abort();
    return seq.next();
  }, [seq]);

  const clear = useCallback(() => {
    supersede();
    setState({ results: [], loading: false, error: null });
  }, [supersede]);

  const runNow = useCallback(
    async (query) => {
      if (!shouldSearch(query, min)) return clear();
      const n = supersede();
      const c = (ctrl.current = new AbortController());
      setState((s) => ({ ...s, loading: true, error: null }));
      try {
        const results = await fnRef.current(query.trim(), c.signal);
        if (seq.isCurrent(n)) setState({ results: results || [], loading: false, error: null });
      } catch (error) {
        if (seq.isCurrent(n)) setState({ results: [], loading: false, error });
      }
    },
    [seq, min, supersede, clear],
  );

  const run = useCallback(
    (query) => {
      if (!shouldSearch(query, min)) return clear();
      supersede(); // supersede in-flight while debouncing
      timer.current = setTimeout(() => runNow(query), delay);
    },
    [min, delay, runNow, supersede, clear],
  );

  useEffect(() => supersede, [supersede]);

  return { ...state, run, runNow, clear };
}
