import { useSyncExternalStore } from "react";

export const DESKTOP_QUERY = "(min-width: 1024px)";

const subscribe = (cb) => {
  const mq = window.matchMedia(DESKTOP_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export const useDesktop = () => useSyncExternalStore(subscribe, () => window.matchMedia(DESKTOP_QUERY).matches);
