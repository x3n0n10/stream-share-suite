import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import AliasLink from "../../components/AliasLink.jsx";
import Segmented from "../../components/Segmented.jsx";
import HoursSelect from "../../components/HoursSelect.jsx";
import { Card, Badge, EmptyState, ErrorNote, RefreshError, Skeleton, RefreshButton, PollStatus, Toolbar } from "../../components/common.jsx";
import { IconTag } from "../../components/Icons.jsx";
import { api } from "../../lib/api.js";
import { usePolling } from "../../lib/usePolling.js";
import { streamTypeText } from "../../lib/format.js";
import { useFormat } from "../../lib/useFormat.js";
import { isAliasableId } from "../../lib/aliasing.js";
import { useDesktop } from "../../lib/useDesktop.js";
import { FailoverNote, viaBar } from "../../components/StreamBits.jsx";

export default function HistoryPanel({ pollIntervalMs }) {
  const { t } = useTranslation();
  const desktop = useDesktop();
  const { formatDuration, formatRelativeTime, formatDateTime } = useFormat();
  const [hours, setHours] = useState(24);
  const [search, setSearch] = useState("");
  const [relativeTime, setRelativeTime] = useState(
    () => localStorage.getItem("historyWhenFormat") === "relative"
  );

  const toggleWhenFormat = (relative) => {
    setRelativeTime(relative);
    localStorage.setItem("historyWhenFormat", relative ? "relative" : "date");
  };
  const { data, error, loading, updatedAt, refresh } = usePolling(
    () => api.history(hours, 200),
    pollIntervalMs,
    [hours]
  );

  const feed = data?.feed || [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return feed;
    return feed.filter(
      (e) =>
        e.username?.toLowerCase().includes(q) ||
        e.display_name?.toLowerCase().includes(q) ||
        e.stream_title?.toLowerCase().includes(q) ||
        e.instance_name?.toLowerCase().includes(q) ||
        e.via?.toLowerCase().includes(q) ||
        e.via_channel?.toLowerCase().includes(q)
    );
  }, [feed, search]);

  return (
    <>
      <Toolbar>
        <HoursSelect hours={hours} onChange={setHours} />
        <Segmented
          value={relativeTime ? "relative" : "date"}
          onChange={(id) => toggleWhenFormat(id === "relative")}
          options={[{ id: "date", label: t("history.date") }, { id: "relative", label: t("history.relative") }]}
        />
        <RefreshButton onClick={refresh} />
      </Toolbar>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <input
          type="search"
          placeholder={t("history.searchPlaceholder")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-xs rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm shadow-sm focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500 dark:border-slate-700 dark:bg-slate-900"
        />
        <PollStatus updatedAt={updatedAt} />
      </div>

      {error && <RefreshError error={error} />}
      {data?.errors?.length > 0 && (
        <div className="mt-2 space-y-1">
          {data.errors.map((e) => (
            <ErrorNote key={e.instanceId} message={`${e.instanceName}: ${e.error}`} />
          ))}
        </div>
      )}

      <div className="mt-4">
        {loading && !data ? (
          <Skeleton className="h-96" />
        ) : filtered.length === 0 ? (
          <EmptyState title={t("history.empty")} subtitle={t("history.emptyHint")} />
        ) : !desktop ? (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((e, idx) => (
                <li
                  key={`${e.instance_id}-${idx}-${e.start_time}`}
                  className={`flex min-w-0 flex-col gap-1 px-4 py-3${viaBar(e)}`}
                >
                  <p className="line-clamp-2 break-words text-sm font-medium text-slate-800 dark:text-slate-100">{e.stream_title}</p>
                  <FailoverNote s={e} asOverview={false} className="break-words" />
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="min-w-0 break-words font-medium text-slate-700 dark:text-slate-200">{e.display_name || e.username}</span>
                    {e.display_name && e.display_name !== e.username && <span className="break-all">{e.username}</span>}
                    {isAliasableId(e.username, e.display_name) && (
                      <AliasLink ip={e.username} className="inline-flex items-center hover:text-accent-600 dark:hover:text-accent-400">
                        <IconTag className="h-3 w-3" />
                      </AliasLink>
                    )}
                    <span className="break-words">{[e.instance_name, streamTypeText(t, e.stream_type)].filter(Boolean).join(" · ")}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400" title={relativeTime ? formatDateTime(e.start_time) : undefined}>
                    {relativeTime ? formatRelativeTime(e.start_time, { withTime: true }) : formatDateTime(e.start_time)} · {formatDuration(e.duration_sec)}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-100 bg-accent-50 text-left text-xs uppercase tracking-wide text-accent-700 dark:border-slate-800 dark:bg-accent-900/20 dark:text-accent-300">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{t("common.instance")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("common.type")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("common.when")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("common.user")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("common.title")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("common.duration")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 [&>tr:nth-child(even)]:bg-accent-50/50 dark:[&>tr:nth-child(even)]:bg-accent-900/10">
                  {filtered.map((e, idx) => (
                    <tr key={`${e.instance_id}-${idx}-${e.start_time}`}>
                      <td
                        className={`px-4 py-2.5 text-slate-500 dark:text-slate-400${viaBar(e)}`}
                      >
                        {e.instance_name}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone="slate">{streamTypeText(t, e.stream_type)}</Badge>
                      </td>
                      <td
                        className="whitespace-nowrap px-4 py-2.5 text-slate-500 dark:text-slate-400"
                        title={relativeTime ? formatDateTime(e.start_time) : undefined}
                      >
                        {relativeTime
                          ? formatRelativeTime(e.start_time, { withTime: true })
                          : formatDateTime(e.start_time)}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-100">
                        {e.display_name || e.username}
                        {e.display_name && e.display_name !== e.username && (
                          <span className="ml-1.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                            {e.username}
                          </span>
                        )}
                        {isAliasableId(e.username, e.display_name) && (
                          <AliasLink
                            ip={e.username}
                            className="ml-1.5 inline-flex items-center align-middle text-slate-400 hover:text-accent-600 dark:text-slate-500 dark:hover:text-accent-400"
                          >
                            <IconTag className="h-3 w-3" />
                          </AliasLink>
                        )}
                      </td>
                      <td className="max-w-[16rem] px-4 py-2.5">
                        <p className="truncate">{e.stream_title}</p>
                        <FailoverNote s={e} asOverview={false} />
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                        {formatDuration(e.duration_sec)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
