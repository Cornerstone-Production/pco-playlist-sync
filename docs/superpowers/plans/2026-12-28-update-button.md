# Update Button Implementation Plan

**Goal:** Update the app from its own Settings page, through a small helper on the Mac.

**Spec:** docs/superpowers/specs/2026-12-28-update-button-design.md

**How it is run:** in one session, task by task with tests first, then one independent review of the whole branch.

## File contract (between app and helper)

| Path in the container | Written by | Content |
|---|---|---|
| `/data/update/request` | app | `1`. Only its existence matters. launchd watches this folder, so nothing else goes in it. |
| `/data/update-status/requested.json` | app | `{at, from, target, auto, withdrawn?}` (ms) |
| `/data/update-status/status.json` | helper | `{step}`: `downloading`, `restarting`, `done`, `download_failed`, `rolled_back` |
| `/data/update-status/helper.json` | helper | `{helper: 1, at, tag}` (seconds) |

The app deletes `status.json` before each request, so any status belongs to the current one. No clocks are compared between the Mac and the container.

## Tasks

- [x] **1. Server** `src/server/updates/install.ts`: `createUpdateInstaller({dataDir, version, now})` with `helper()`, `job()`, `request({target, auto})`; `shouldAutoInstall()`, `startAutoUpdater()`. Setting `autoUpdate` (default false). `POST /api/updates/install`; `GET /api/updates` adds `helper`, `job`. Audit action `update.requested`.
- [x] **2. Beta channel:** an install running a beta that never chose a channel follows betas. Without this it is never told about new ones.
- [x] **3. Helper** in `scripts/install-mac.sh` (`UPDATER` heredoc), launchd agent, `--no-updater`. Tests run the script taken from the installer against a fake `docker`. CI lints it.
- [x] **4. Page:** Version and updates card states, polling, reload on the new version.
- [x] **5. Guides.**
- [x] **6. By hand:** a real update and a broken one, on a separate install and port.

## Review focus

- A request file that is a link or a folder.
- The page polling while the app is down.
- Status files that are missing, huge, or not JSON.
- An overnight update that fails must not repeat every night.
- The clock change nights, and churches in time zones ahead of UTC.
