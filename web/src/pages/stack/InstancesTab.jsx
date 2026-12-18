// web/src/pages/stack/InstancesTab.jsx
import { useEffect, useRef, useState } from "react";
import { Badge, Card, Button, FIELD } from "../../components/common.jsx";
import Sheet from "../../components/Sheet.jsx";
import SchemaForm from "../../components/SchemaForm.jsx";
import UseProviderCredentialsButton, { CopyProviderCredentialsButton } from "../../components/UseProviderCredentialsButton.jsx";
import { IconRefresh, IconEdit, IconTrash } from "../../components/Icons.jsx";
import { api } from "../../lib/api.js";
import { useUpdates } from "../../lib/updates.jsx";
import { previewContainerName } from "../../lib/containerName.js";
import HistoryPanel from "./HistoryPanel.jsx";
import { Trans, useTranslation } from "react-i18next";
import { errorText } from "../../lib/serverText.js";

const PORT_BAND_SIZE = 20;

// The band an instance's port is allocated from — a fixed 20 slots starting
// here. Only worth changing if that range is already taken by something else
// on the host; an instance whose port still fits the new range keeps it, one
// that doesn't gets moved to a free port in it (server-side, on save).
function PortRangeSetting({ settings, onSave, busy }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(String(settings.instancePortStart));
  const [error, setError] = useState(null);

  useEffect(() => {
    setDraft(String(settings.instancePortStart));
  }, [settings.instancePortStart]);

  async function save() {
    setError(null);
    try {
      await onSave({ instancePortStart: Number(draft) });
    } catch (err) {
      setError(errorText(err, t));
    }
  }

  const dirty = Number(draft) !== settings.instancePortStart;

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t("stack.instances.portRange.title")}</h2>
        <p className="mt-1 max-w-prose text-xs text-slate-500 dark:text-slate-400">
          {t("stack.instances.portRange.description", { size: PORT_BAND_SIZE, start: settings.instancePortStart, end: settings.instancePortStart + PORT_BAND_SIZE - 1 })}
        </p>
        {error && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <input
          type="number"
          className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          value={draft}
          disabled={busy}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button tone="ghost" onClick={save} disabled={busy || !dirty}>
          {t("common.save")}
        </Button>
      </div>
    </div>
  );
}

// The Suite-wide host folder that caches live under, one subfolder per
// instance. Changing it never moves files: when instances already use the old
// root, the user picks whether they follow the new root (starting empty) or
// stay pinned to their current folder.
function CacheRootSetting({ settings, onSave, busy }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(settings.cacheRoot || "");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setDraft(settings.cacheRoot || "");
  }, [settings.cacheRoot]);

  async function save(keepExisting) {
    setAsking(false);
    setError(null);
    try {
      await onSave({ cacheRoot: draft, keepExisting });
    } catch (err) {
      setError(errorText(err, t));
    }
  }

  const users = settings.cacheRootUsers || [];
  const dirty = draft.trim().replace(/\/+$/, "") !== (settings.cacheRoot || "");

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t("stack.instances.cacheRoot.title")}</h2>
        <p className="mt-1 max-w-prose text-xs text-slate-500 dark:text-slate-400">{t("stack.instances.cacheRoot.description")}</p>
        {error && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
      <div className="flex items-center gap-2">
        <input
          className={FIELD}
          value={draft}
          disabled={busy}
          placeholder={t("setup.features.rootPlaceholder")}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button tone="ghost" onClick={() => (settings.cacheRoot && users.length ? setAsking(true) : save(false))} disabled={busy || !dirty}>
          {t("common.save")}
        </Button>
      </div>
      <Sheet open={asking} onClose={() => setAsking(false)} title={t("stack.instances.cacheRoot.dialogTitle")}>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          {t("stack.instances.cacheRoot.dialogBody", { list: users.join(", ") })}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <Button tone="accent" onClick={() => save(false)}>{t("stack.instances.cacheRoot.switch")}</Button>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t("stack.instances.cacheRoot.switchHelp")}</p>
          <Button onClick={() => save(true)}>{t("stack.instances.cacheRoot.keep")}</Button>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t("stack.instances.cacheRoot.keepHelp")}</p>
        </div>
      </Sheet>
    </div>
  );
}

// Removing an instance asks about its database rather than deciding for you.
// The container is trivially rebuilt; the watch history is not, so keeping it
// is the default and dropping it needs the name typed back.
function RemoveInstanceDialog({ instance, dropDatabase, onToggleDrop, onConfirm, onCancel }) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (!instance) setTyped("");
  }, [instance]);

  // Sheet keeps rendering through its exit animation, so hold the last instance.
  const last = useRef(null);
  if (instance) last.current = instance;
  const shown = last.current;
  if (!shown) return null;

  const confirmed = !dropDatabase || typed === shown.displayName;

  return (
    <Sheet open={!!instance} onClose={onCancel} title={t("stack.instances.removeDialog.title", { name: shown.displayName })}>
      <div>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("stack.instances.removeDialog.body")}</p>

        <label className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
          <input
            type="checkbox"
            checked={dropDatabase}
            onChange={(e) => onToggleDrop(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
          />
          <span className="text-xs text-slate-600 dark:text-slate-400">
            <Trans
              i18nKey="stack.instances.removeDialog.dropDatabase"
              values={{ database: shown.databaseName }}
              components={{
                code: <code className="rounded bg-slate-100 px-1 dark:bg-slate-800" />,
                warn: <strong className="text-rose-600 dark:text-rose-400" />,
              }}
            />
          </span>
        </label>

        {dropDatabase && (
          <label className="mt-3 flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              <Trans
                i18nKey="stack.instances.removeDialog.typeToConfirm"
                values={{ name: shown.displayName }}
                components={{ strong: <strong /> }}
              />
            </span>
            <input
              className={FIELD}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
            />
          </label>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <Button tone="ghost" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
          <Button tone="rose" onClick={onConfirm} disabled={!confirmed}>
            {dropDatabase ? t("stack.instances.removeDialog.confirmDrop") : t("common.remove")}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

function ConnectInfo({ instances }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-xl border border-accent-200 bg-accent-50 px-4 py-3 text-xs text-accent-800 dark:border-accent-900/50 dark:bg-accent-900/20 dark:text-accent-300">
      <p className="text-sm font-medium">{t("stack.connect.title")}</p>
      <p className="mt-1 max-w-prose text-accent-700 dark:text-accent-400">{t("stack.connect.body")}</p>
      <ul className="mt-2.5 flex flex-col gap-1.5">
        {instances.map((instance) => (
          <li key={instance.key}>
            <span className="font-medium">{instance.displayName}</span>
            <br />
            {t("stack.connect.internal")}{" "}
            <span className="font-mono">{t("stack.connect.internalAddress", { port: instance.port })}</span>
            {instance.publicBaseUrl && (
              <>
                <br />
                {t("stack.connect.public")} <span className="font-mono">{instance.publicBaseUrl}</span>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function InstancesTab({
  settings,
  onSaveSettings,
  instances,
  portBand,
  containerPrefix,
  busy,
  onAdd,
  onEdit,
  onConfirmRemove,
  onPull,
  onPullAll,
  onRestored,
}) {
  const { t } = useTranslation();
  const { versions } = useUpdates();
  const [adding, setAdding] = useState(false);
  const [addFields, setAddFields] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [editingKey, setEditingKey] = useState(null);
  const [editFields, setEditFields] = useState(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState(null);

  const [instanceToRemove, setInstanceToRemove] = useState(null);
  const [dropDatabase, setDropDatabase] = useState(false);

  useEffect(() => {
    if (!adding || addFields) return;
    api.componentFields("instance").then((res) => setAddFields(res.fields));
  }, [adding, addFields]);

  useEffect(() => {
    if (!editingKey || editFields) return;
    api.componentFields("instance", editingKey).then((res) => setEditFields(res.fields));
  }, [editingKey, editFields]);

  function toggleAdding() {
    setEditingKey(null);
    setEditFields(null);
    setAdding((v) => !v);
    setAddFields(null);
    setError(null);
  }

  function toggleEditing(key) {
    setAdding(false);
    setAddFields(null);
    setError(null);
    setEditingKey((current) => (current === key ? null : key));
    setEditFields(null);
    setEditError(null);
  }

  async function create(patch) {
    setSaving(true);
    setError(null);
    try {
      await onAdd(patch);
      setAdding(false);
      setAddFields(null);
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
      await onEdit(editingKey, patch);
      setEditingKey(null);
      setEditFields(null);
    } catch (err) {
      setEditError(errorText(err, t));
    } finally {
      setEditSaving(false);
    }
  }

  async function confirmRemove() {
    const target = instanceToRemove;
    const drop = dropDatabase;
    setInstanceToRemove(null);
    setDropDatabase(false);
    await onConfirmRemove(target.key, { dropDatabase: drop });
  }

  const updatable = new Set(
    (versions?.components ?? []).filter((c) => c.kind === "instance" && c.latest).map((c) => c.key)
  );

  return (
    <div className="flex flex-col gap-4">
      {instances.length > 0 && <ConnectInfo instances={instances} />}

      {settings && (
        <Card className="p-5">
          <PortRangeSetting settings={settings} onSave={onSaveSettings} busy={busy} />
        </Card>
      )}
      {settings && (
        <Card className="p-5">
          <CacheRootSetting settings={settings} onSave={onSaveSettings} busy={busy} />
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t("stack.instances.title")}</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("stack.instances.subtitle", { first: portBand?.first, last: portBand?.last })}</p>
          </div>
          <div className="flex items-center gap-2">
            {instances.length > 1 && updatable.size > 0 && (
              <Button tone="ghost" onClick={onPullAll} disabled={busy}>
                {t("stack.instances.updateAll")}
              </Button>
            )}
            <Button tone="accent" onClick={toggleAdding} disabled={busy}>
              {adding ? t("common.cancel") : t("stack.instances.add")}
            </Button>
          </div>
        </div>

        {instances.length === 0 && !adding && (
          <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">{t("stack.instances.empty")}</p>
        )}

        {instances.length > 0 && (
          <ul>
            {instances.map((instance) => (
              <li key={instance.key} className="border-b border-slate-200 last:border-b-0 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
                      <span className="truncate">{instance.displayName}</span>
                      {instance.passThrough && <Badge>{t("stack.instances.passThrough")}</Badge>}
                    </p>
                    {(instance.containerName || instance.port) && (
                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        {[
                          instance.containerName && t("stack.instances.containerName", { name: instance.containerName }),
                          instance.port && t("stack.instances.port", { port: instance.port }),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {updatable.has(instance.key) && (
                      <button
                        onClick={() => onPull(instance.key)}
                        disabled={busy}
                        aria-label={t("stack.card.checkUpdates")}
                        title={t("stack.instances.checkUpdatesTitle")}
                        className="rounded-lg p-1.5 text-accent-600 hover:bg-accent-50 disabled:opacity-50 dark:text-accent-400 dark:hover:bg-accent-900/30"
                      >
                        <IconRefresh className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      onClick={() => toggleEditing(instance.key)}
                      disabled={busy}
                      aria-label={editingKey === instance.key ? t("common.close") : t("common.edit")}
                      title={editingKey === instance.key ? t("common.close") : t("common.edit")}
                      className="rounded-lg p-1.5 text-accent-600 hover:bg-accent-50 disabled:opacity-50 dark:text-accent-400 dark:hover:bg-accent-900/30"
                    >
                      {editingKey === instance.key ? (
                        <span className="text-xs font-medium">{t("common.close")}</span>
                      ) : (
                        <IconEdit className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      onClick={() => setInstanceToRemove(instance)}
                      disabled={busy}
                      aria-label={t("common.remove")}
                      title={t("common.remove")}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-900/30"
                    >
                      <IconTrash className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {editingKey === instance.key && (
                  <div className="border-t border-slate-200 px-5 py-5 dark:border-slate-800">
                    {editFields === null ? (
                      <p className="text-sm text-slate-400">{t("common.loading")}</p>
                    ) : (
                      <SchemaForm
                        kind="instance"
                        fields={editFields}
                        onSave={saveEdit}
                        saving={editSaving}
                        error={editError}
                        submitLabel={t("stack.instances.saveChanges")}
                        componentKey={instance.key}
                        extraOptions={
                          editFields.find((f) => f.key === "providerType")?.value === "xtream"
                            ? {
                                authMode: (
                                  <UseProviderCredentialsButton
                                    instanceKey={instance.key}
                                    onDone={(fields) => setEditFields(fields)}
                                  />
                                ),
                              }
                            : undefined
                        }
                      />
                    )}

                    <HistoryPanel
                      kind="instance"
                      componentKey={instance.key}
                      busy={busy}
                      onRestored={async () => {
                        setEditFields(null);
                        await onRestored();
                      }}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {adding && (
          <div className="border-t border-slate-200 px-5 py-5 dark:border-slate-800">
            {addFields === null ? (
              <p className="text-sm text-slate-400">{t("common.loading")}</p>
            ) : (
              <SchemaForm
                kind="instance"
                fields={addFields}
                onSave={create}
                saving={saving}
                error={error}
                submitLabel={t("stack.instances.create")}
                extraOptions={{
                  authMode: (draft, set) => <CopyProviderCredentialsButton draft={draft} set={set} />,
                }}
                preview={(draft) => (
                  <p className="-mt-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {t("stack.instances.containerName", { name: previewContainerName(draft, { prefix: containerPrefix, existingKeys: instances.map((i) => i.key) }) })}
                  </p>
                )}
              />
            )}
          </div>
        )}
      </Card>

      <RemoveInstanceDialog
        instance={instanceToRemove}
        dropDatabase={dropDatabase}
        onToggleDrop={setDropDatabase}
        onConfirm={confirmRemove}
        onCancel={() => {
          setInstanceToRemove(null);
          setDropDatabase(false);
        }}
      />
    </div>
  );
}
