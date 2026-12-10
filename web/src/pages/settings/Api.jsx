import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ConfirmDialog, ErrorNote, FIELD } from "../../components/common.jsx";
import { api } from "../../lib/api.js";
import { useFormat } from "../../lib/useFormat.js";
import { errorText } from "../../lib/serverText.js";
import { Field, Section } from "./parts.jsx";

export default function Api() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormat();
  const [status, setStatus] = useState(null);
  const [token, setToken] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // "regenerate" | "revoke" | null — both break whatever uses the old token.
  const [confirming, setConfirming] = useState(null);

  useEffect(() => {
    api.apiToken().then(setStatus, setError);
  }, []);

  async function run(action) {
    setConfirming(null);
    setBusy(true);
    setError(null);
    try {
      if (action === "revoke") {
        setStatus(await api.revokeApiToken());
        setToken(null);
      } else {
        const created = await api.createApiToken();
        setToken(created.token);
        setStatus({ exists: true, createdAt: created.createdAt });
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (!status) return null;

  return (
    <Section
      title={t("settings.api.title")}
      description={t("settings.api.description")}
      footer={
        <>
          <Button
            tone="accent"
            loading={busy}
            onClick={() => (status.exists ? setConfirming("regenerate") : run("generate"))}
          >
            {status.exists ? t("settings.api.regenerate") : t("settings.api.generate")}
          </Button>
          {status.exists && (
            <Button tone="ghost" disabled={busy} onClick={() => setConfirming("revoke")}>
              {t("settings.api.revoke")}
            </Button>
          )}
        </>
      }
    >
      <p className="text-xs text-slate-600 dark:text-slate-400">
        {status.exists ? t("settings.api.exists", { when: formatDateTime(status.createdAt) }) : t("settings.api.none")}
      </p>

      {token && (
        <Field label={t("settings.api.newToken")} hint={t("settings.api.newTokenHint")}>
          <div className="flex gap-2">
            <input
              className={`${FIELD} font-mono`}
              readOnly
              value={token}
              onFocus={(e) => e.target.select()}
            />
            {navigator.clipboard && (
              <Button tone="ghost" onClick={() => navigator.clipboard.writeText(token)}>
                {t("common.copy")}
              </Button>
            )}
          </div>
        </Field>
      )}

      {error && <ErrorNote message={errorText(error, t)} />}

      <ConfirmDialog
        open={!!confirming}
        title={confirming === "revoke" ? t("settings.api.revokeTitle") : t("settings.api.replaceTitle")}
        body={t("settings.api.confirmBody")}
        confirmLabel={confirming === "revoke" ? t("settings.api.revoke") : t("settings.api.regenerate")}
        onConfirm={() => run(confirming)}
        onCancel={() => setConfirming(null)}
      />
    </Section>
  );
}
