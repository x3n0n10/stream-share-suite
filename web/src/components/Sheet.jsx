import { useEffect, useId, useRef, useState } from "react";
import { useDelayedUnmount } from "../lib/useDelayedUnmount.js";

// Bottom sheet below lg, centred glass dialog from lg. Native <dialog> gives
// the focus trap and Escape (which fires "cancel", routed to onClose).
export default function Sheet({ open, onClose, title, children }) {
  const mounted = useDelayedUnmount(open, 250);
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  const titleId = useId();

  // Close before the node is removed so the browser restores focus to the trigger.
  useEffect(() => {
    const d = ref.current;
    return () => d?.close();
  }, [mounted]);

  useEffect(() => {
    const d = ref.current;
    if (!mounted || !d) return;
    if (!d.open) d.showModal();
    // Next frame so the closed styles render once and the transition runs.
    const raf = requestAnimationFrame(() => setShown(open));
    return () => cancelAnimationFrame(raf);
  }, [mounted, open]);

  if (!mounted) return null;
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby={title ? titleId : undefined}
      className={`glass-strong m-0 max-h-[90dvh] w-full max-w-none overflow-auto rounded-t-3xl p-0 text-[var(--sfg)] shadow-xl
        mb-0 mt-auto transition-[opacity,transform] duration-[250ms] ease-out motion-reduce:transition-none
        backdrop:bg-black/50 backdrop:transition-opacity backdrop:duration-[250ms]
        lg:m-auto lg:max-w-md lg:rounded-3xl
        ${shown ? "translate-y-0 opacity-100 lg:scale-100" : "translate-y-full opacity-0 lg:translate-y-0 lg:scale-95"}`}
    >
      {/* Inner wrapper owns the padding, so a click whose target is the dialog itself is a backdrop click. */}
      <div className="p-5">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--smuted)]/40 lg:hidden" aria-hidden="true" />
        {title && (
          <h3 id={titleId} className="mb-3 text-sm font-semibold">
            {title}
          </h3>
        )}
        {children}
      </div>
    </dialog>
  );
}
