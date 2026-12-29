# How it works

The details behind the short description in the [README](../README.md).

## Kinds of playlist

There are three kinds of playlist:

| Kind | What it holds |
|---|---|
| **Setlist** | The songs of the current plan of a service type, in plan order. It switches to next week's plan after the last service time of the current plan ends. If that plan has no songs yet, the playlist plays the songs of the most recent past plan (from the last 90 days, skipped plans left out) and its card shows **Waiting for songs** until they're added in Planning Center. You can pin it to one future plan. |
| **Songbook** | Every song used in the plans from the last 8 weeks through the next 4 weeks (you can change both). Each song appears once. A song drops off when no plan in that window uses it. |
| **Plans** | One or more specific plans (up to 20) of a service type, for example Easter or a series of Nights of Worship. The songs are in date order. It stops syncing after the last plan's last service time and stays on Spotify as a keepsake. |

An empty plan never empties a playlist. If next week's plan has no songs yet, the playlist keeps this week's songs until songs are added.

## Names and descriptions

A setlist or Plans playlist's name can include `{plan-title}` and `{plan-date}` (for a Plans playlist they come from its first plan). For example, `{plan-title} – Event Setlist` becomes "Night of Prayer – Event Setlist", and a setlist is renamed on Spotify each time it moves to a new plan. A plan with no title uses its date, for example "Dec 20". Songbooks cover many plans, so they can't use these.

Each playlist can also have its own Spotify **Description** (up to 300 characters, optional) on the Add and Edit forms. It accepts the same `{plan-title}` and `{plan-date}` placeholders (not for songbooks). Left empty, the playlist gets the default line "Updated automatically from Planning Center by Worship Playlist Sync.". The app writes your description when it creates the playlist and again whenever the filled-in text changes; it doesn't overwrite an edit you make on Spotify until then. Clearing the box only affects new playlists; the text already on Spotify stays.

## Sharing a playlist

**Share** on a playlist's card shows its Spotify link and a QR code you can save and print. Both stay the same when the songs change. New playlists are private unless you choose otherwise, and Spotify may not let other people open a private playlist from its link. **Make it public** in the Share panel fixes that.

## Skipping plans

Setlists and songbooks can skip plans. To skip one plan, open the playlist's **Edit** form and choose **Skip** next to the plan (**Un-skip** brings it back). To skip every plan whose title contains certain words, use the same **Edit** form ("Skip plans whose title contains") or in **Settings** (the **Sync** tab) for every playlist ("Skip plans in every playlist whose title contains"). A pinned plan always plays. A skipped plan is treated as if it weren't in Planning Center.

## Checking songs

The matcher uses the song's title, author and arrangement name (and the artist of an attached video) to find the right Spotify track. **Needs review** lists the songs it is unsure about, with the best candidates. Once you choose one, the song folds down to one line ("Matched to ..."), with **Change** to pick again and **Cancel** to fold it back. If you already chose a version for another arrangement of the same song, it is suggested as a candidate.

## How often Spotify is asked

To keep Spotify's request limits calm, a sync reuses the tracks it already knows and only asks Spotify about songs that are new or changed in Planning Center, so a new song is matched straight away. Known tracks are re-checked with Spotify overnight instead, a little at a time (the oldest first, up to 150 a night, once the time in your organization's time zone is past 03:00). If Spotify later marks a track explicit, it can take a few nights before the app notices and drops it. A track you choose by hand is always checked with Spotify at that moment. Explicit tracks are never added.

## Settings and logs

**Settings** has six tabs: **Sync**, **Connections** (Planning Center, Spotify and API keys), **People** (the user list, invites and changing your own password; the owner can also remove people, reset passwords and hand over ownership), **Appearance**, **Backups and version**, and **Logs**. Logs has two tabs of its own: **Sync runs**, what each sync did, and **Audit log**, who changed what in the app (playlists, users, settings, themes). The address `/settings?tab=logs&log=audit` opens the audit log directly; the old `/logs` and `/users` addresses still work.

## What the app connects to

| Service | Why | What is sent |
|---|---|---|
| Planning Center | To read your plans and songs | Read requests only |
| Spotify | To find songs and update your playlists | Song searches and playlist changes |
| The sign-in return page, on GitHub Pages | Only while you sign in to Spotify: it sends your browser back to your app | Your browser hands it a one-time sign-in code and your app's address on your network. GitHub hosts the page, so GitHub can see both. The developer can't |
| YouTube | To read the title of a video linked to a song in Planning Center, which helps find the right version | Only the video's link |
| GitHub | To check once a day for a newer version. The app tells you about it, and downloads it only if you ask it to update | Nothing about you or your church |
| The developer's reporting service | To see how much the app is used and what goes wrong | A small daily set of anonymous counts: no names, songs or plans. You can [see it and turn it off](usage-reporting.md) |

It connects to nothing else.
