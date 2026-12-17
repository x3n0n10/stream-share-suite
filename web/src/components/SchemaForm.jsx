import { Fragment, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldText, groupText } from "../lib/schemaKeys.js";
import { orderOptions } from "../lib/selectOptions.js";
import { Button, ErrorNote, FIELD } from "./common.jsx";
import ErrorSlateEditor from "./ErrorSlateEditor.jsx";
import ProviderCombobox from "./ProviderCombobox.jsx";
import ChannelSearchInput from "./ChannelSearchInput.jsx";
import DirectiveEnvEditor from "./DirectiveEnvEditor.jsx";
import ListInput from "./ListInput.jsx";
import FallbackPicker from "./FallbackPicker.jsx";
import { allMet, isDisabled } from "../lib/conditions.js";

// Renders a form from field metadata rather than hand-coded JSX — this is
// the point of the schema registry: a new field on the server is a new row
// in the rendered form with no frontend change at all. Everything here is
// generic over shape; a component's meaning lives entirely in its schema.
export default function SchemaForm({
  kind,
  fields,
  onSave,
  saving,
  error,
  submitLabel,
  preview,
  secondaryAction,
  extraOptions,
  componentKey,
  beforeField,
  collapsedGroups,
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(() => initialDraft(fields));

  // fields only changes reference when a caller hands in a fresh copy after
  // its own server round-trip (initial load, or an action like "use provider
  // credentials" that edits stored values out from under the open form) —
  // never as a side effect of typing, which only touches draft. Re-sync then,
  // so the inputs reflect what's actually stored instead of stale keystrokes.
  useEffect(() => {
    setDraft(initialDraft(fields));
  }, [fields]);

  const groups = useMemo(() => groupFields(fields), [fields]);

  const isVisible = (field) => allMet(field.dependsOn, draft);

  // A field with `requiredWhen` is only mandatory while that condition holds
  // (a Discord token only with Discord on), so the asterisk must follow it
  // rather than the bare `required` flag.
  const isRequired = (field) => !!field.required && allMet(field.requiredWhen, draft);

  function set(key, value) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function submit(event) {
    event.preventDefault();
    const patch = {};
    for (const field of fields) {
      if (!isVisible(field)) continue;
      if (field.secret) {
        // Empty means "leave it alone" — the write-only convention. Only a
        // non-empty edit is sent, so a form left untouched never clears a
        // secret that was already set.
        if (draft[field.key]) patch[field.key] = draft[field.key];
        continue;
      }
      patch[field.key] = field.type === "checkbox" ? !!draft[field.key] : draft[field.key];
    }
    onSave(patch);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {groups.map(([groupName, groupFieldList]) => {
        const visible = groupFieldList.filter(isVisible);
        const basic = visible.filter((f) => !f.advanced);
        const advanced = visible.filter((f) => f.advanced);
        if (visible.length === 0) return null;
        // A named group of only advanced fields becomes one toggle itself, rather
        // than a heading over a separate "Advanced" toggle.
        const allAdvanced = !!groupName && basic.length === 0;
        const shown = allAdvanced ? advanced : basic;
        const hidden = allAdvanced ? [] : advanced;
        // An all-advanced group always starts closed; a group the caller asked to
        // collapse starts open only when something in it was filled in before.
        const collapsible = allAdvanced || collapsedGroups?.includes(groupName);
        const Wrapper = collapsible ? "details" : "div";
        const heading = (
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {groupText(t, kind, groupName)}
          </h3>
        );

        return (
          <Wrapper
            key={groupName || "_"}
            className={`flex flex-col gap-3 ${collapsible ? "group" : ""}`}
            open={collapsible ? !allAdvanced && groupFieldList.some(hasStoredValue) : undefined}
          >
            {groupName && (collapsible ? <summary className="flex cursor-pointer list-none items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <span className="text-[10px] transition-transform group-open:rotate-90">▶</span>
                {heading}
              </summary> : heading)}
            <div className="grid gap-3 sm:grid-cols-2">
              {shown.map((field) => (
                <Fragment key={field.key}>
                  {beforeField?.[field.key]}
                  <FieldInput
                    kind={kind}
                    field={field}
                    required={isRequired(field)}
                    value={draft[field.key]}
                    onChange={set}
                    extra={
                      typeof extraOptions?.[field.key] === "function"
                        ? extraOptions[field.key](draft, set)
                        : extraOptions?.[field.key]
                    }
                    componentKey={componentKey}
                    draft={draft}
                  />
                </Fragment>
              ))}
            </div>
            {hidden.length > 0 && (
              <details className="group">
                <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">
                  {t("schemaForm.advanced")}
                </summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {hidden.map((field) => (
                    <FieldInput
                      key={field.key}
                      kind={kind}
                      field={field}
                      required={isRequired(field)}
                      value={draft[field.key]}
                      onChange={set}
                      componentKey={componentKey}
                      draft={draft}
                    />
                  ))}
                </div>
              </details>
            )}
          </Wrapper>
        );
      })}

      {preview && preview(draft)}

      {error && <ErrorNote message={error} />}

      {secondaryAction ? (
        <div className="flex items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          {secondaryAction}
          <div className="ml-auto">
            <Button type="submit" tone="accent" loading={saving} disabled={saving}>
              {submitLabel ?? t("common.save")}
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <Button type="submit" tone="accent" loading={saving} disabled={saving}>
            {submitLabel ?? t("common.save")}
          </Button>
        </div>
      )}
    </form>
  );
}

function FieldInput({ kind, field, required, value, onChange, extra, componentKey, draft }) {
  const { t } = useTranslation();
  const disabled = isDisabled(field, draft);
  const text = (part, fallback) => fieldText(t, kind, field.key, part, fallback);
  const label = text("label", field.label);
  const help = field.help && text("help", field.help);
  // Brand-name option labels (combobox providers) stay as the server sends them.
  const shown = {
    ...field,
    label,
    placeholder: field.secret && field.valueSet ? t("common.unchanged") : "",
    ...(field.type === "select" && field.optionLabels && {
      optionLabels: Object.fromEntries(
        Object.entries(field.optionLabels).map(([opt, fallback]) => [opt, text(`options.${opt}`, fallback)])
      ),
    }),
  };
  const hint =
    field.type === "directiveEnv"
      ? help
      : field.secret
        ? field.valueSet
          ? t("common.secretSet")
          : t("common.secretNotSet")
        : help;

  // A <label> wraps a single control by convention — fine for a lone
  // input/textarea/checkbox, but a select field is really a row of several
  // buttons (and errorSlates a whole editor of its own inputs/buttons), and
  // some browsers (Safari) paint a hover highlight across a whole label's box
  // when any of several wrapped controls is hovered. A plain <div> sidesteps
  // that; it was never a real <label>/<input> pairing for either.
  const multiControl =
    field.type === "select" ||
    field.type === "list" ||
    field.type === "errorSlates" ||
    field.type === "directiveEnv" ||
    field.type === "combobox" ||
    field.type === "channelSearch" ||
    field.type === "fallbacks";
  const Wrapper = multiControl ? "div" : "label";

  return (
    <Wrapper
      className={`flex flex-col gap-1.5 ${
        field.type === "textarea" || field.type === "checkbox" || multiControl ? "sm:col-span-2" : ""
      }`}
    >
      <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
        {label}
        {required && <span className="text-rose-500"> *</span>}
      </span>
      {/* A disabled fieldset disables every control inside, custom editors
          (FallbackPicker, ErrorSlateEditor) included, without touching values. */}
      <fieldset disabled={disabled} className={`min-w-0 ${disabled ? "pointer-events-none opacity-50" : ""}`}>
        {renderControl(shown, value, onChange, extra, componentKey, draft)}
      </fieldset>
      {disabled && field.disabledHint && (
        <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
          {t(`schemaForm.disabledHint.${field.disabledHint}`)}
        </span>
      )}
      {hint && <span className="text-[11px] text-slate-400 dark:text-slate-500">{hint}</span>}
    </Wrapper>
  );
}

function renderControl(field, value, onChange, extra, componentKey, draft) {
  if (field.type === "textarea") {
    return (
      <textarea
        className={`${FIELD} min-h-[88px] font-mono text-xs`}
        value={value ?? ""}
        onChange={(e) => onChange(field.key, e.target.value)}
      />
    );
  }

  if (field.type === "errorSlates") {
    return <ErrorSlateEditor value={value} onChange={(next) => onChange(field.key, next)} />;
  }

  if (field.type === "directiveEnv") {
    return (
      <DirectiveEnvEditor
        value={value}
        directive={draft?.dnsDirective}
        namesSet={field.namesSet}
        onChange={(next) => onChange(field.key, next)}
      />
    );
  }

  if (field.type === "list") {
    return (
      <ListInput
        value={value}
        onChange={(next) => onChange(field.key, next)}
        itemType={field.itemType || "text"}
        sort={field.sort}
        ariaLabel={field.label}
      />
    );
  }

  if (field.type === "fallbacks") {
    return <FallbackPicker value={value} onChange={(next) => onChange(field.key, next)} componentKey={componentKey} />;
  }

  if (field.type === "checkbox") {
    return (
      <input
        type="checkbox"
        checked={!!value}
        onChange={(e) => onChange(field.key, e.target.checked)}
        className="h-4 w-4 rounded border-slate-300 text-accent-600 focus:ring-accent-500"
      />
    );
  }

  if (field.type === "combobox") {
    return <ProviderCombobox field={field} value={value} onChange={onChange} />;
  }

  if (field.type === "channelSearch") {
    return (
      <ChannelSearchInput
        instanceKey={componentKey}
        value={value}
        onChange={(next) => onChange(field.key, next)}
        placeholder="12345.ts"
      />
    );
  }

  if (field.type === "select") {
    return (
      <div className="flex flex-wrap gap-2">
        {extra}
        {orderOptions(field.options).map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(field.key, opt)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              value === opt
                ? "bg-accent-600 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {field.optionLabels?.[opt] || opt}
          </button>
        ))}
      </div>
    );
  }

  return (
    <input
      className={FIELD}
      type={field.secret ? "password" : "text"}
      value={value ?? ""}
      placeholder={field.placeholder}
      onChange={(e) => onChange(field.key, e.target.value)}
      autoComplete={field.secret ? "new-password" : "off"}
    />
  );
}

function hasStoredValue(field) {
  const v = field.value;
  const empty = v === undefined || v === null || v === "" || v === false || (Array.isArray(v) && v.length === 0);
  return !empty && String(v) !== String(field.default ?? "");
}

function initialDraft(fields) {
  const draft = {};
  for (const field of fields) {
    draft[field.key] = field.secret ? "" : field.value ?? "";
  }
  return draft;
}

function groupFields(fields) {
  const order = [];
  const byGroup = new Map();
  for (const field of fields) {
    const key = field.group || "";
    if (!byGroup.has(key)) {
      byGroup.set(key, []);
      order.push(key);
    }
    byGroup.get(key).push(field);
  }
  return order.map((key) => [key, byGroup.get(key)]);
}
