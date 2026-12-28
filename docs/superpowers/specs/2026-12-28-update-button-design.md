# Update button

Status: approved by Jacob on 2026-12-28.

## Why

Updating means opening Terminal on the Mac that runs the app and pasting a line. That is hard for a church volunteer, so installs will fall behind. An admin should be able to update from the app's own web page, from any computer that can open it.

It should ship before 0.1.0, so the first churches get it when they install.

## Goals

- One click, one confirmation, then the page comes back on the new version.
- If the new version does not start, the old one comes back by itself.
- Optional automatic updates overnight. Off unless someone turns them on.
- An install without the helper still works and shows the Terminal line.

## Not included

- Proxmox and other Linux servers. They keep the command line for now. The app side does not depend on the Mac, so a Linux helper can be added later.
- Choosing a version, going back a version, or switching between stable and beta from the page.
- Updating Docker Desktop.

**This would make it a failure:** a church's app stays down after an update nobody was watching, or the web app gains a way to run commands on the Mac.

## Approaches

| Approach | Trade-off |
|---|---|
| **A helper on the Mac (chosen by Jacob, 2026-12-28)** | The app leaves a request; a small script on the Mac runs one fixed update. One more piece to install. |
| Give the app control of Docker | Fewer parts, but anyone who breaks into the app controls everything Docker runs on that Mac. |
| A ready-made auto-updater container | Also needs control of Docker, and is another project to depend on. |

## What people see

**Settings → Backups and version → Version and updates**, for the owner and admins:

```
Version 0.1.0        Channel Stable

Version 0.2.0 is available.  Release notes

[ Update now ]

[ ] Update automatically overnight
    Between 2 and 4 AM, except the night before a Sunday.
```

1. **Update now** asks: "Update to 0.2.0? The app will be unavailable for a few minutes. Your playlists and settings are kept."
2. The page shows "Downloading…", then "Restarting…". It keeps checking the app and reloads itself when the new version answers.
3. Then one of these:
   - "Updated to 0.2.0."
   - "The update didn't start, so the app went back to 0.1.0. Nothing was lost." With **Copy diagnostics**.
   - "Couldn't download the update. Check that the Mac is online, then try again."
4. If nothing picks up the request within 60 seconds, the request is withdrawn and the page shows the Terminal line with a copy button.

Other cases:

- **No helper** (older installs, Linux): no button. The page shows the Terminal line, and on a Mac how to add the helper.
- **Pinned to an exact version** in `.env`: no button. "This install is set to stay on 0.1.0."
- **People who aren't admins** see the version only, as now.

## How it works

**Request.** `POST /api/updates/install` (admin) writes `/data/update/request`. Only one update can be in progress.

**Helper.** `updater.sh` lives in the install folder, outside `data`, so the app cannot change it. A launchd agent in `~/Library/LaunchAgents` starts it when `data/update` changes, at login, and every hour. Each run ends in seconds unless there is a request.

When there is a request, the helper:

1. Removes the request first, so a failure can never loop.
2. Notes the image in use now.
3. Runs `docker compose pull`. If that fails, it reports it and stops; the app never went down.
4. Runs `docker compose up -d` and waits up to 5 minutes for the app to answer.
5. If it does not answer, puts the previous image back and starts that.
6. Reports the result.

**Safety rules**

- The helper never reads what is in the request. It only checks that one exists, so the app cannot pass it a command, a version or a path.
- The helper never opens or writes files in `data` from the Mac side. It removes the request and writes its status through `docker compose exec`, inside the container. Otherwise a compromised app could swap in a link and trick the helper into overwriting a file elsewhere on the Mac.
- It runs as the person who installed the app. No administrator password, no network port.

**Status.** The helper writes `status.json` (step, time, versions, result) and, on every run, `helper.json` (helper version, time, version tag from `.env`). The app treats both as untrusted input and checks them. It shows the button when the helper has checked in during the last 7 days.

**Automatic updates.** The app decides, not the helper: when the setting is on, a newer version exists and no sync is running, it writes the same request between 2 and 4 AM in the church's time zone. It skips the night from Saturday to Sunday. It tries a given version once, so a bad release is not retried every night.

**Going back.** Every release's database works with the release before it, so putting the previous version back is safe for a one-step update. After a bigger jump the older version may open in recovery mode instead; the data and the backup made before the update are kept.

## Installing it

- `install-mac.sh` installs the helper on new installs, and adds or refreshes it when run again on an existing one. `--no-updater` leaves it out.
- macOS shows a "background items added" notice. The Mac guide says to expect it and what it is for.
- The guide's update section leads with the button. The Terminal line stays as the fallback.
- The guide's removal steps remove the helper too.

## Checked already

A throwaway launchd agent and container on macOS with Docker Desktop (2026-12-28): the helper started within a second of the container writing the request, removed it from inside the container, contacted the image registry with Docker's saved sign-in, and wrote its status back.

## Tests

- Server: who may request an update, one at a time, the 60-second withdrawal, bad or stale status files, the overnight window, Saturday night, time zones, and trying a version once.
- Page: each state above, including the reload.
- Helper: run against a fake `docker` for success, failed download, failed start with the old image restored, and a request that is a link. Linted with the other scripts.
- By hand before release: a real update on a Mac, and a deliberately broken one that goes back by itself.

## Calls I made

- Automatic updates are off by default.
- The previous version comes back after 5 minutes without an answer.
- The button is for the owner and admins only.
- Mac first; Linux later.
