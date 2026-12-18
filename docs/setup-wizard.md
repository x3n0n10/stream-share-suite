# Setup wizard

The wizard walks you through a fresh install. A signed-in user with no instances
lands here automatically. You can open it any time from **Settings → Wizard**.

<img align="right" width="380" src="images/wizard-steps.png" alt="The wizard's welcome screen, asking what you need">
<img align="right" width="340" src="images/wizard-instance.png" alt="The instance step asking for your provider: Xtream API or M3U playlist, base URL, username, password and timezone">

It opens with a welcome screen that asks **what do you need?** Most setups need
neither option:

- **A custom port range.** Instances use ports `8080`–`8099` by default. If some
  of those are already taken on your host, this is ticked for you.
- **My own PostgreSQL database.** Otherwise the Suite runs one for you. See
  [using an external PostgreSQL server](configuration.md#using-an-external-postgresql-server).

Ticking one adds its step. Then the steps are:

1. **Port range** (only if ticked): the band instance ports are allocated from.
2. **Database** (only if ticked): your own PostgreSQL server.
3. **Instances:** one per provider, in three short screens: its name, your
   provider (Xtream API or an M3U playlist), and how users sign in (your
   provider credentials, custom credentials, or LDAP).
4. **Features,** three optional screens:
   - **Caching:** cache movies and TV series, and buffer live channels for
     catchup. Caching is off unless you switch it on. You pick one cache folder
     on the host, and each instance gets a subfolder in it named after the
     instance. You also choose whether each instance keeps its provider
     catalogue in memory or on disk. See [cache paths](configuration.md#cache-paths).
   - **Reach it from outside:** a public address per instance, and whether
     [Caddy](caddy.md) publishes it.
   - **VPN:** gluetun on or off, with a searchable provider picker.
5. **Done:** hands off to the [Stack](stack-management.md) plan.

The wizard only saves settings. Nothing is created in Docker until you apply the
plan under **Settings → Stack**. Every step starts from what the server already
has, so re-running the wizard edits existing settings rather than creating new
ones. Leaving partway through is fine: finish under Settings instead.

The VPN health check is not in the wizard, because it needs a running instance
to pick a channel from. Once the stack is applied, Home shows a **Set up the
health check** card, and Home gets a `!` badge until you set it up or dismiss
it. See [VPN watchdog](vpn-watchdog.md). The Discord bot and per-instance cache
locations are under Settings too, on the instance's form.
