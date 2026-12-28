# Install on Windows

Not using Windows? See [the other ways to install](../README.md#install-it).

This guide takes you from nothing to a working playlist. Do the steps in order. Set aside about an hour. You only do this once.

You don't need any technical experience. If a step doesn't look the way it's described, check [If something goes wrong](#if-something-goes-wrong).

> **This guide is new.** Nobody has followed it from start to finish on a Windows PC yet, so a screen may look a little different. If you get stuck, or if it all works, please [tell us](https://github.com/Cornerstone-Production/pco-playlist-sync/issues).

## Before you start

Make sure you have:

- [ ] **The right PC.** Use one that stays on and connected to the internet, such as an office desktop. Do all of these steps **on that PC**. Playlists stop updating while it's off or asleep.
- [ ] **Windows 10 or 11, up to date,** with at least 8 GB of memory. To check, open **Settings**, then **System**, then **About**. To update, use **Windows Update** in Settings.
- [ ] **An administrator login for that PC.** If your church has an IT person, ask them first.
- [ ] **A Planning Center login** that can see your service plans.
- [ ] **A Spotify Premium login** for the account that will own the playlists. A shared church account works better than someone's personal one.

## Step 1: Get Windows ready

Docker, which you'll install next, needs a part of Windows called WSL.

1. Click **Start** and type **PowerShell**. Right-click **Windows PowerShell** and choose **Run as administrator**. Click **Yes** if Windows asks.
2. Copy this line, right-click in the blue or black window to paste it, and press **Enter**. On GitHub, click the copy button at the right end of the box.

   ```powershell
   wsl --install
   ```

3. When it finishes, **restart the PC**, even if it doesn't ask you to.
4. If a window opens after the restart and asks for a new username and password, you can close it. This app doesn't use it.
5. Open PowerShell as administrator again, the same way, and run this line:

   ```powershell
   wsl --update
   ```

**You're ready for the next step when** the last line finishes without an error.

## Step 2: Install Docker Desktop

Docker Desktop is an app that runs Worship Playlist Sync in the background. You'll install it once and rarely open it again.

1. Find out which kind of PC you have. Open **Settings**, then **System**, then **About**, and look at **System type**. Most PCs say **x64-based processor**. A few say **ARM-based processor**.
2. Go to [Docker's download page for Windows](https://docs.docker.com/desktop/setup/install/windows-install/). Click the **x86_64** button for an x64 PC, or the **Arm** button for an ARM one.
3. Open the file you downloaded, **Docker Desktop Installer.exe**. If it shows **Use WSL 2 instead of Hyper-V**, leave that ticked. Follow the steps, then click **Close**. If it asks you to restart or sign out, do that.
4. Click **Start**, type **Docker**, and open **Docker Desktop**.
5. Click **Accept** to agree to Docker's terms. If it asks you to sign in or answer questions, look for **Skip**. You don't need an account.

**You're ready for the next step when** the Docker window is open and says **Engine running** in the bottom left corner.

> **Is Docker free for churches?** Docker says it's free for organizations with fewer than 250 employees and less than $10 million a year in revenue. Larger organizations need a paid plan. See [Docker's terms](https://docs.docker.com/subscription/desktop-license/).

## Step 3: Install the app

1. Click **Start**, type **PowerShell**, and open **Windows PowerShell**. This time, open it normally, not as administrator.
2. Copy this whole line, right-click in the window to paste it, and press **Enter**.

   <!-- install-line: checked on Windows by .github/workflows/pr.yml -->
   ```powershell
   mkdir -Force ~/pco-playlist-sync | Out-Null; cd ~/pco-playlist-sync; irm https://raw.githubusercontent.com/Cornerstone-Production/pco-playlist-sync/dev/compose.windows.yaml -OutFile compose.yaml; if (!(Test-Path .env)) { Set-Content .env 'PPS_VERSION=beta' }; docker compose pull; docker compose up -d
   ```

3. Wait a few minutes while it downloads. If Windows asks whether to let Docker through the firewall, click **Allow**.
4. When you can type in the window again, open your web browser and go to <http://127.0.0.1:8888>.

**It worked when** you see a page called **Set up**. You can close PowerShell now. If the page doesn't open, wait a minute and reload it.

**Bookmark that address.** It's how you open the app from now on, and it works only on this PC.

*What did that line do? It made a folder named `pco-playlist-sync` in your user folder, downloaded the app's setup file into it, and started the app. This is a beta, an early version, because the first finished release isn't out yet.*

## Step 4: Follow the setup page

The page in your browser takes you through the rest. Keep it open, and use these guides when you reach each part:

1. **Owner account.** Make up a login for this app: an email address and a new password. Save the password somewhere safe.
2. **Planning Center.** Follow [Set up Planning Center](setup-pco.md).
3. **Spotify app** and **Spotify sign-in.** Follow [Set up Spotify](setup-spotify.md). One page near the end may look broken. That's expected, and the guide tells you what to do.
4. **Playlists.** Choose your service type, choose **Create a new playlist**, then **Save playlist**. Then click **Finish setup**.

**It worked when** you see **Setup is complete**. Click **Go to your playlists**, then open Spotify and look for your new playlist.

If the app says some songs need review, click **Needs review** and pick the right version of each one.

## Step 5: Keep it running

Don't skip this step. Without it, your playlists stop updating when the PC goes to sleep or restarts.

**Stop the PC from going to sleep**

1. Open **Settings**, then **System**, then **Power** (it may be called **Power & battery** or **Power & sleep**).
2. Find the sleep setting. You may need to open **Screen, sleep, & hibernate timeouts** first. Set the PC to **Never** sleep when it's plugged in.
3. On a laptop, keep it plugged in with the lid open.

The screen can still turn off.

**Start Docker when you sign in**

1. Open **Docker Desktop** and click the **gear icon** at the top.
2. Under **General**, turn on **Start Docker Desktop when you sign in to your computer**. If there's an **Apply** button, click it.

After a restart, **someone needs to sign in to Windows**. Docker and the app then start by themselves. Windows sometimes restarts overnight to install updates, so check the PC now and then, especially before the weekend.

**You're done.** Your playlists will now follow your plans.

## Update the app

The app looks for a new version once a day and shows it under **Settings → Backups and version**. On Windows, you install it yourself:

1. Open **PowerShell** as you did in Step 3.
2. Paste this line and press **Enter**:

   ```powershell
   cd ~/pco-playlist-sync; docker compose pull; docker compose up -d
   ```

3. Wait a minute, then reload the app's page.

Your playlists, songs and settings are kept. The **Update now** button and overnight updates are only on a Mac for now.

## If something goes wrong

| What you see | What to do |
|---|---|
| **wsl is not recognized** | Windows is too old. Run **Windows Update** until nothing is left, then do Step 1 again. |
| Docker says **virtualization** is off or not supported | It's a setting outside Windows, in the PC's startup menu (BIOS). Ask an IT person, or search for your PC's model and "enable virtualization". |
| Docker says **WSL** is missing or too old | Do Step 1 again, restart, and open Docker Desktop. |
| **docker is not recognized** | Close PowerShell and open it again. If that doesn't help, restart the PC. |
| Red text that starts with **irm**, or **no configuration file provided** | The download didn't work. Check that the PC is online, wait a minute, and do Step 3 again. |
| **Cannot connect**, or **error during connect** | Open **Docker Desktop**, wait for **Engine running**, then do Step 3 again. |
| **Port is already allocated**, or **ports are not available** | Another program is using the app's port. Restart the PC, open Docker Desktop, and do Step 3 again. If it still fails, [use another port](advanced-settings.md). |
| The page worked before but won't open now | Open **Docker Desktop**, wait two minutes, and reload the page. Make sure you're on the PC the app is installed on. |
| Playlists have stopped updating | The PC was probably asleep, off, or waiting for someone to sign in. Go through Step 5 again. |
| A Planning Center or Spotify warning in the app | Click the **Reconnect** button in the warning and follow the steps. |

It's always safe to do Step 3 again. It won't erase anything.

**Don't delete the app's volume in Docker Desktop.** It's called `pco-playlist-sync-data`, and it holds your playlists and settings.

Still stuck? [Tell us on GitHub](https://github.com/Cornerstone-Production/pco-playlist-sync/issues). Say which step you're on and what you see. A screenshot helps, but cover up any passwords, secrets or keys first.

---

## For technical users

You can stop reading here unless you look after computers or servers.

Windows uses [`compose.windows.yaml`](../compose.windows.yaml), saved as `compose.yaml`. It's the same as [`compose.yaml`](../compose.yaml) except that the data is in a named Docker volume, `pco-playlist-sync-data`, instead of a `data` folder. Docker recommends that for databases on Windows. Where other guides say `data/backups`, the files are in `/data/backups` inside the container.

Run these in `~/pco-playlist-sync`:

```powershell
docker compose logs -f                                  # watch the log (Ctrl-C to stop watching)
docker compose stop                                     # stop the app
docker compose up -d                                    # start it again
docker compose cp pco-playlist-sync:/data ./data-copy   # copy all app data out, including secret.key (stop the app first)
docker compose down                                     # remove the app but keep its data
```

`docker compose down -v` also deletes the data, for good.

- **Settings** go in `.env` in that folder. See [Advanced settings](advanced-settings.md).
- **Other devices** on your network can open `http://<the PC's address>:8888` if Windows Firewall allows it. Set `PUBLIC_URL` in `.env` to that address so invite links work.
- **Older versions and recovery:** see [Upgrade, roll back and recover](upgrade-rollback.md). In Windows PowerShell, run commands joined with `&&` one at a time.
