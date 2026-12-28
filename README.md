# Worship Playlist Sync

**Plan your service in Planning Center, and your team's Spotify playlist updates itself.**

Worship Playlist Sync reads your Planning Center Services plans and keeps Spotify playlists matched to them, so your team always has this week's songs to listen to. It's free, and it runs on your church's own computer or server.

![The Playlists page shows each playlist, when it last synced, and how many songs need a look.](docs/images/playlists.png)

## What it does

1. You choose a service type in Planning Center, such as "Sunday Morning".
2. The app finds each song on Spotify and builds the playlist in the same order as the plan.
3. It checks for changes every hour. After the service, it moves on to next week's plan.
4. If it isn't sure which version of a song you mean, it asks you to pick. It remembers your choice.
5. Click **Share** on a playlist to get a link and a QR code for your team. New playlists start out private, and Share can make one public so everyone can open it.

You can make three kinds of playlist:

- **Setlist:** the songs for the next service.
- **Songbook:** every song from recent and upcoming plans, good for learning the whole rotation.
- **Plans:** particular plans you pick, such as Easter or a series of worship nights.

More detail: [How it works](docs/how-it-works.md).

## Our promises

- **It never changes Planning Center.** The app only reads your plans.
- **It never adds explicit songs.** If a song only has an explicit version on Spotify, the app leaves it out and tells you.
- **Your information stays on your computer.** Your sign-in details for Planning Center and Spotify are stored there, encrypted. The app talks only to the [services it needs](docs/how-it-works.md#what-the-app-connects-to). It also sends the developer a small anonymous daily count with no names, songs or plans, and you can [turn that off](docs/usage-reporting.md).

One thing to know: the app is in charge of the playlists it makes. If you add or remove songs in Spotify yourself, the app puts the playlist back to match the plan. Keep your own songs in a separate playlist.

## What you need

- [ ] **A computer that stays on.** Playlists only update while it's on and awake, so a laptop that gets closed isn't a good choice. You can use:
  - **A Mac**, such as an office Mac or a Mac mini. This is the easiest, and it can update itself.
  - **A Windows PC**, such as an office desktop. The guide is new, so you may hit a rough edge.
  - **A server**, such as Proxmox (in a container or a virtual machine), another Linux machine or a Raspberry Pi. This suits someone who already looks after one.
- [ ] **A Planning Center login** that can see your service plans.
- [ ] **A Spotify Premium account** to own the playlists. Your team can listen with any Spotify account.
- [ ] **About 45 minutes** the first time.

You don't need to know how to code. On a Mac or a Windows PC, the only technical part is pasting a few lines into an app that's already there.

## Install it

**On a Mac:** follow the **[step-by-step Mac guide](docs/install-mac.md)**. It walks you through every click.

**On a Windows PC:** follow the **[step-by-step Windows guide](docs/install-windows.md)**. It's new, so please [tell us how it goes](https://github.com/Cornerstone-Production/pco-playlist-sync/issues).

**On a server (Proxmox, Linux or Raspberry Pi):** follow the [server guide](docs/install-proxmox.md). This one is for people who already run a server.

<details>
<summary>On a Mac, with Docker already running, and know your way around Terminal?</summary>

```sh
curl -fsSL https://raw.githubusercontent.com/Cornerstone-Production/pco-playlist-sync/dev/scripts/install-mac.sh | bash -s -- --version beta
```

This installs the beta, the only version available until the first stable release. Then follow the setup steps in your browser.

</details>

## Help

- **Something isn't working?** Start with "If something goes wrong" [for a Mac](docs/install-mac.md#if-something-goes-wrong) or [for Windows](docs/install-windows.md#if-something-goes-wrong).
- **Still stuck, or have an idea?** [Tell us on GitHub](https://github.com/Cornerstone-Production/pco-playlist-sync/issues). You'll need a free GitHub account.

| I want to… | Guide |
|---|---|
| Connect Planning Center | [Set up Planning Center](docs/setup-pco.md) |
| Connect Spotify | [Set up Spotify](docs/setup-spotify.md) |
| Understand playlists, skipping and song matching | [How it works](docs/how-it-works.md) |
| Change the colors or add our logo | [Themes](docs/themes.md) |
| Update the app | [On a Mac](docs/install-mac.md#update-the-app) or [on Windows](docs/install-windows.md#update-the-app) |
| Update a server, go back a version or move to another computer | [Upgrade, roll back and recover](docs/upgrade-rollback.md) |
| See what the daily count includes | [Usage reporting](docs/usage-reporting.md) |
| Refresh playlists from a Stream Deck | [Companion and scripting API](docs/companion-api.md) |
| Change the port, use HTTPS or other server settings | [Advanced settings](docs/advanced-settings.md) |
| Help build the app | [Contributing](CONTRIBUTING.md) and [Security](SECURITY.md) |

## Screenshots

| | |
|---|---|
| ![Review screen: pick the right Spotify version of a song.](docs/images/review.png) | ![Settings, Appearance: pick a theme.](docs/images/appearance.png) |
| ![Setup: connect Planning Center.](docs/images/setup-pco.png) | ![Setup: Spotify sign-in by paste-back.](docs/images/setup-spotify-paste-back.png) |

The screenshots use made-up demo data.

## License and trademarks

MIT license, see [LICENSE](LICENSE). Spotify and Planning Center are trademarks of their owners. This project is not affiliated with, endorsed by or sponsored by either company.
