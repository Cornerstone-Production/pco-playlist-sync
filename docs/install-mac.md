# Install on a Mac

Not using a Mac? See [the other ways to install](../README.md#install-it).

This guide takes you from nothing to a working playlist. Do the steps in order. Set aside about 45 minutes. You only do this once.

You don't need any technical experience. If a step doesn't look the way it's described, check [If something goes wrong](#if-something-goes-wrong).

## Before you start

Make sure you have:

- [ ] **The right Mac.** Use one that stays on and connected to the internet, such as an office Mac or a Mac mini. Do all of these steps **on that Mac**. Playlists stop updating while it's off or asleep.
- [ ] **The password for that Mac**, in case it asks before installing an app.
- [ ] **A Planning Center login** that can see your service plans.
- [ ] **A Spotify Premium login** for the account that will own the playlists. A shared church account works better than someone's personal one.

## Step 1: Install Docker Desktop

Docker Desktop is an app that runs Worship Playlist Sync in the background. You'll install it once and rarely open it again.

1. Find out which kind of Mac you have. Click the **Apple menu** (top left of the screen), then **About This Mac**.
   - If it says **Chip** and **Apple** (such as Apple M2), you have **Apple silicon**.
   - If it says **Processor** and **Intel**, you have an **Intel chip**.
2. Go to [Docker's download page for Mac](https://docs.docker.com/desktop/setup/install/mac-install/) and click the download button that matches your Mac.
3. Open the file you downloaded, **Docker.dmg**. In the window that appears, drag the **Docker** icon onto the **Applications** folder.
4. Open your **Applications** folder and double-click **Docker**. If your Mac asks whether you're sure you want to open it, click **Open**.
5. Click **Accept** to agree to Docker's terms. If it offers **Use recommended settings**, choose that and click **Finish**. If it asks you to sign in or answer questions, look for **Skip**. You don't need an account.

**You're ready for the next step when** the Docker window is open and a small whale icon is at the top of your screen.

> **Is Docker free for churches?** Docker says it's free for organizations with fewer than 250 employees and less than $10 million a year in revenue. Larger organizations need a paid plan. See [Docker's terms](https://docs.docker.com/subscription/desktop-license/).

## Step 2: Install the app

You'll paste one line into **Terminal**, an app that's already on your Mac.

1. Press **Command** and the **space bar** together, type **Terminal**, and press **Return**. A plain window with some text opens.
2. Copy this whole line. On GitHub, click the copy button at the right end of the box.

   ```sh
   curl -fsSL https://raw.githubusercontent.com/Cornerstone-Production/pco-playlist-sync/dev/scripts/install-mac.sh | bash -s -- --version beta
   ```

3. Click in the Terminal window, press **Command-V** to paste, then press **Return**.
4. Wait a few minutes. Lots of text will scroll by, which is normal.

**It worked when** you see **Ready.** and your web browser opens a page called **Set up**. You can close Terminal now.

Your Mac may show a message that a **background item was added**. That's the small helper that lets the app update itself. Leave it on.

If the browser doesn't open by itself, go to <http://127.0.0.1:8888>. **Bookmark that address.** It's how you open the app from now on, and it works only on this Mac.

*What did that line do? It downloaded the app and put its files in a folder named `pco-playlist-sync` in your home folder. This is a beta, an early version, because the first finished release isn't out yet.*

## Step 3: Follow the setup page

The page in your browser takes you through the rest. Keep it open, and use these guides when you reach each part:

1. **Owner account.** Make up a login for this app: an email address and a new password. Save the password somewhere safe.
2. **Planning Center.** Follow [Set up Planning Center](setup-pco.md).
3. **Spotify app** and **Spotify sign-in.** Follow [Set up Spotify](setup-spotify.md). One page near the end will look broken. That's expected, and the guide tells you what to do.
4. **Playlists.** Choose your service type, choose **Create a new playlist**, then **Save playlist**. Then click **Finish setup**.

**It worked when** you see **Setup is complete**. Click **Go to your playlists**, then open Spotify and look for your new playlist.

If the app says some songs need review, click **Needs review** and pick the right version of each one.

## Step 4: Keep it running

Don't skip this step. Without it, your playlists stop updating when the Mac goes to sleep or restarts.

**Stop the Mac from going to sleep**

1. Click the **Apple menu**, then **System Settings**.
2. Turn on the setting for your kind of Mac:
   - **Desktop Mac:** click **Energy**, then turn on **Prevent automatic sleeping when the display is off**.
   - **Laptop:** click **Battery**, then **Options**, then turn on **Prevent automatic sleeping on power adapter when the display is off**. Keep it plugged in with the lid open.

The screen can still turn off.

**Start Docker when the Mac starts**

1. Click the **whale icon** at the top of the screen, then **Settings**.
2. Under **General**, turn on **Start Docker Desktop when you sign in to your computer**. If there's an **Apply** button, click it.

After a restart or a power cut, **someone needs to log in to the Mac**. Docker and the app then start by themselves.

**You're done.** Your playlists will now follow your plans.

## Update the app

The app looks for a new version once a day and shows it under **Settings → Backups and version**. To look right away, click **Check for updates** there. Click **Update now**, then **Yes, update**. The app is unavailable for a few minutes, then the page comes back on the new version. You can do this from any computer that can open the app.

If the new version doesn't start, the app goes back to the one you had.

To have it done for you, turn on **Update automatically overnight** in the same place. It runs between 2 and 4 AM, never the night before a Sunday, and only if the Mac is awake.

**No Update button?** You installed the app before it had one. Do [Step 2](#step-2-install-the-app) again to add it. Nothing is erased.

**If the button doesn't work,** open Terminal as you did in Step 2, paste this line, and press **Return**:

```sh
cd ~/pco-playlist-sync && docker compose pull && docker compose up -d
```

Your playlists, songs and settings are kept.

## If something goes wrong

| What you see | What to do |
|---|---|
| **Docker was not found**, or **Docker is installed but not running** | Open **Docker** from your Applications folder and wait for the whale icon. Then do Step 2 again. |
| **Port 8888 is already in use** | The app may already be installed. Go to <http://127.0.0.1:8888>. If nothing opens, restart the Mac, open Docker, and do Step 2 again. |
| **The app did not answer yet** | Wait two minutes, then go to <http://127.0.0.1:8888>. |
| **Could not download**, or an error that starts with **curl** | Check that the Mac is online, then do Step 2 again. |
| The page worked before but won't open now | Open **Docker** from Applications, wait two minutes, and reload the page. Make sure you're on the Mac the app is installed on. |
| Playlists have stopped updating | The Mac was probably asleep or off. Go through Step 4 again. |
| A Planning Center or Spotify warning in the app | Click the **Reconnect** button in the warning and follow the steps. |

It's always safe to do Step 2 again. It won't erase anything.

Still stuck? [Tell us on GitHub](https://github.com/Cornerstone-Production/pco-playlist-sync/issues). Say which step you're on and what you see. A screenshot helps, but cover up any passwords, secrets or keys first.

---

## For technical users

You can stop reading here unless you look after computers or servers.

The installer never uses `sudo`. It checks that Docker is installed and running, writes `compose.yaml` and `.env` into `~/pco-playlist-sync`, starts the app, waits until it answers and opens it in your browser.

Options (add them after `bash -s --` when you pipe from curl, or run the downloaded script directly):

| Option | Meaning |
|---|---|
| `--dir <folder>` | Install into this folder instead of `~/pco-playlist-sync`. |
| `--port <number>` | Publish the app on this port instead of 8888. The installer writes `PPS_PORT=<number>` into `.env` (you can edit that line later) and sets `PUBLIC_URL` to `http://127.0.0.1:<number>`. That only affects invite links. It does not change the Spotify redirect (see below). |
| `--version <tag>` | Run this image tag instead of `latest`: `beta`, or a version such as `0.1.0`. The installer writes it into `.env` as `PPS_VERSION` (see [Upgrade, roll back and recover](upgrade-rollback.md)). Setting `PPS_VERSION` in the environment does the same. |
| `--no-updater` | Leave out the update helper, or remove it from an existing install. The app then has no **Update now** button. |
| `--help` | Show the usage line. |

For example, to install on port 9000:

```sh
curl -fsSL https://raw.githubusercontent.com/Cornerstone-Production/pco-playlist-sync/dev/scripts/install-mac.sh | bash -s -- --version beta --port 9000
```

If the port is already in use, the installer stops with a message before changing anything. If the image can't be downloaded (for example `latest` before the first stable release), it stops with a message saying what to change. Running the installer again on an existing install keeps your existing `compose.yaml` and `.env`, including the version and port, and just makes sure the app is running.

#### Doing it by hand

1. Make a folder and go into it:

   ```sh
   mkdir -p ~/pco-playlist-sync/data && cd ~/pco-playlist-sync
   ```

2. Save [`compose.yaml`](../compose.yaml) from this repository (or from the latest release) into that folder.
3. Create a file named `.env` next to it with (`PPS_PORT=<number>` can also go here to use a port other than 8888):

   ```
   PPS_OWNER=cornerstone-production
   PPS_VERSION=beta
   ```

   After the first stable release (0.1.0), use `PPS_VERSION=latest`.

   To turn off the anonymous daily usage counts for good, add `REPORTING=off` on a line of its own. See [Usage reporting](usage-reporting.md).

4. Start the app:

   ```sh
   docker compose up -d
   ```

5. Open <http://127.0.0.1:8888>.

### Where things are

| What | Where |
|---|---|
| Settings for Docker | `~/pco-playlist-sync/compose.yaml` and `.env` |
| All app data | `~/pco-playlist-sync/data` (database, `secret.key`, `backups`) |

### The update helper

`updater.sh` in the install folder does the updating. macOS starts it (a launchd agent in `~/Library/LaunchAgents`) when the app asks, when you log in, and every hour. It can only update this install: it doesn't read anything the app sends, only that an update was asked for. If it's interrupted, for example by a restart, it finishes the next time it runs. Its log is `updater.log` in the same folder.

### Stop, start and watch the log

```sh
cd ~/pco-playlist-sync
docker compose logs -f        # watch the log (Ctrl-C to stop watching)
docker compose stop           # stop the app
docker compose up -d          # start it again
```

### Use it from other devices

Other devices on your network can open `http://<the Mac's address>:8888`. Two things to know:

- Set `PUBLIC_URL` in `.env` to the address people use, then run `docker compose up -d`. Invite links use it.
- The Spotify redirect is separate. On plain HTTP it is always `http://127.0.0.1:8888/callback`, even if you changed the port or set `PUBLIC_URL`, and you finish sign-in by copy and paste. Only an `https://` `PUBLIC_URL` (or opening the app over HTTPS) changes it, to `https://<host>/callback`. See [Set up Spotify](setup-spotify.md).

For HTTPS, see [Advanced settings](advanced-settings.md#https).

### Roll back

Set `PPS_VERSION` in `.env` to the earlier version and run `docker compose pull && docker compose up -d`. Details: [Upgrade, roll back and recover](upgrade-rollback.md).

### Back up

The app makes a database backup before every upgrade (in `data/backups`). To keep a copy of everything, stop the app and copy the whole `data` folder, including `secret.key`. The Planning Center and Spotify credentials stored in a backup cannot be decrypted without the `secret.key` that goes with it.

### Remove

```sh
cd ~/pco-playlist-sync && docker compose down
launchctl bootout gui/$(id -u)/io.github.jmheist.worship-playlist-sync.updater
rm ~/Library/LaunchAgents/io.github.jmheist.worship-playlist-sync.updater.plist
```

This removes the container and the update helper. Your data stays in `~/pco-playlist-sync/data` until you delete that folder.
