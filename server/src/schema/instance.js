// A StreamShare instance: one IPTV provider account, shared with several
// users. This is the first kind of which there can be many, so unlike gluetun
// and postgres its components carry a key.
//
// stream-share reads roughly fifty environment variables. Modelling all of
// them would be a worse form than modelling the dozen that decide whether it
// runs at all, so the rest go through extraEnv — the same escape hatch the
// gluetun schema uses for its long tail of providers.
//
// Several values are conspicuously absent because the Suite computes them
// rather than asking (see reconcile/instance.js):
//
//   PORT                  allocated from a band, so two instances cannot clash
//   INTERNAL_API_KEY      generated, so an instance is reachable by the
//                         dashboard the moment it exists and nobody types a key
//   DB_*                  derived from the postgres component plus this
//                         instance's own generated database and role
//   INSTANCE_NAME         the display name below
//   CACHE_FOLDER          fixed at the mount point of the cache volume
//   HEALTHCHECK_TIMES,
//   HEALTHCHECK_MIN_INTERVAL_SECONDS  fixed to "off" / a short throttle when
//                         health checking is on — the VPN watchdog's own
//                         schedule decides when to probe, not the instance's

import { CONTAINER_NAME_RULE } from "./registry.js";

// Features pass-through turns off: the form greys them out (values kept).
const PASS_THROUGH_DISABLES = { disabledWhen: { key: "passThrough", equals: "true" }, disabledHint: "passThrough" };

export const INSTANCE_SCHEMA = {
  kind: "instance",
  label: "StreamShare instance",
  fields: [
    {
      key: "displayName",
      envVar: null,
      label: "Name",
      help: "How this provider appears in the dashboard, e.g. \"Provider 1\".",
      group: "Instance",
      required: true,
    },

    // --- provider -----------------------------------------------------------
    {
      key: "providerType",
      envVar: null,
      label: "Playlist source",
      help: "Xtream unlocks VOD, series, EPG and subscription status. Pick M3U only if your provider doesn't offer an Xtream API.",
      type: "select",
      options: ["xtream", "m3u"],
      optionLabels: { xtream: "Xtream API", m3u: "M3U playlist" },
      default: "xtream",
      group: "Provider",
      required: true,
    },
    {
      key: "xtreamBaseUrl",
      envVar: "XTREAM_BASE_URL",
      label: "Xtream base URL",
      help: "Your provider's portal address and port, e.g. http://provider.example:8080",
      group: "Provider",
      required: true,
      dependsOn: { key: "providerType", equals: "xtream" },
    },
    {
      key: "xtreamUser",
      envVar: "XTREAM_USER",
      label: "Xtream username",
      group: "Provider",
      required: true,
      dependsOn: { key: "providerType", equals: "xtream" },
    },
    {
      key: "xtreamPassword",
      envVar: "XTREAM_PASSWORD",
      label: "Xtream password",
      group: "Provider",
      secret: true,
      required: true,
      dependsOn: { key: "providerType", equals: "xtream" },
    },
    {
      key: "m3uUrl",
      envVar: "M3U_URL",
      label: "M3U URL",
      help: "The provider's M3U playlist URL.",
      group: "Provider",
      required: true,
      dependsOn: { key: "providerType", equals: "m3u" },
    },

    // --- who may use it -----------------------------------------------------
    {
      key: "authMode",
      envVar: null,
      label: "How users sign in",
      type: "select",
      options: ["basic", "ldap"],
      optionLabels: { basic: "Username & password", ldap: "LDAP" },
      default: "basic",
      group: "Access",
      required: true,
    },
    {
      key: "authUser",
      envVar: "AUTH_USER",
      label: "Username",
      group: "Access",
      required: true,
      dependsOn: { key: "authMode", equals: "basic" },
    },
    {
      key: "authPassword",
      envVar: "AUTH_PASSWORD",
      label: "Password",
      group: "Access",
      secret: true,
      required: true,
      dependsOn: { key: "authMode", equals: "basic" },
    },
    {
      key: "ldapServer",
      envVar: "LDAP_SERVER",
      label: "LDAP server",
      help: "e.g. ldap://ldap.example:389",
      group: "Access",
      required: true,
      dependsOn: { key: "authMode", equals: "ldap" },
    },
    {
      key: "ldapBaseDn",
      envVar: "LDAP_BASE_DN",
      label: "Base DN",
      group: "Access",
      required: true,
      dependsOn: { key: "authMode", equals: "ldap" },
    },
    {
      key: "ldapBindDn",
      envVar: "LDAP_BIND_DN",
      label: "Bind DN",
      group: "Access",
      required: true,
      dependsOn: { key: "authMode", equals: "ldap" },
    },
    {
      key: "ldapBindPassword",
      envVar: "LDAP_BIND_PASSWORD",
      label: "Bind password",
      group: "Access",
      secret: true,
      required: true,
      dependsOn: { key: "authMode", equals: "ldap" },
    },
    {
      key: "ldapRequiredGroup",
      envVar: "LDAP_REQUIRED_GROUP",
      label: "Required group",
      help: "Only members of this group may sign in.",
      group: "Access",
      advanced: true,
      dependsOn: { key: "authMode", equals: "ldap" },
    },

    // --- how it is reached --------------------------------------------------
    {
      key: "publicBaseUrl",
      envVar: "PUBLIC_BASE_URL",
      label: "Public base URL",
      help: "The address your players reach this instance at, e.g. https://tv.example.com/provider-1. Leave blank if it is not published externally.",
      group: "Addressing",
      required: true,
      requiredWhen: { key: "discordEnabled", equals: "true" },
    },
    {
      key: "timezone",
      envVar: "TZ",
      label: "Timezone",
      help: "Must match your players' timezone — catchup depends on it.",
      group: "Addressing",
      default: "Europe/Amsterdam",
    },

    // --- Discord --------------------------------------------------------
    //
    // DISCORD_API_URL is deliberately not a field: it's the same address
    // Discord needs to reach this instance at, which is exactly what
    // publicBaseUrl already says — see reconcile/instance.js, which computes
    // it from that field rather than asking a second time.
    {
      key: "discordEnabled",
      ...PASS_THROUGH_DISABLES,
      envVar: null,
      label: "Enable Discord bot",
      type: "select",
      options: ["false", "true"],
      optionLabels: { true: "On", false: "Off" },
      default: "false",
      group: "Discord",
    },
    {
      key: "discordBotToken",
      ...PASS_THROUGH_DISABLES,
      envVar: "DISCORD_BOT_TOKEN",
      label: "Bot token",
      group: "Discord",
      secret: true,
      required: true,
      dependsOn: { key: "discordEnabled", equals: "true" },
    },
    {
      key: "discordAdminRoleId",
      ...PASS_THROUGH_DISABLES,
      envVar: "DISCORD_ADMIN_ROLE_ID",
      label: "Admin role ID",
      help: "Optional. A Discord role ID granted admin-level bot commands.",
      group: "Discord",
      advanced: true,
      dependsOn: { key: "discordEnabled", equals: "true" },
    },

    // --- caching ------------------------------------------------------------
    {
      key: "vodCacheEnabled",
      ...PASS_THROUGH_DISABLES,
      envVar: "VOD_CACHE_ENABLED",
      label: "Cache VOD locally",
      help: "Stores the VOD streams on the Docker host temporarily for faster and uninterrupted access.",
      type: "select",
      options: ["true", "false"],
      optionLabels: { true: "On", false: "Off" },
      default: "false",
      group: "Caching",
    },
    {
      key: "catchupEnabled",
      ...PASS_THROUGH_DISABLES,
      envVar: "CATCHUP_ENABLED",
      label: "Buffer live channels for catchup",
      help: "Adds catchup (pause and rewind) functionality to any channel if not already offered by the provider. Starts buffering when a channel is first viewed, and keeps the last few hours of it.",
      type: "select",
      options: ["false", "true"],
      optionLabels: { true: "On", false: "Off" },
      default: "false",
      group: "Caching",
    },
    {
      key: "catchupDurationHours",
      ...PASS_THROUGH_DISABLES,
      envVar: "CATCHUP_DURATION_HOURS",
      label: "Hours of catchup to keep",
      group: "Caching",
      default: "4",
      dependsOn: { key: "catchupEnabled", equals: "true" },
    },
    {
      key: "catchupPauseGraceMinutes",
      ...PASS_THROUGH_DISABLES,
      envVar: "CATCHUP_PAUSE_GRACE_MINUTES",
      label: "Minutes a paused channel is kept",
      help: 'How long a paused channel keeps its provider connection and keeps recording. While it is paused, other viewers get a fallback or an "in use" message.',
      group: "Caching",
      default: "5",
      dependsOn: { key: "catchupEnabled", equals: "true" },
    },
    {
      key: "catalogStorage",
      envVar: "CATALOG_STORAGE",
      label: "Keep provider catalogue on",
      help: "Memory is fastest, but RAM grows with the provider's catalogue (over 700 MB for a very large one). Disk uses far less RAM (around 90 MB) and needs about 2-3 times the catalogue size in the cache folder, with slightly slower searches.",
      type: "select",
      options: ["memory", "disk"],
      optionLabels: { memory: "Memory", disk: "Disk" },
      default: "memory",
      group: "Caching",
    },
    {
      key: "cachePath",
      envVar: null,
      label: "Cache location on the host",
      help: "Where this instance's VOD, catchup and disk catalogue cache lives on the Docker host. Leave blank to use a folder inside the Suite's data directory, which the Suite creates for you. A cache can grow to tens of gigabytes, so we recommend your own path on a disk meant for caching, with that much space free. If the folder does not exist yet, the Suite creates it owned by PUID/PGID from the Suite's compose file. An existing folder that has files in it, or is owned by anyone but root, keeps its owner, so it must be writable for that user.",
      group: "Caching",
      dependsOn: {
        any: [
          { key: "vodCacheEnabled", equals: "true" },
          { key: "catchupEnabled", equals: "true" },
          { key: "catalogStorage", equals: "disk" },
        ],
      },
    },

    // --- now playing ----------------------------------------------------------
    //
    // Default on (stream-share defaults off): a field wins over extraEnv, so off
    // would silently undo an operator's extraEnv STREAM_TECH_PROBE_ENABLED=true.
    {
      key: "streamTechProbeEnabled",
      ...PASS_THROUGH_DISABLES,
      envVar: "STREAM_TECH_PROBE_ENABLED",
      label: "Show stream details",
      help: "Shows the video, audio and subtitle tracks of each stream under Now playing on the Overview. Uses no extra provider connection.",
      type: "select",
      options: ["true", "false"],
      optionLabels: { true: "On", false: "Off" },
      default: "true",
      group: "Now playing",
    },
    {
      key: "radioCardEnabled",
      ...PASS_THROUGH_DISABLES,
      envVar: "RADIO_CARD_ENABLED",
      label: "Radio station card",
      help: "Show the station's logo and name as a picture on radio channels, so players without a radio mode don't show a black screen. Looks logos up on radio-browser.info.",
      type: "select",
      options: ["false", "true"],
      optionLabels: { true: "On", false: "Off" },
      default: "false",
      group: "Now playing",
    },

    // --- health check ---------------------------------------------------------
    //
    // Whether the VPN watchdog watches this instance at all. HEALTHCHECK_TIMES
    // and HEALTHCHECK_MIN_INTERVAL_SECONDS are conspicuously absent: with the
    // watchdog enabled, the Suite's own scheduler decides when to probe, so
    // the instance's own probe schedule is fixed to "off" and its throttle to a
    // short, fixed value — see reconcile/instance.js. A second schedule
    // configured here would just hit the provider twice for the same
    // information.
    {
      key: "healthCheckEnabled",
      envVar: "HEALTHCHECK_ENABLED",
      label: "Watch this instance's provider",
      help: "Lets the VPN watchdog (see the VPN page) reconnect the tunnel when this instance's provider blocks the current exit IP.",
      type: "select",
      options: ["false", "true"],
      optionLabels: { true: "On", false: "Off" },
      default: "false",
      group: "Health check",
    },
    // Only for the reader: the id below is what the instance probes, but the
    // name is what a person recognises later.
    {
      key: "healthCheckChannelName",
      envVar: null,
      label: "Probe channel",
      help: "A live channel from your provider that the instance requests periodically to tell whether the provider is blocking this exit IP. Type a channel name to search; picking one fills in its stream ID.",
      type: "channelSearch",
      group: "Health check",
      dependsOn: { key: "healthCheckEnabled", equals: "true" },
    },
    {
      key: "healthCheckStreamId",
      envVar: "HEALTHCHECK_STREAM_ID",
      label: "Probe stream ID",
      help: "The probe channel's ID as it appears in a stream URL. Filled in when you pick a channel above, or enter it directly.",
      group: "Health check",
      required: true,
      dependsOn: { key: "healthCheckEnabled", equals: "true" },
    },
    {
      key: "healthCheckBlockedCodes",
      envVar: "HEALTHCHECK_BLOCKED_CODES",
      label: "Status codes indicating a block",
      type: "list",
      itemType: "number",
      help: "HTTP status codes your provider returns when it's blocking this exit IP. Defaults to 456 (the common Xtream convention) when left blank.",
      group: "Health check",
      dependsOn: { key: "healthCheckEnabled", equals: "true" },
    },

    // --- error slates --------------------------------------------------------
    //
    // ERROR_SLATE_MESSAGES_FILE is deliberately not a field of its own: it
    // wants a path inside the container, not something an operator should
    // type. errorSlateMessages holds the JSON itself (edited through a
    // structured row editor on the frontend, see ErrorSlateEditor.jsx) and
    // reconcile/instance.js writes it into the instance's own config mount,
    // computing the path from there.
    {
      key: "errorSlateEnabled",
      ...PASS_THROUGH_DISABLES,
      envVar: "ERROR_SLATE_ENABLED",
      label: "Show error slates",
      help: "Streams a synthetic error slate to viewers instead of failing outright when the upstream provider errors.",
      type: "select",
      options: ["false", "true"],
      optionLabels: { true: "On", false: "Off" },
      default: "false",
      group: "Error slates",
    },
    {
      key: "errorSlateMessages",
      ...PASS_THROUGH_DISABLES,
      envVar: null,
      label: "Custom messages",
      help: "Override the default message shown for a numeric HTTP status code, or for a connection-level failure with no status code of its own: UNREACHABLE, TIMEOUT, DNS, or TLS; or NO_RECORDING for catchup with no recording at the requested time, or IN_USE when every connection is taken by other viewers. Leave a code out to keep its default.",
      type: "errorSlates",
      json: true,
      group: "Error slates",
      dependsOn: { key: "errorSlateEnabled", equals: "true" },
    },
    {
      key: "errorSlateRetryMaxMinutes",
      ...PASS_THROUGH_DISABLES,
      envVar: "ERROR_SLATE_RETRY_MAX_MINUTES",
      label: "Retry for (minutes)",
      help: "How long to keep retrying the upstream provider behind the slate before giving up on that request.",
      default: "10",
      group: "Error slates",
      dependsOn: { key: "errorSlateEnabled", equals: "true" },
    },
    {
      key: "fallbacks",
      ...PASS_THROUGH_DISABLES,
      envVar: null,
      label: "Fallback instances",
      help: "When a live channel cannot start on this instance (its provider fails, or all its connections are in use by other viewers), try these instances in order. Each one serves the channel only while it has a free provider connection of its own.",
      type: "fallbacks",
      default: "",
      group: "Failover",
    },
    {
      key: "passThrough",
      envVar: "PASS_THROUGH",
      label: "Pass-through (plain proxy)",
      help: "Every viewer connection gets its own provider connection, and players see the provider's real connection limit. Turns off catchup, error slates, VOD cache, fallbacks (both ways), tech probe, Discord and connection limits on this instance.",
      type: "select",
      options: ["false", "true"],
      optionLabels: { true: "On", false: "Off" },
      default: "false",
      group: "Pass-through",
    },
    // --- the container itself -----------------------------------------------
    {
      key: "image",
      envVar: null,
      label: "Image",
      help: "Use \"Check for updates\" on this instance to pull this tag and recreate only if it actually changed.",
      group: "Container",
      default: "ghcr.io/x3n0n10/stream-share:latest",
      advanced: true,
    },
    {
      key: "containerName",
      envVar: null,
      ...CONTAINER_NAME_RULE,
      label: "Container name",
      help: "Defaults to the Suite's container prefix followed by this instance's slug — see the preview above the Create button. Point it at a container you already run and the Suite will adopt that one instead of creating a second.",
      group: "Container",
      advanced: true,
    },
    {
      key: "port",
      envVar: null,
      label: "Port",
      help: "Allocated automatically from the instance port range set under Stack. Change it only if something else on this host already uses the allocated one.",
      group: "Container",
      advanced: true,
    },
    {
      key: "extraEnv",
      envVar: null,
      label: "Extra environment variables",
      help: "One KEY=VALUE per line, passed straight to the container — for any stream-share setting not modelled above. Not validated, and a field above always wins if it sets the same key.",
      type: "textarea",
      group: "Container",
      advanced: true,
    },
  ],
};
