# Setup wizard restructure — design

Date: 2026-12-17 · Status: agreed with Joris, not built yet

## Goal
Make the first-run wizard short and calm for new users. Ask only what someone can answer on day one; everything else keeps a default and lives in Settings. The wizard **never applies** anything: it ends on the Stack page, where the user reviews and applies the plan.

## Flow

| # | Screen | Shown when |
|---|--------|-----------|
| 1 | Welcome + "What do you need?" | always |
| 2 | Port range | ticked on screen 1, or default range is taken |
| 3 | Database | ticked on screen 1 |
| 4 | Instances (overview + sub-steps) | always |
| 5 | Features: Caching → Reach from outside → VPN | always (each a yes/no first) |
| 6 | Done → Stack page | always |

Removed from the wizard: the default Port range and Database screens (now opt-in), the Discord bot (moves to Settings), and the Health check (moves to a post-apply nudge, see below).

### 1. Welcome + "What do you need?"
The current welcome text and highlights, plus two optional ticks:
- **Use a custom port range.** If the default band (8080–8099) is already taken on the host, this tick is pre-checked and a warning explains why.
- **Use my own database.** Shows the existing Postgres form. Without it, Postgres is created automatically as it is now.

### 4. Instances
- **Overview** (home base): one card per instance (name, provider host, sign-in mode, Edit). Actions: "+ Add another instance" and "Continue with N instances". Skipped on first run while there are no instances: the wizard goes straight into the sub-steps.
- **Add/Edit sub-steps**, then back to the overview:
  1. **Name**
  2. **Provider**: type (Xtream/M3U), URL, credentials. Timezone is prefilled from the browser and shown for confirmation.
  3. **Sign-in**: "Use my provider credentials" is the default. Custom credentials and LDAP go under "More options".
- The progress bar shows the sub-steps as small dots under "Instances".
- **Failover** (optional): with 2 or more instances, one question on the overview: "Use one as backup for another?"
- Removing instances stays on the Stack page, as it is now.

### 5. Features
Asked once, with a row per instance where the setting is per instance. 1 instance or 5 means the same number of screens.
- **Caching** (off by default):
  - **Cache root on the host**: one Suite-wide setting (see "Cache root").
  - One row per instance with "VOD cache" and "Catchup" toggles. The catchup hours only appear when catchup is on.
  - Warn that the folder must exist on the Docker host and that caches can grow to tens of GB.
- **Reach it from outside** (optional): one row per instance with its public base URL, and the "Publish through Caddy" toggle at the bottom.
- **VPN** (optional): one question, because the tunnel is shared. The Gluetun provider details only show after a yes.

Kept out of the wizard (Settings only): error slates, the now-playing stream probe, pass-through, catalog storage, the catchup pause grace, container/image/extra env, the Discord bot, and per-instance cache path overrides.

## Cache root
- New Suite setting `cacheRoot` (host path), stored with the other Suite settings.
- Each instance stores a fixed `cacheFolder` name, set from its name when it's created. It **doesn't follow renames**.
- Effective path = the instance's `cachePath` override if set, otherwise `<cacheRoot>/<cacheFolder>`, otherwise the Suite's data folder (as now).
- The per-instance override is edited in Settings only. The existing wizard "helper" field is removed.
- **Changing the root** (in Settings):
  - The Suite never moves or deletes files on the host.
  - On save, list the instances that use the root and offer two options:
    - **Switch to the new root**: their caches start empty under the new root, with a note to move the old folders manually to keep them.
    - **Keep the old location**: pin each one to its current full path as an override.
  - Either way, the change only reaches the stack plan and shows up as a container recreate on the Stack page.
  - Instances with their own override aren't affected.

## Health check: post-apply nudge
The health check needs a running instance to pick a stream ID, so it can't go in the wizard.
- After a **successful apply** on the Stack page, if the VPN is on and an instance has no probe channel, show a card: "Your VPN can't heal itself yet. Pick a channel to watch per instance."
- The card opens a small focused flow with one row per instance. It uses the existing channel search to pick a channel, so nobody types a stream ID, and it also sets the check times.
- The card stays on Home/Stack until it's done or dismissed. A badge on the health settings backs it up.

## Unchanged
- The animations from PR #88 carry over: direction-aware step transitions, sub-steps slide the same way, and the background drift stays wizard-only.
- All new text needs EN, NL, DE, FR and ES keys.
- Back keeps retracing the steps that were actually visited, including the sub-steps.

## Suggested delivery
1. PR A: restructure the wizard (screens 1–6, sub-steps, instance overview, Discord moved to Settings).
2. PR B: the cache root setting and its migration, plus the root-change dialog in Settings.
3. PR C: the post-apply health check nudge and its focused flow.
