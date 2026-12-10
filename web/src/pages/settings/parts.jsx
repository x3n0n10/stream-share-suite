import { Card } from "../../components/common.jsx";

// A label forwards clicks on its text to its first button, so a field that holds
// buttons (an on/off toggle) must not be one: pass as="div".
export function Field({ label, hint, children, as: Tag = "label" }) {
  return (
    <Tag className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-slate-400 dark:text-slate-500">{hint}</span>}
    </Tag>
  );
}

export function Section({ title, description, children, footer }) {
  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h2>
      {description && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{description}</p>
      )}
      <div className="mt-4 flex flex-col gap-3">{children}</div>
      {footer && <div className="mt-4 flex items-center gap-3">{footer}</div>}
    </Card>
  );
}

