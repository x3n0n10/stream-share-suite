import { Field } from "../settings/parts.jsx";
import { useEffect, useState } from "react";
import { Card, Button, ErrorNote, FIELD } from "../../components/common.jsx";
import { IconEdit } from "../../components/Icons.jsx";
import SchemaForm from "../../components/SchemaForm.jsx";
import UseProviderCredentialsButton from "../../components/UseProviderCredentialsButton.jsx";
import { api } from "../../lib/api.js";
import { useTranslation } from "react-i18next";
import { fieldText } from "../../lib/schemaKeys.js";
import { errorText } from "../../lib/serverText.js";

const ACCESS_MODES = ["provider", "custom", "ldap"];
const PROVIDER_TYPES = ["xtream", "m3u"];

// Groups editable here — Addressing/Discord/Caching/Health check/Container
// each have their own dedicated later step, so an existing instance's edit
// form shouldn't duplicate them. displayName is its own "Instance" group,
// separate from "Provider" — both need including for this to show the same
// fields the add-flow above collects.
const EDIT_GROUPS = ["Instance", "Provider", "Access"];

function blankDraft() {
  return {
    displayName: "",
    providerType: "xtream",
    xtreamBaseUrl: "",
    xtreamUser: "",
    xtreamPassword: "",
    m3uUrl: "",
    accessMode: "provider",
    timezone: BROWSER_TZ,
    authUser: "",
    authPassword: "",
    ldapServer: "",
    ldapBaseDn: "",
    ldapBindDn: "",
    ldapBindPassword: "",
  };
}

// The 3-way choice ("use my provider creds" / custom / LDAP) isn't a real
// authMode value — only "basic" and "ldap" are. Picking "provider" here just
// means: submit authMode "basic" with the same username/password already
// typed into the Provider fields above, instead of asking for them again.
function toPatch(draft) {
  const base = {
    displayName: draft.displayName,
    providerType: draft.providerType,
    timezone: draft.timezone,
    ...(draft.providerType === "m3u"
      ? { m3uUrl: draft.m3uUrl }
      : {
          xtreamBaseUrl: draft.xtreamBaseUrl,
          xtreamUser: draft.xtreamUser,
          xtreamPassword: draft.xtreamPassword,
        }),
  };

  if (draft.accessMode === "ldap") {
    return {
      ...base,
      authMode: "ldap",
      ldapServer: draft.ldapServer,
      ldapBaseDn: draft.ldapBaseDn,
      ldapBindDn: draft.ldapBindDn,
      ldapBindPassword: draft.ldapBindPassword,
    };
  }

  if (draft.accessMode === "custom") {
    return { ...base, authMode: "basic", authUser: draft.authUser, authPassword: draft.authPassword };
  }

  // "provider"
  return { ...base, authMode: "basic", authUser: draft.xtreamUser, authPassword: draft.xtreamPassword };
}

// Every zone the browser knows, plus the one it is in (older browsers may lack the list).
const BROWSER_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const TIMEZONES = [...new Set([BROWSER_TZ, ...(Intl.supportedValuesOf?.("timeZone") ?? [])])].sort();

const SUB_STEPS = ["name", "provider", "signIn"];

function ModeButtons({ modes, value, onChange, label }) {
  return (
    <div className="flex flex-wrap gap-2">
      {modes.map((mode) => (
        <button
          key={mode}
          type="button"
          onClick={() => onChange(mode)}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            value === mode
              ? "bg-accent-600 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
          }`}
        >
          {label(mode)}
        </button>
      ))}
    </div>
  );
}

export default function StepInstances({ instances, setInstances, onNext, onBack, onSubStep }) {
  const { t } = useTranslation();
  // "overview", or the index of the add sub-step being shown. First run goes
  // straight into adding.
  const [sub, setSub] = useState(instances.length ? "overview" : 0);
  const [subDirection, setSubDirection] = useState("forward");
  const [showMoreSignIn, setShowMoreSignIn] = useState(false);
  const [draft, setDraft] = useState(blankDraft());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // Only one of "adding" / "editing an existing one" open at a time — same
  // convention Stack's own instance list already uses.
  const [editingKey, setEditingKey] = useState(null);
  const [editFields, setEditFields] = useState(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState(null);

  useEffect(() => {
    onSubStep(sub === "overview" ? null : { index: sub, count: SUB_STEPS.length });
  }, [sub, onSubStep]);

  function goSub(next) {
    setSubDirection(sub === "overview" || next === "overview" || next > sub ? "forward" : "back");
    setError(null);
    setSub(next);
  }

  function subBack() {
    if (sub > 0) goSub(sub - 1);
    else if (instances.length) goSub("overview");
    else onBack?.();
  }

  useEffect(() => {
    if (!editingKey || editFields) return;
    api.componentFields("instance", editingKey).then((res) => {
      setEditFields(res.fields.filter((f) => EDIT_GROUPS.includes(f.group)));
    });
  }, [editingKey, editFields]);

  function set(key, value) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  // Leaving Xtream mode with "provider" sign-in selected would submit a
  // patch that references xtreamUser/xtreamPassword — fields that no longer
  // exist in the draft once M3U is picked. Reset to "custom" instead of
  // letting that combination happen.
  function setProviderType(value) {
    setDraft((prev) => ({
      ...prev,
      providerType: value,
      accessMode: value === "m3u" && prev.accessMode === "provider" ? "custom" : prev.accessMode,
    }));
  }

  function startAdding() {
    setEditingKey(null);
    setEditFields(null);
    setDraft(blankDraft());
    setShowMoreSignIn(false);
    goSub(0);
  }

  function toggleEditing(key) {
    setError(null);
    setEditingKey((current) => (current === key ? null : key));
    setEditFields(null);
    setEditError(null);
  }

  async function addInstance(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { key, port } = await api.createStackInstance(toPatch(draft));
      setInstances((prev) => [...prev, { key, port, displayName: draft.displayName }]);
      setDraft(blankDraft());
      goSub("overview");
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setSaving(false);
    }
  }

  async function saveEdit(patch) {
    setEditSaving(true);
    setEditError(null);
    try {
      await api.updateStackInstance(editingKey, patch);
      setInstances((prev) =>
        prev.map((i) => (i.key === editingKey ? { ...i, displayName: patch.displayName } : i))
      );
      setEditingKey(null);
      setEditFields(null);
    } catch (err) {
      setEditError(errorText(err, t));
    } finally {
      setEditSaving(false);
    }
  }

  if (sub !== "overview") {
    const id = SUB_STEPS[sub];
    const last = sub === SUB_STEPS.length - 1;
    return (
      <div key={sub} className={`wizard-step wizard-step-${subDirection}`}>
        <Card className="p-6">
          <form
            onSubmit={(e) => (last ? addInstance(e) : (e.preventDefault(), goSub(sub + 1)))}
            className="flex flex-col gap-5"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t(`setup.instances.sub.${id}.title`)}
              </h2>
              <p className="mt-1.5 max-w-prose text-sm text-slate-500 dark:text-slate-400">
                {t(`setup.instances.sub.${id}.intro`)}
              </p>
            </div>

            {id === "name" && (
              <Field label={fieldText(t, "instance", "displayName", "label")}>
                <input
                  className={FIELD}
                  value={draft.displayName}
                  onChange={(e) => set("displayName", e.target.value)}
                  required
                  autoFocus
                />
              </Field>
            )}

            {id === "provider" && (
              <>
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{fieldText(t, "instance", "providerType", "label")}</span>
                  <ModeButtons
                    modes={PROVIDER_TYPES}
                    value={draft.providerType}
                    onChange={setProviderType}
                    label={(type) =>
                      type === "xtream"
                        ? t("setup.instances.recommendedOption", { label: fieldText(t, "instance", "providerType", `options.${type}`) })
                        : fieldText(t, "instance", "providerType", `options.${type}`)
                    }
                  />
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    {t(`setup.instances.providerTypes.${draft.providerType}.help`)}
                  </span>
                </div>
                {draft.providerType === "xtream" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={fieldText(t, "instance", "xtreamBaseUrl", "label")} hint={t("setup.instances.hints.xtreamBaseUrl")}>
                      <input className={FIELD} value={draft.xtreamBaseUrl} onChange={(e) => set("xtreamBaseUrl", e.target.value)} required autoFocus />
                    </Field>
                    <Field label={fieldText(t, "instance", "xtreamUser", "label")}>
                      <input className={FIELD} value={draft.xtreamUser} onChange={(e) => set("xtreamUser", e.target.value)} required />
                    </Field>
                    <Field label={fieldText(t, "instance", "xtreamPassword", "label")}>
                      <input className={FIELD} type="password" value={draft.xtreamPassword} onChange={(e) => set("xtreamPassword", e.target.value)} required />
                    </Field>
                  </div>
                ) : (
                  <Field label={t("setup.instances.fields.m3uUrl")} hint={t("setup.instances.hints.m3uUrl")}>
                    <input className={FIELD} value={draft.m3uUrl} onChange={(e) => set("m3uUrl", e.target.value)} required autoFocus />
                  </Field>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={fieldText(t, "instance", "timezone", "label")} hint={fieldText(t, "instance", "timezone", "help")}>
                    <select className={FIELD} value={draft.timezone} onChange={(e) => set("timezone", e.target.value)}>
                      {TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </>
            )}

            {id === "signIn" && (
              <>
                {showMoreSignIn || draft.accessMode !== "provider" ? (
                  <div className="flex flex-col gap-2">
                    <ModeButtons
                      modes={ACCESS_MODES.filter((mode) => mode !== "provider" || draft.providerType === "xtream")}
                      value={draft.accessMode}
                      onChange={(mode) => set("accessMode", mode)}
                      label={(mode) => t(`setup.instances.accessModes.${mode}.label`)}
                    />
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      {t(`setup.instances.accessModes.${draft.accessMode}.help`)}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-lg border border-accent-500/30 bg-accent-50/50 px-4 py-3 dark:bg-accent-900/20">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                      {t("setup.instances.accessModes.provider.label")}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {t("setup.instances.accessModes.provider.help")}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowMoreSignIn(true)}
                      className="mt-2 text-xs font-medium text-accent-700 hover:underline dark:text-accent-400"
                    >
                      {t("setup.instances.moreOptions")}
                    </button>
                  </div>
                )}
              {draft.accessMode === "custom" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={fieldText(t, "instance", "authUser", "label")}>
                    <input
                      className={FIELD}
                      value={draft.authUser}
                      onChange={(e) => set("authUser", e.target.value)}
                      required
                    />
                  </Field>
                  <Field label={fieldText(t, "instance", "authPassword", "label")}>
                    <input
                      className={FIELD}
                      type="password"
                      value={draft.authPassword}
                      onChange={(e) => set("authPassword", e.target.value)}
                      required
                    />
                  </Field>
                </div>
              )}

              {draft.accessMode === "ldap" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={fieldText(t, "instance", "ldapServer", "label")} hint={fieldText(t, "instance", "ldapServer", "help")}>
                    <input
                      className={FIELD}
                      value={draft.ldapServer}
                      onChange={(e) => set("ldapServer", e.target.value)}
                      required
                    />
                  </Field>
                  <Field label={fieldText(t, "instance", "ldapBaseDn", "label")}>
                    <input
                      className={FIELD}
                      value={draft.ldapBaseDn}
                      onChange={(e) => set("ldapBaseDn", e.target.value)}
                      required
                    />
                  </Field>
                  <Field label={fieldText(t, "instance", "ldapBindDn", "label")}>
                    <input
                      className={FIELD}
                      value={draft.ldapBindDn}
                      onChange={(e) => set("ldapBindDn", e.target.value)}
                      required
                    />
                  </Field>
                  <Field label={fieldText(t, "instance", "ldapBindPassword", "label")}>
                    <input
                      className={FIELD}
                      type="password"
                      value={draft.ldapBindPassword}
                      onChange={(e) => set("ldapBindPassword", e.target.value)}
                      required
                    />
                  </Field>
                </div>
              )}
              </>
            )}

            {error && <ErrorNote message={error} />}

            <div className="flex items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              {(sub > 0 || instances.length > 0 || onBack) && (
                <Button type="button" tone="ghost" onClick={subBack}>
                  {t("common.back")}
                </Button>
              )}
              <div className="ml-auto">
                <Button type="submit" tone="accent" loading={saving} disabled={saving}>
                  {last ? t("setup.instances.add") : t("common.continue")}
                </Button>
              </div>
            </div>
          </form>
        </Card>
      </div>
    );
  }

  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t("setup.instances.title")}</h2>
      <p className="mt-1.5 max-w-prose text-sm text-slate-500 dark:text-slate-400">
        {t("setup.instances.intro")}
      </p>

      {instances.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {instances.map((i) => (
            <li key={i.key} className="rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                    {i.displayName}
                  </p>
                  {(i.containerName || i.port) && (
                    <p className="truncate text-xs text-slate-400">
                      {[
                        i.containerName && t("setup.instances.containerName", { name: i.containerName }),
                        i.port && t("setup.instances.port", { port: i.port }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => toggleEditing(i.key)}
                  aria-label={editingKey === i.key ? t("common.close") : t("common.edit")}
                  title={editingKey === i.key ? t("common.close") : t("common.edit")}
                  className="shrink-0 rounded-lg p-1.5 text-accent-600 hover:bg-accent-50 dark:text-accent-400 dark:hover:bg-accent-900/30"
                >
                  {editingKey === i.key ? (
                    <span className="text-xs font-medium">{t("common.close")}</span>
                  ) : (
                    <IconEdit className="h-4 w-4" />
                  )}
                </button>
              </div>

              {editingKey === i.key && (
                <div className="border-t border-slate-200 px-3 py-3 dark:border-slate-800">
                  {editFields === null ? (
                    <p className="text-sm text-slate-400">{t("common.loading")}</p>
                  ) : (
                    <SchemaForm
                      kind="instance"
                      fields={editFields}
                      onSave={saveEdit}
                      saving={editSaving}
                      error={editError}
                      submitLabel={t("setup.instances.saveChanges")}
                      extraOptions={
                        editFields.find((f) => f.key === "providerType")?.value === "xtream"
                          ? {
                              authMode: (
                                <UseProviderCredentialsButton
                                  instanceKey={i.key}
                                  onDone={(fields) => setEditFields(fields)}
                                />
                              ),
                            }
                          : undefined
                      }
                    />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4">
        <Button type="button" tone="ghost" onClick={startAdding}>
          {t("setup.instances.addAnother")}
        </Button>
      </div>

      <div className="mt-5 flex items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        {onBack && (
          <Button type="button" tone="ghost" onClick={onBack}>
            {t("common.back")}
          </Button>
        )}
        <div className="ml-auto">
          <Button type="button" tone="accent" onClick={() => onNext()} disabled={instances.length === 0}>
            {instances.length === 0
              ? t("setup.instances.addOne")
              : t("setup.instances.continueWith", { count: instances.length })}
          </Button>
        </div>
      </div>
    </Card>
  );
}
