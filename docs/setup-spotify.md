# Set up Spotify

Worship Playlist Sync writes to Spotify through a small developer app that you create in your own Spotify account. This takes about ten minutes. You only do it once.

## Before you start

- **The Spotify account must have Premium.** Since early 2026, Spotify requires the owner of a developer app to have Premium. The app cannot check this for you, so it only shows a reminder. If the account is not Premium, Spotify refuses the sign-in or later requests.
- Use the account that should own the playlists. The app creates and edits playlists in that account, and it can only edit playlists that account owns.
- Spotify limits apps in development mode to a few authorized users. You only need the one account.

## 1. Create the Spotify app

1. Go to the [Spotify developer dashboard](https://developer.spotify.com/dashboard), signed in with the account that will own the playlists, and choose **Create app**.
2. **App name** and **App description**: anything you like, for example "Church Playlists" and "Builds playlists from Planning Center". Both are required.
3. **Website**: optional. Leave it blank.
4. **Redirect URI**: copy this address, paste it in exactly, and choose **Add**. It then appears in the list above the field.

   ```
   https://cornerstone-production.github.io/pco-playlist-sync/spotify/
   ```

   Include the slash at the end. Only if someone set the app up with an `https://` address, use that instead: `https://<PUBLIC_URL host>/callback`, for example `https://playlists.example.org/callback`. It must match `PUBLIC_URL` in your `.env`, plus `/callback`.
5. If the form asks **Which API/SDKs are you planning to use?**, choose **Web API**. Newer versions of the form don't ask; that's fine.
6. Tick **I understand and agree with Spotify's Developer Terms of Service and Design Guidelines** and choose **Save**.
7. On the app's page, open **Settings**. Copy the **Client ID**, then choose **View client secret** and copy the **Client secret**.

The setup wizard's Spotify steps show the exact redirect address to use, with a copy button. If the wizard and this page ever disagree, follow the wizard.

## 2. Enter the app details

In the wizard, on the **Spotify app** step, paste the Client ID and the Client secret and choose **Save app details**.

![Setup step: Spotify app details](images/setup-spotify-app.png)

## 3. Sign in

1. On the **Spotify sign-in** step, choose **Sign in to Spotify**.
2. Spotify shows **Allow Spotify to connect to** with your app's name and the account it will use. Check that it is the account that should own the playlists; if not, choose **Not you?** and switch. Spotify lists what the app may do (view your account data and playlists, and create and edit playlists). Choose **Agree**.
3. You see **Taking you back to your app…** for a moment, and then you're back in the setup page, signed in.

![Setup step: Spotify sign-in](images/setup-spotify-sign-in.png)

**What is that page in between?** Spotify only sends people back to a secure (`https`) web address, and an app on your own computer doesn't have one. So Spotify sends you to a small page of ours, which sends you on to your app. It never sees your password or your app's keys. More in [How it works](how-it-works.md#what-the-app-connects-to).

### If you don't get back to the app

- **You're stuck on "Taking you back to your app…"** Choose **Go to your app**. If that doesn't help, open **Didn't work?**, choose **Copy the sign-in address**, and go back to the app. On the Spotify sign-in step, open **Having trouble?**, paste the address and choose **Finish sign-in**. Do it soon: the address works once and only for a few minutes.
- **Your browser says it can't reach the page, and the address starts with your app's address.** Make sure the app is running, then sign in again.
- **Spotify says "invalid redirect URI".** The address in your Spotify app isn't exactly the one the app shows. Check for a missing slash at the end.

### The older sign-in, by copy and paste

If the page in between can't be opened from your network, open **Having trouble?** and choose **Use the older sign-in**. Add `http://127.0.0.1:8888/callback` to your Spotify app's Redirect URIs, then:

1. Choose **Sign in to Spotify**, then **Open Spotify sign-in**. A new tab opens. Choose **Agree**.
2. That tab ends on an error such as "This site can't be reached". **That is normal.** Copy the **whole address** from its address bar.
3. Go back to the app, paste it into **Paste the address you landed on** and choose **Finish sign-in**.

If a copy of the app also runs on the computer you're using, stop that copy first. It answers at the same address, and you'd lose the one you need to copy.

**Was your app set up before the easier sign-in existed?** It keeps using this older one, and nothing breaks. To switch, open **Settings → Connections**, choose **Sign in again**, and open **Use the easier sign-in**.

## If Spotify asks you to sign in again later

Spotify can end the connection (for example if you change your password or remove the app under your Spotify account's apps). The Playlists page then shows a banner. Choose **Reconnect Spotify** and repeat the sign-in.

To change the app keys or sign in again later, open **Settings → Connections**.

The app refuses to sign in with a different Spotify account while it has playlists, so they can't end up split across two accounts. To move to another account, delete the playlists in the app first, then sign in with the new account.

## Tips

- The app never adds tracks that Spotify marks as explicit.

Next: go back to the setup page and add your first playlist. If you're following the Mac guide, carry on with [Step 3](install-mac.md#step-3-follow-the-setup-page). In the Windows guide, it's [Step 4](install-windows.md#step-4-follow-the-setup-page).
