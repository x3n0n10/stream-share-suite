import { useEffect, useState } from "react";

const THRESHOLD = 70;
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;

// Home screen apps have no browser pull-to-refresh, so add one there.
export default function PullToRefresh() {
  const [pull, setPull] = useState(0);
  useEffect(() => {
    if (!standalone()) return;
    let startY = null;
    let dist = 0;
    const start = (e) => { startY = window.scrollY <= 0 ? e.touches[0].clientY : null; dist = 0; };
    const move = (e) => {
      if (startY === null) return;
      dist = Math.max(0, e.touches[0].clientY - startY) / 2;
      setPull(Math.min(dist, THRESHOLD * 1.5));
    };
    const end = () => {
      if (startY !== null && dist >= THRESHOLD) window.location.reload();
      startY = null;
      setPull(0);
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
    };
  }, []);
  if (!pull) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 z-40 flex justify-center" style={{ top: `calc(env(safe-area-inset-top) + ${pull}px)` }}>
      <span
        className={`h-6 w-6 rounded-full border-2 border-accent-500 border-t-transparent ${pull >= THRESHOLD ? "animate-spin" : ""}`}
        style={{ transform: pull >= THRESHOLD ? undefined : `rotate(${pull * 4}deg)`, opacity: pull / THRESHOLD }}
      />
    </div>
  );
}
