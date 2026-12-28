# Advanced settings

Most churches never need this page. It is for the person who looks after the server.

These are environment variables in the `.env` file next to `compose.yaml`. After a change, run `docker compose up -d` in that folder.

| Variable | Default | What it does |
|---|---|---|
| `PPS_VERSION` | `latest` | Which image version to run. See [upgrade and rollback](upgrade-rollback.md). |
| `PPS_PORT` | `8888` | The port on your machine that the app is published on. |
| `PUBLIC_URL` | empty | The address people type to reach the app, for example `https://playlists.example.org`. Used for invite links. If it starts with `https://`, it also sets the Spotify redirect address (`<PUBLIC_URL>/callback`). With plain HTTP, Spotify sends people back through a [page of ours](setup-spotify.md#3-sign-in), whatever port or `PUBLIC_URL` you use. |
| `TLS_MODE` | `off` | `off` is plain HTTP. `selfsigned` makes the app serve HTTPS with a certificate it generates. `files` serves HTTPS with your own certificate. |
| `PUBLIC_HOSTNAME` | empty | A host name to put in the self-signed certificate (in addition to `localhost` and the machine's LAN addresses). |
| `TRUST_PROXY` | off | Set to `true` only if the app sits behind your own reverse proxy. It makes the app believe the proxy's `X-Forwarded-*` headers about client address, protocol and host. It trusts every hop, so never turn it on when people can reach the app directly. |
| `LOG_LEVEL` | `info` | How much the app writes to its log. |
| `REPORTING` | on | Set to `off` to turn off the anonymous daily usage counts for good. See [Usage reporting](usage-reporting.md). |
| `PORT` | `8888` | The port **inside** the container. Leave this alone and use `PPS_PORT`. |
| `DATA_DIR` | `/data` | Where the app keeps its data inside the container. Leave this alone. |

Sync interval, match strictness, log retention and the update channel are changed in the app under **Settings**, on the **Sync** tab. The Planning Center and Spotify keys are under **Settings → Connections**.

## HTTPS

- `TLS_MODE=selfsigned`: the app generates a certificate once and keeps it in `<data folder>/tls`. Browsers will warn about it until you trust it. The certificate lists `localhost`, `PUBLIC_HOSTNAME` and the machine's LAN addresses **as they were when it was made**. If the machine's address changes, the certificate is not remade by itself. Delete the `tls` folder inside your data folder and restart the app to make a new one.
- `TLS_MODE=files`: put `cert.pem` and `key.pem` in `<data folder>/tls` and restart.
- Behind a reverse proxy, leave `TLS_MODE=off`, set `TRUST_PROXY=true` and set `PUBLIC_URL` to the public address.
