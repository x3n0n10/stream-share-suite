# Share links

A share link lets a guest watch one live channel, movie or episode for a limited
time, without an account. You pick what to share and a window, for example
Saturday 20:00 to 23:00 for a match. Outside the window the link does not play.

## Creating a link

<img align="right" width="380" src="images/share-dialog.png" alt="The new share link dialog with a channel, a guest label, quick durations and the From and Until fields">

1. Open **Content** and search for a channel, movie or series. For a series,
   open it and pick the episode.
2. Click **Share** on the result.
3. Optionally enter a **guest** label. It only helps you tell links apart.
4. Pick how long it **lasts** (1 hour, 1 day or 1 week), or set **From** and
   **Until** yourself. A link may last 30 days at most.
5. Click **Create link**.

You can also start from the **Share links** tab with **+ New link**, which
searches live channels.

The Suite then shows the addresses to send to your guest. For a live channel:

- **Playlist link:** for VLC and IPTV apps.
- **Stream link:** the channel itself, for players that take a direct address.

For a movie or an episode there is one **Direct link**, which plays in a browser
or a player.

Up to three devices can use one link at once. Channels hidden by the instance's
catalogue filter do not appear in the search.

Links you create here are filed under the Suite's *VOD actor username*
(`suite` unless you changed it). Links people made with `/share` in Discord are
listed too.

<br clear="right">

## The list

<img align="right" width="380" src="images/share-links.png" alt="The Share links tab listing live, movie and episode links with their state">

Open **Content → Share links**. It lists the links of one instance at a time.
With several instances, pick one at the top. Each row shows whether it is a
live channel, a movie or an episode. Home also shows how many links are active.

| State | Meaning |
| --- | --- |
| **scheduled** | The window has not started yet. The guest can set the link up in advance. |
| **active** | Inside the window. It plays. |
| **ended** | The window is over. |
| **revoked** | You ended the link early. |

Active and scheduled links have buttons that copy the addresses, and **Revoke**.
A revoked link stops working at once. A link cannot be edited. Revoke it and
create a new one.

<br clear="right">

## When Copy is disabled

The Suite builds the addresses from the instance's **Public base URL**, because
the address the Suite itself uses to reach an instance means nothing to a guest.
Set it on the instance under **Settings → Stack**. An instance you added by hand
has no such setting, so the Suite shows the paths only and leaves Copy disabled.
Add your public address in front of them yourself.

An instance running an image from before share links shows **This instance does
not support share links**. Update it and reload. Sharing movies and episodes
needs a StreamShare version that supports it too. See
[backups and updates](backups-and-updates.md#checking-for-updates).
