import { useLocation } from "react-router-dom";

// Where the beams meet, per top-level section (viewBox units).
const SHIFT = { activity: [-70, 60], content: [-30, -70], settings: [-110, 20], setup: [-50, 30] };

export default function Beams() {
  const top = useLocation().pathname.split("/")[1] || "";
  const [x, y] = SHIFT[top] || [0, 0];
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <svg className="beams-drift h-full w-full" viewBox="0 0 1000 625" preserveAspectRatio="xMidYMid slice">
        <g className="beams-glide" style={{ transform: `translate(${x}px, ${y}px)` }}>
          <g stroke="var(--beam)" strokeWidth="110" strokeLinecap="round" opacity="var(--beam-op)" style={{ filter: "blur(40px)" }}>
            <line x1="-100" y1="-60" x2="860" y2="330" />
            <line x1="-100" y1="330" x2="860" y2="330" />
            <line x1="-100" y1="720" x2="860" y2="330" />
          </g>
          <polygon points="830,180 830,480 1060,330" fill="var(--tri)" opacity=".5" style={{ filter: "blur(34px)" }} />
        </g>
      </svg>
      {/* Static overlay: fades the beams to the ground without a per-frame mask. */}
      <div className="beams-fade absolute inset-0" />
    </div>
  );
}
