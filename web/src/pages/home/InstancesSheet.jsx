import { useTranslation } from "react-i18next";
import Sheet from "../../components/Sheet.jsx";
import { Badge, StatusDot, ErrorNote } from "../../components/common.jsx";
import { SubscriptionDetail } from "../../components/Subscription.jsx";
import { useFormat } from "../../lib/useFormat.js";

function FeatureBadge({ on, label }) {
  return <Badge tone={on ? "accent" : "slate"}>{label}</Badge>;
}

export default function InstancesSheet({ open, onClose, instances }) {
  const { t } = useTranslation();
  const { formatDuration, formatDateTime } = useFormat();
  return (
    <Sheet open={open} onClose={onClose} title={t("nav.instances")}>
      {instances.length === 0 ? (
        <ErrorNote message={t("instances.none")} />
      ) : (
        <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
          {instances.map((i) => (
            <div key={i.id} className="py-4 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <StatusDot online={i.online} />
                  <span className="truncate font-semibold">{i.name}</span>
                </div>
                <Badge tone={i.online ? "green" : "rose"}>{i.online ? t("common.online") : t("common.offline")}</Badge>
              </div>
              <p className="mt-1 truncate text-xs text-[var(--smuted)]">{i.url}</p>
              {i.online ? (
                <>
                  <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
                    {[
                      [t("instances.streams"), i.stats?.active_streams ?? i.status?.streams_count],
                      [t("common.viewers"), i.stats?.active_viewers ?? i.status?.users_count_active],
                    ].map(([label, n]) => (
                      <div key={label}>
                        <dt className="text-xs text-[var(--smuted)]">{label}</dt>
                        <dd className="font-medium">{n ?? "–"}</dd>
                      </div>
                    ))}
                    <div>
                      <dt className="text-xs text-[var(--smuted)]">{t("common.uptime")}</dt>
                      <dd className="font-medium">{i.instance ? formatDuration(i.instance.uptime_seconds) : "–"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--smuted)]">{t("instances.started")}</dt>
                      <dd className="font-medium">{i.instance ? formatDateTime(i.instance.started_at) : "–"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--smuted)]">{t("instances.database")}</dt>
                      <dd className="font-medium">{i.instance?.db_connected ? t("instances.connected") : "–"}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <FeatureBadge on={i.instance?.discord_enabled} label={t("instances.discord")} />
                    <FeatureBadge on={i.instance?.vod_cache_enabled} label={t("instances.vodCache")} />
                    <FeatureBadge on={i.instance?.catchup_enabled} label={t("instances.catchup")} />
                  </div>
                  <SubscriptionDetail provider={i.provider} />
                </>
              ) : (
                <p className="mt-3 text-sm text-rose-500 dark:text-rose-400">{i.error || t("common.unreachable")}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}
