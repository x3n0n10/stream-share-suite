import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ErrorNote, FIELD } from "../../components/common.jsx";
import { api } from "../../lib/api.js";

import { errorText } from "../../lib/serverText.js";
import { Field, Section } from "./parts.jsx";

export default function Password() {
  const { t } = useTranslation();
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  return (
    <Section
      title={t("settings.password.title")}
      description={t("settings.password.description")}
      footer={
        <Button
          tone="accent"
          loading={busy}
          disabled={!currentPassword || !newPassword}
          onClick={async () => {
            setBusy(true);
            setError(null);
            setDone(false);
            try {
              await api.changePassword(currentPassword, newPassword);
              setCurrent("");
              setNew("");
              setDone(true);
            } catch (err) {
              setError(err);
            } finally {
              setBusy(false);
            }
          }}
        >
          {t("settings.password.submit")}
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("settings.password.current")}>
          <input
            className={FIELD}
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
          />
        </Field>
        <Field label={t("settings.password.new")} hint={t("settings.password.newHint")}>
          <input
            className={FIELD}
            type="password"
            value={newPassword}
            onChange={(e) => setNew(e.target.value)}
            autoComplete="new-password"
          />
        </Field>
      </div>
      {error && <ErrorNote message={errorText(error, t)} />}
      {done && <p className="text-xs text-emerald-700 dark:text-emerald-400">{t("settings.password.changed")}</p>}
    </Section>
  );
}
