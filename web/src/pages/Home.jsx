import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Shell from "../components/Shell.jsx";
import InstancesSheet from "./home/InstancesSheet.jsx";
import { useConfig } from "../lib/ConfigContext.jsx";
import { useUpdates } from "../lib/updates.jsx";
import { useGluetun, ReconnectDialog, vpnStatusLabel } from "../lib/useGluetun.jsx";
import { countActive } from "../lib/shareLinks.js";
import { errorText } from "../lib/serverText.js";
import { Card, Badge, StatusDot, Button, EmptyState, RefreshError, ErrorNote, Skeleton, TechSummary, RefreshButton, PollStatus } from "../components/common.jsx";
import { IconUsers, IconTag } from "../components/Icons.jsx";
import { api } from "../lib/api.js";
import { usePolling } from "../lib/usePolling.js";
import { streamTypeText } from "../lib/format.js";
import { isAliasableId } from "../lib/aliasing.js";
import { sortNowPlaying } from "../lib/nowPlaying.js";
import {failoverNote } from "../lib/failover.js";

// stream-share instances running the IP-alias feature return viewers as
// {id, display_name} objects instead of plain username/IP strings — support
// both so this keeps working against older instances too.
function viewerId(v) {
  return typeof v === "string" ? v : v.id;
}
function viewerLabel(v) {
  return typeof v === "string" ? v : v.display_name || v.id;
}
function isAliasable(v) {
  return isAliasableId(viewerId(v), viewerLabel(v));
}

export default function Home({ pollIntervalMs }) {
  const { t } = useTranslation();
  const config = useConfig();
  const { available } = useUpdates();
  const { data, error, loading, updatedAt, refresh } = usePolling(() => api.overview(), pollIntervalMs);
  const [instancesOpen, setInstancesOpen] = useState(false);

  const instances = useMemo(() => data?.instances || [], [data]);
  const nowPlaying = useMemo(
    () =>
      sortNowPlaying(
        instances.flatMap((i) => (i.status?.summary || []).map((s) => ({ ...s, instanceName: i.name, instanceId: i.id })))
      ),
    [instances]
  );

  return (
    <Shell title={t("nav.home")} actions={<RefreshButton onClick={refresh} />}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <PollStatus updatedAt={updatedAt} />
        {error && <RefreshError error={error} />}
      </div>

      {loading && !data ? (
        <PageSkeleton />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 lg:order-1 order-2">
            <section>
              <h2 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-300">{t("overview.nowPlaying")}</h2>
              {nowPlaying.length === 0 ? (
                <EmptyState title={t("overview.nothingPlaying")} subtitle={t("overview.nothingPlayingHint")} />
              ) : (
                <Card className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                        <tr>
                          <th className="px-4 py-2.5 font-medium">{t("common.title")}</th>
                          <th className="px-4 py-2.5 font-medium">{t("common.instance")}</th>
                          <th className="px-4 py-2.5 font-medium">{t("common.type")}</th>
                          <th className="px-4 py-2.5 font-medium">{t("common.viewers")}</th>
                          <th className="px-4 py-2.5 font-medium">{t("common.since")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {nowPlaying.map((s, idx) => (
                          <tr key={`${s.instanceId}-${s.stream_id}-${idx}`}>
                            <td className={`max-w-[16rem] px-4 py-2.5${s.via ? " shadow-[inset_3px_0_0_theme(colors.amber.500)]" : ""}`}>
                              <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                                {s.stream_title || s.stream_id}
                                {s.epg_channel_id && (
                                  <span className="ml-1.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                                    {s.epg_channel_id}
                                  </span>
                                )}
                              </p>
                              {s.via && (
                                <p className="text-xs text-amber-600 dark:text-amber-400">{failoverNote(s, true, t)}</p>
                              )}
                              <TechSummary tech={s.tech} className="truncate" />
                            </td>
                            <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">{s.instanceName}</td>
                            <td className="px-4 py-2.5">
                              <Badge tone="slate">{streamTypeText(t, s.stream_type)}</Badge>
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="flex items-center gap-1 font-medium">
                                <IconUsers className="h-3.5 w-3.5 text-slate-400" />
                                {s.viewer_count}
                              </span>
                              {s.viewers?.length > 0 && (
                                <div className="mt-1 flex max-w-[10rem] flex-wrap gap-1">
                                  {s.viewers.map((v) =>
                                    isAliasable(v) ? (
                                      <Link
                                        key={viewerId(v)}
                                        to={`/aliases?ip=${encodeURIComponent(viewerId(v))}`}
                                        title={t("common.addAliasFor", { ip: viewerId(v) })}
                                        className="flex items-center gap-0.5 rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[11px] text-slate-500 hover:border-accent-400 hover:text-accent-600 dark:border-slate-600 dark:text-slate-400 dark:hover:border-accent-500 dark:hover:text-accent-400"
                                      >
                                        {viewerLabel(v)}
                                        <IconTag className="h-2.5 w-2.5" />
                                      </Link>
                                    ) : (
                                      <span
                                        key={viewerId(v)}
                                        className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                      >
                                        {viewerLabel(v)}
                                      </span>
                                    )
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">{s.duration}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
          </section>
          </div>
          <div className="order-1 flex flex-col gap-3 lg:order-2">
            {available && (
              <Card glass className="flex items-center justify-between gap-3 p-4">
                <span className="text-sm font-medium">{t("versions.updateAvailable")}</span>
                <Link viewTransition to="/settings/stack?plan=1" className="text-sm font-semibold text-accent-600 hover:underline dark:text-accent-400">
                  {t("home.review")}
                </Link>
              </Card>
            )}
            <button type="button" onClick={() => setInstancesOpen(true)} className="rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-500">
              <Card glass className="p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--smuted)]">{t("nav.instances")}</p>
                <p className="mt-1 text-xl font-semibold">
                  {t("home.online", { online: instances.filter((i) => i.online).length, total: instances.length })}
                </p>
              </Card>
            </button>
            {config?.gluetun?.enabled && <VpnCard pollIntervalMs={pollIntervalMs} />}
            <SharesCard instances={config?.instances || []} />
          </div>
        </div>
      )}
      <InstancesSheet open={instancesOpen} onClose={() => setInstancesOpen(false)} instances={instances} />
    </Shell>
  );
}

function VpnCard({ pollIntervalMs }) {
  const { t } = useTranslation();
  const { data, reconnecting, settling, reconnectError, reconnect } = useGluetun(pollIntervalMs);
  const [confirm, setConfirm] = useState(false);
  const status = data?.vpn?.status;
  return (
    <Card glass className="p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--smuted)]">{t("nav.vpn")}</p>
        <Link viewTransition to="/settings/vpn" className="text-xs font-semibold text-accent-600 hover:underline dark:text-accent-400">
          {t("home.vpnSettings")}
        </Link>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <StatusDot online={status === "running"} />
        <p className="text-xl font-semibold">{data ? vpnStatusLabel(status, t) : "…"}</p>
        {(reconnecting || settling) && <Badge tone="amber">{reconnecting ? t("vpn.reconnecting") : t("vpn.waitingForIp")}</Badge>}
      </div>
      {data?.vpnError && <ErrorNote message={data.vpnError} />}
      {reconnectError && <ErrorNote message={errorText(reconnectError, t)} />}
      <div className="mt-3">
        <Button tone="ghost" disabled={!data || reconnecting} loading={reconnecting} onClick={() => setConfirm(true)}>
          {t("vpn.reconnect")}
        </Button>
      </div>
      <ReconnectDialog
        open={confirm}
        onConfirm={() => {
          setConfirm(false);
          reconnect();
        }}
        onCancel={() => setConfirm(false)}
      />
    </Card>
  );
}

// Instances that fail or predate share links simply don't count.
async function loadActiveShares(instances) {
  const results = await Promise.allSettled(instances.map((i) => api.shares(i.id)));
  const lists = results.filter((r) => r.status === "fulfilled").map((r) => r.value.shares || []);
  return countActive(lists, Date.now());
}

// One request per instance per tick, so it polls slower than the page.
const SHARES_POLL_MS = 60_000;

function SharesCard({ instances }) {
  const { t } = useTranslation();
  const idKey = useMemo(() => instances.map((i) => i.id).join(), [instances]);
  const { data } = usePolling(() => loadActiveShares(instances), SHARES_POLL_MS, [idKey]);
  return (
    <Link viewTransition to="/content?tab=shares">
      <Card glass className="p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--smuted)]">{t("home.sharedLinks")}</p>
        <p className="mt-1 text-xl font-semibold">{data == null ? "–" : t("home.activeShares", { count: data })}</p>
      </Card>
    </Link>
  );
}

function PageSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <Skeleton className="h-40 lg:col-span-2" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    </div>
  );
}
