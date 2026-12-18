# Dashboard

The Suite has four pages: **Home**, **Activity**, **Content** and **Settings**.
On wide screens they sit in a sidebar, which you can collapse to icons. On phones
they sit in a bottom bar.

<img align="right" width="170" src="images/sidebar.png" alt="The Suite sidebar with Home, Activity, Content and Settings">

*The sidebar. Pages with nothing to show yet stay hidden.*

The sidebar's version block shows what is running and marks a newer version
as `current → latest`. See
[checking for updates](backups-and-updates.md#checking-for-updates).

| Page | What it does |
| --- | --- |
| **Home** | What is playing right now across every instance, then each instance's status, streams, viewers and subscription, and the active share links. A badge on Home counts the active streams, on every page |
| **Activity** | Three tabs: **History** (searchable watch history across instances), **Users** (who is connected, and what they are playing) and **Leaderboard** (top users and titles by watch time) |
| **Content** | Two tabs: **Search** finds live channels, movies and series across every instance, with **Share** on each result, and **Share links** lists the links you made. See [share links](share-links.md) |
| **Settings** | Everything else, in two groups. See below |

Settings is split into sections:

| Group | Section | What it does |
| --- | --- | --- |
| System | **Stack** | Configure components and instances, review the plan, apply it. See [stack management](stack-management.md) |
| System | **Wizard** | Opens the [setup wizard](setup-wizard.md) |
| System | **VPN** | gluetun status, reconnect, and the [VPN watchdog](vpn-watchdog.md) |
| Suite | **Appearance** | Light or dark theme, and the language |
| Suite | **Aliases** | Give a viewer that shows up as a bare IP address a friendly name |
| Suite | **General** | Title, poll interval and [update checks](backups-and-updates.md#checking-for-updates) |
| Suite | **Backup** | [Backup and restore](backups-and-updates.md) |
| Suite | **Password** | Change the admin password |
| Suite | **API access** | [API token](api.md) |

Pages with nothing to show stay hidden until they are useful. Activity, Content
and Aliases appear once an instance exists. VPN appears once the VPN is switched
on. Old addresses such as `/stack`, `/vod` or `/leaderboard` still work and lead
to their new place.
