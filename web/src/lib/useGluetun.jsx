import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../components/common.jsx";
import { api } from "./api.js";
import { usePolling } from "./usePolling.js";

// gluetun's public IP response field names have varied across versions —
// read defensively and fall back to showing the raw JSON so nothing is lost.
export function pick(obj, keys) {
  for (const k of keys) {
    if (obj?.[k]) return obj[k];
  }
  return null;
}

export function vpnStatusLabel(status, t) {
  return status === "running" ? t("vpn.status.connected") : status === "stopped" ? t("vpn.status.disconnected") : status || t("vpn.status.unknown");
}

const SETTLE_TIMEOUT_MS = 20000;

// Polls gluetun status and owns the reconnect flow (job + fast polling while
// reconnecting/settling), shared by the VPN page and Home's VPN card.
export function useGluetun(pollIntervalMs) {
  const [reconnecting, setReconnecting] = useState(false);
  const [settling, setSettling] = useState(false); // reconnect finished; still fast-polling for a real IP
  const [reconnectError, setReconnectError] = useState(null);
  const settleDeadlineRef = useRef(0);
  const fastPoll = reconnecting || settling;
  const poll = usePolling(() => api.gluetunStatus(), fastPoll ? 1000 : pollIntervalMs, []);
  const { data, refresh } = poll;

  // Once settling, keep re-checking each freshly-polled result: stop as soon
  // as a real IP shows up, or after SETTLE_TIMEOUT_MS if it never does (at
  // which point publicIpError is shown instead — see the Exit IP card).
  useEffect(() => {
    if (!settling) return;
    // A usable IP is one the display can show (see pick above).
    if (pick(data?.publicIp, ["public_ip", "ip"]) || Date.now() >= settleDeadlineRef.current) {
      setSettling(false);
    }
  }, [settling, data]);

  async function reconnect() {
    setReconnectError(null);
    setReconnecting(true);
    try {
      await api.gluetunReconnect();
    } catch (err) {
      setReconnectError(err);
    } finally {
      await refresh();
      setReconnecting(false);
      settleDeadlineRef.current = Date.now() + SETTLE_TIMEOUT_MS;
      setSettling(true);
    }
  }

  return { ...poll, reconnecting, settling, reconnectError, reconnect };
}

export function ReconnectDialog({ open, onConfirm, onCancel }) {
  const { t } = useTranslation();
  return (
    <ConfirmDialog
      open={open}
      title={t("vpn.reconnectTitle")}
      body={t("vpn.reconnectBody")}
      confirmLabel={t("vpn.reconnect")}
      tone="rose"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
