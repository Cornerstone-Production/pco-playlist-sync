# Spotify sign-in without copy and paste

Status: approved on 2026-12-28.

## Why

Spotify only returns people to an HTTPS address or to `127.0.0.1`. Most installs have neither, so today sign-in ends on a page that fails to load, and the person copies its address into the app. It looks broken. It is worse when another copy of the app runs on the same computer: that copy answers and the code is lost (seen on 2026-12-28).

**Goal:** agree on Spotify, then land back in the app, signed in, on a Mac or a server, with no domain or certificate.

**Not goals:** changing how HTTPS installs sign in, or removing copy and paste, which stays as the fallback.

## Approaches

| | Trade-off |
|---|---|
| **A. A static return page on GitHub Pages (chosen)** | Works for everyone and is free. New sign-ins depend on the page being up. |
| B. HTTPS on every install | No shared page, but needs a domain and certificate, or a scary browser warning. Already supported. |
| C. A Cloudflare Worker | Same as A, but codes would pass through the developer's account and need running code. |

## What people see

1. In setup, the redirect address to copy into the Spotify app is `https://cornerstone-production.github.io/pco-playlist-sync/spotify/`.
2. They click **Sign in to Spotify** and agree.
3. The return page says "Taking you back to your app…" and goes there within a second. A **Go to your app** button is there if it doesn't.
4. The app finishes the sign-in and shows setup or Settings.

If they said no on Spotify, they land back in the app with the usual message.

**Fallback:** the page also has "Didn't work?", with a button that copies the address to paste into the app. The app keeps its paste box behind **Having trouble?**. Someone who can't reach the page at all can still use the `127.0.0.1` address, as now.

## How it works

- **State.** The app adds its own address (scheme, host and port, as the browser sees it) to the random state: `<random>.<address, base64url>`. The page reads it to know where to go. The app matches the whole state, as now.
- **The page** is one HTML file with its script inline. It loads nothing else and stores nothing. It passes on only `code`, `state` and `error`, always to `/callback`.
- **Where it may send people.** Only home or local addresses: private and loopback IP ranges, Tailscale's range, `.local`, `.lan`, `.home.arpa`, `.home`, `.internal`, and names without a dot, except two-letter ones, which can be countries. For anything else it doesn't jump and shows only the copy button. So a link made by someone else can't use the page to send a code to a site on the internet.
- **The app** finishes at the existing `/callback`, which already checks the state and works in any browser tab.

## Installs that already exist

Their Spotify app lists the old address, so switching them silently would break their next sign-in. The app stores which address an install uses. New installs, and any install that saves a different Spotify client ID, use the return page. The rest keep the old way, and the Spotify sign-in step offers **Use the easier sign-in**, which shows the new address to add first.

HTTPS installs keep their own `/callback` address.

## Safety and privacy

- The page never sees a password, a client secret or a saved sign-in. It handles a one-time code. For a sign-in the app started, the code is useless without a second secret that never leaves the app (PKCE), and is spent once the app uses it. Someone could make their own sign-in link with a secret they know, so where the page may send people is the rule that protects against that. A person would still have to open that link and agree, and the attacker would have to be on their network.
- GitHub serves the page, so GitHub can see the request: the code, and the app's home network address. The developer sees nothing. `docs/how-it-works.md` will list it under what the app connects to.
- Page rules: a content security policy that blocks all loading and sending, no referrer, not indexed.

## The address is permanent

Every church types it into its own Spotify app, so it can't change without each of them redoing that step. Renaming the repository or the GitHub account would break it. That is why the repository moved to Cornerstone-Production first.

## Publishing

The page lives in `site/spotify/index.html`. A workflow publishes `site/` to GitHub Pages when it changes on `dev`. Turning on Pages is a one-time repository setting, done with Jacob's go-ahead.

## Checks

- **Tried on 2026-12-28:** a jump from a public HTTPS page to a home network address and to `127.0.0.1`, in Chrome 159 on a Mac. Both arrived with the app's sign-in cookie.
- **Still to try before merging:** Safari and Firefox, and a phone.
- Unit tests: the allowed-address rules (including lookalikes such as `192.168.1.5.evil.com`, `user@` tricks and odd number formats), state with the address, old installs keeping their address, switching over.
- E2E: the whole sign-in through the page against the mock Spotify, a declined sign-in, and the fallback.
- One real sign-in on Jacob's Proxmox install after release.
