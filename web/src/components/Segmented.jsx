// Equal-width pills wrap a long label rather than spill out of a narrow card.
// scroll: pills in a horizontally scrollable row (for many options) instead of the equal-width pill.
export default function Segmented({ value, onChange, options, className = "", scroll = options.length > 4, disabled = false }) {
  const idx = Math.max(0, options.findIndex((o) => o.id === value)); // unknown value = first
  const active = options[idx]?.id;
  return (
    <div
      role="tablist"
      className={`glass relative rounded-full p-1 ${
        scroll ? "flex max-w-full overflow-x-auto" : "inline-grid auto-cols-[minmax(0,1fr)] grid-flow-col"
      } ${disabled ? "cursor-not-allowed opacity-50" : ""} ${className}`}
    >
      {!scroll && <span
        aria-hidden="true"
        // 0.5rem = the container's p-1 on both sides; translateX(100%) steps one thumb width.
        className="absolute inset-y-1 left-1 rounded-full bg-accent-600 transition-transform duration-200 ease-out motion-reduce:transition-none"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${idx * 100}%)` }}
      />}
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={o.id === active}
          disabled={disabled}
          onClick={() => onChange(o.id)}
          className={`relative z-10 shrink-0 rounded-full ${scroll ? "whitespace-nowrap" : "text-balance leading-tight"} px-3.5 py-1.5 text-sm font-medium transition-colors ${
            o.id === active ? (scroll ? "bg-accent-600 text-white" : "text-white") : "text-[var(--smuted)] hover:text-[var(--sfg)]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
