import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../components/common.jsx";
import { api } from "./api.js";

// Returns [ask, dialog]: call ask() to open the confirm dialog, render dialog once.
// The api layer's 401 handler returns the UI to the sign-in screen; this only
// has to make the next request unauthenticated.
export function useSignOut() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  async function signOut() {
    setOpen(false);
    try {
      await api.logout();
    } finally {
      window.location.assign("/");
    }
  }
  const dialog = (
    <ConfirmDialog
      open={open}
      title={t("nav.signOutTitle")}
      body={t("nav.signOutBody")}
      confirmLabel={t("nav.signOut")}
      onConfirm={signOut}
      onCancel={() => setOpen(false)}
    />
  );
  return [() => setOpen(true), dialog];
}
