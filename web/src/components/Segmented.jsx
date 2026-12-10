export default function Segmented({ value, onChange, options, className = "" }) {
  const idx = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div role="tablist" className={`glass relative inline-flex rounded-full p-1 ${className}`}>
      <span
        aria-hidden="true"
        // 0.5rem = the container's p-1 on both sides; translateX(100%) steps one thumb width.
        className="absolute inset-y-1 left-1 rounded-full bg-accent-600 transition-transform duration-200 ease-out motion-reduce:transition-none"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${idx * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={o.id === value}
          onClick={() => onChange(o.id)}
          className={`relative z-10 flex-1 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
            o.id === value ? "text-white" : "text-[var(--smuted)] hover:text-[var(--sfg)]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
