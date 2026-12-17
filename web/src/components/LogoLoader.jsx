export default function LogoLoader({ label = "Loading", className = "h-16 w-16" }) {
  return (
    <div role="status" aria-label={label} className="inline-flex">
      <svg viewBox="0 0 100 100" className={`logo-loader ${className}`} aria-hidden="true">
        <g stroke="var(--beam)" strokeWidth="12" strokeLinecap="round">
          <line x1="10" y1="18" x2="66" y2="50" />
          <line x1="10" y1="50" x2="66" y2="50" />
          <line x1="10" y1="82" x2="66" y2="50" />
        </g>
        <polygon points="62,26 62,74 96,50" fill="var(--tri)" />
      </svg>
    </div>
  );
}
