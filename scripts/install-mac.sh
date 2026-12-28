#!/usr/bin/env bash
# Installs Worship Playlist Sync with Docker on a Mac. Never uses sudo.
# Usage: install-mac.sh [--dir <folder>] [--port <port>] [--version <tag>] [--no-updater]
#   --version  image tag to run: latest (default), beta, or a version such as 0.1.0. PPS_VERSION sets it too.
#   --no-updater  leave out the helper that lets the app update itself from its Settings page.
set -euo pipefail

DIR="${HOME}/pco-playlist-sync"
PORT="8888"
OWNER="${PPS_OWNER:-jmheist}"
VERSION="${PPS_VERSION:-latest}"
UPDATER=1

die() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir)
      [ "$#" -ge 2 ] || die "--dir needs a folder"
      DIR="$2"
      shift 2
      ;;
    --port)
      [ "$#" -ge 2 ] || die "--port needs a number"
      PORT="$2"
      shift 2
      ;;
    --version)
      [ "$#" -ge 2 ] || die "--version needs a tag (latest, beta or a version such as 0.1.0)"
      VERSION="$2"
      shift 2
      ;;
    --no-updater)
      UPDATER=0
      shift
      ;;
    -h | --help)
      printf 'Usage: %s [--dir <folder>] [--port <port>] [--version <tag>] [--no-updater]\n' "$0"
      exit 0
      ;;
    *) die "Unknown option: $1" ;;
  esac
done

case "$PORT" in
  '' | *[!0-9]*) die "Port must be a number" ;;
esac
{ [ "$PORT" -ge 1 ] && [ "$PORT" -le 65535 ]; } || die "Port must be between 1 and 65535"
case "$VERSION" in
  '' | *[!A-Za-z0-9._-]*) die "Version must be a tag such as latest, beta or 0.1.0" ;;
esac

command -v docker >/dev/null 2>&1 || die "Docker was not found. Install Docker Desktop (https://docs.docker.com/desktop/setup/install/mac-install/), open it, then run this again."
docker info >/dev/null 2>&1 || die "Docker is installed but not running. Open Docker from your Applications folder, wait for the whale icon at the top of the screen, then run this again."
docker compose version >/dev/null 2>&1 || die "The 'docker compose' plugin was not found. Update Docker Desktop."

port_busy() {
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
  elif command -v nc >/dev/null 2>&1; then
    nc -z 127.0.0.1 "$1" >/dev/null 2>&1
  else
    return 1
  fi
}

ALREADY=0
if [ -f "${DIR}/compose.yaml" ]; then
  ALREADY=1
  printf 'Found an existing install in %s; keeping its compose.yaml and .env.\n' "$DIR"
fi

if [ "$ALREADY" -eq 0 ]; then
  if port_busy "$PORT"; then
    die "Port ${PORT} is already in use. If the app is already installed, it may be running: open http://127.0.0.1:${PORT} to check. Otherwise restart the Mac, or run again with --port <another port>."
  fi
  mkdir -p "${DIR}/data"
  # Keep in sync with compose.yaml in the repository.
  cat >"${DIR}/compose.yaml" <<'COMPOSE'
services:
  pco-playlist-sync:
    image: ghcr.io/${PPS_OWNER:-jmheist}/pco-playlist-sync:${PPS_VERSION:-latest}
    container_name: pco-playlist-sync
    ports:
      - "${PPS_PORT:-8888}:8888"
    volumes:
      - ./data:/data
    environment:
      PUBLIC_URL: ${PUBLIC_URL:-}
      PUBLIC_HOSTNAME: ${PUBLIC_HOSTNAME:-}
      TLS_MODE: ${TLS_MODE:-off}
      TRUST_PROXY: ${TRUST_PROXY:-}
      LOG_LEVEL: ${LOG_LEVEL:-info}
      REPORTING: ${REPORTING:-}
    restart: unless-stopped
    stop_grace_period: 2m
COMPOSE
  {
    printf 'PPS_VERSION=%s\n' "$VERSION"
    printf 'PPS_OWNER=%s\n' "$OWNER"
    printf 'PPS_PORT=%s\n' "$PORT"
    # The Spotify redirect URI and invite links must match the address you open.
    if [ "$PORT" != "8888" ]; then
      printf 'PUBLIC_URL=http://127.0.0.1:%s\n' "$PORT"
    fi
  } >"${DIR}/.env"
fi

if [ "$ALREADY" -eq 1 ] && [ -f "${DIR}/.env" ]; then
  EXISTING_PORT="$(sed -n 's/^PPS_PORT=//p' "${DIR}/.env" | tail -n 1)"
  if [ -n "$EXISTING_PORT" ] && [ "$EXISTING_PORT" != "$PORT" ]; then
    printf 'Note: this install already uses port %s, so --port %s was ignored.\n' "$EXISTING_PORT" "$PORT"
    printf 'To change the port, edit PPS_PORT (and PUBLIC_URL, if set) in %s/.env and run: docker compose up -d\n' "$DIR"
  fi
  [ -z "$EXISTING_PORT" ] || PORT="$EXISTING_PORT"
  EXISTING_VERSION="$(sed -n 's/^PPS_VERSION=//p' "${DIR}/.env" | tail -n 1)"
  if [ -n "$EXISTING_VERSION" ] && [ "$EXISTING_VERSION" != "$VERSION" ]; then
    printf 'Note: this install already uses version %s, so version %s was ignored.\n' "$EXISTING_VERSION" "$VERSION"
    printf 'To change it, edit PPS_VERSION in %s/.env and run: docker compose pull && docker compose up -d\n' "$DIR"
  fi
  [ -z "$EXISTING_VERSION" ] || VERSION="$EXISTING_VERSION"
fi

cd "$DIR"
if ! docker compose pull; then
  printf '\nCould not download ghcr.io/%s/pco-playlist-sync:%s.\n' "$OWNER" "$VERSION" >&2
  if [ "$ALREADY" -eq 0 ]; then
    # Undo only what this run wrote, so running again with another --version starts fresh.
    rm -f "${DIR}/compose.yaml" "${DIR}/.env"
    rmdir "${DIR}/data" "$DIR" 2>/dev/null || true
    printf 'Nothing was installed.\n' >&2
    if [ "$VERSION" = "latest" ]; then
      printf 'If there is no stable release yet, run the installer again with --version beta.\n' >&2
    fi
  else
    printf 'To use another version, set PPS_VERSION in %s/.env, then: cd %s && docker compose up -d\n' "$DIR" "$DIR" >&2
  fi
  exit 1
fi
docker compose up -d

URL="http://127.0.0.1:${PORT}"
printf 'Waiting for the app to start'
i=0
while [ "$i" -lt 60 ]; do
  if curl -fsS --max-time 2 "${URL}/api/health" >/dev/null 2>&1; then
    printf '\nReady.\n'
    break
  fi
  printf '.'
  sleep 2
  i=$((i + 1))
done
if [ "$i" -ge 60 ]; then
  printf '\nThe app did not answer yet. Check: cd %s && docker compose logs\n' "$DIR"
fi

# ---- The update helper: lets the app's own "Update now" button work. ----

LABEL="io.github.jmheist.worship-playlist-sync.updater"

xml_escape() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }

install_updater() {
  local full plist domain tries
  full="$(pwd -P)"
  plist="${HOME}/Library/LaunchAgents/${LABEL}.plist"
  domain="gui/$(id -u)"
  mkdir -p "${full}/data/update" "${HOME}/Library/LaunchAgents" || return 1
  cat >"${full}/updater.sh.new" <<'UPDATER' || return 1
#!/bin/bash
# Update helper for Worship Playlist Sync. install-mac.sh puts this here; launchd runs it when the app asks for an
# update, when you log in, and every hour. Each run ends right away unless the app asked.
#
# It can do one thing: update this install. It never reads the app's request, only sees that there is one, and it
# never opens files in data/ from the Mac: the app could have swapped them for links to other files.
set -u
export PATH="${PPS_UPDATER_PATH:-/usr/local/bin:/opt/homebrew/bin:${HOME}/.docker/bin:/Applications/Docker.app/Contents/Resources/bin:/usr/bin:/bin:/usr/sbin:/sbin}"
cd "$(dirname "$0")" || exit 1

SERVICE=pco-playlist-sync
KEEP=worship-playlist-sync-previous:latest
START_WAIT="${PPS_UPDATER_START_WAIT:-300}"
PAUSE="${PPS_UPDATER_PAUSE:-5}"
LOG=updater.log

log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >>"$LOG"; }
container() { docker compose ps -q "$SERVICE" 2>/dev/null | head -n 1; }

# Writes one status file from inside the container, so data/ is never written from the Mac.
report() {
  local id
  id="$(container)"
  [ -n "$id" ] || return 1
  # shellcheck disable=SC2016  # expanded by the shell in the container
  printf '%s' "$2" | docker exec -i "$id" sh -c 'mkdir -p /data/update-status && cat >"/data/update-status/.$1.new" && mv -f "/data/update-status/.$1.new" "/data/update-status/$1.json"' sh "$1" >/dev/null 2>&1
}
step() {
  log "$1"
  report status "{\"step\":\"$1\"}"
}

answers() {
  local id
  id="$(container)"
  [ -n "$id" ] || return 1
  docker exec "$id" node -e 'const s=(process.env.TLS_MODE||"off").toLowerCase()!=="off";require(s?"node:https":"node:http").get({host:"127.0.0.1",port:process.env.PORT||8888,path:"/api/health",rejectUnauthorized:false,timeout:4000},r=>process.exit(r.statusCode===200?0:1)).on("error",()=>process.exit(1)).on("timeout",function(){this.destroy()})' >/dev/null 2>&1
}

# True once the app has answered twice in a row, so one that starts and then crashes does not count.
started() {
  local deadline=$((SECONDS + START_WAIT)) good=0
  while [ "$SECONDS" -lt "$deadline" ]; do
    if answers; then
      good=$((good + 1))
      [ "$good" -lt 2 ] || return 0
    else
      good=0
    fi
    sleep "$PAUSE"
  done
  return 1
}

ID="$(container)"
[ -n "$ID" ] || exit 0

TAG="$(sed -n 's/^PPS_VERSION=//p' .env 2>/dev/null | tail -n 1 | tr -cd 'A-Za-z0-9._-')"
report helper "{\"helper\":1,\"at\":$(date +%s),\"tag\":\"${TAG:-latest}\"}"

[ -e data/update/request ] || [ -L data/update/request ] || exit 0

if [ -f "$LOG" ]; then
  tail -n 300 "$LOG" >"$LOG.new" && mv -f "$LOG.new" "$LOG"
fi
log "Update requested"
# Take the request first, so nothing that goes wrong below can repeat by itself.
if ! docker exec "$ID" rm -rf /data/update/request >/dev/null 2>&1; then
  log "Could not take the request; stopping"
  exit 1
fi

OLD="$(docker inspect -f '{{.Image}}' "$ID" 2>/dev/null)"
REF="$(docker inspect -f '{{.Config.Image}}' "$ID" 2>/dev/null)"
step downloading
# Name the image in use, so Docker keeps it for going back.
if [ -z "$OLD" ] || [ -z "$REF" ] || ! docker tag "$OLD" "$KEEP" >>"$LOG" 2>&1; then
  log "Could not keep the current version; not updating"
  step download_failed
  exit 1
fi
if ! docker compose pull -q >>"$LOG" 2>&1; then
  docker rmi "$KEEP" >/dev/null 2>&1
  step download_failed
  exit 1
fi

step restarting
if docker compose up -d >>"$LOG" 2>&1 && started; then
  step "done"
  docker rmi "$KEEP" >/dev/null 2>&1
  exit 0
fi

log "The new version did not answer; its last messages:"
docker compose logs --no-color --tail 50 >>"$LOG" 2>&1
log "Going back to the previous version"
if docker tag "$KEEP" "$REF" >>"$LOG" 2>&1 && docker compose up -d >>"$LOG" 2>&1 && started; then
  step rolled_back
  docker rmi "$KEEP" >/dev/null 2>&1
else
  log "The previous version did not answer either. See docs/upgrade-rollback.md"
fi
exit 1
UPDATER
  chmod 755 "${full}/updater.sh.new" && mv -f "${full}/updater.sh.new" "${full}/updater.sh" || return 1
  cat >"$plist" <<PLIST || return 1
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$(xml_escape "$full")/updater.sh</string>
  </array>
  <key>WatchPaths</key>
  <array>
    <string>$(xml_escape "$full")/data/update</string>
  </array>
  <key>StartInterval</key>
  <integer>3600</integer>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
PLIST
  launchctl bootout "${domain}/${LABEL}" >/dev/null 2>&1 || true
  # Removing an earlier copy finishes in the background, so the first tries can fail.
  tries=0
  while [ "$tries" -lt 5 ]; do
    if launchctl bootstrap "$domain" "$plist" >/dev/null 2>&1; then
      return 0
    fi
    tries=$((tries + 1))
    sleep 1
  done
  return 1
}

if [ "$UPDATER" -eq 1 ] && command -v launchctl >/dev/null 2>&1; then
  if install_updater; then
    printf 'Added the update helper, so you can update from the app. Your Mac may say a background item was added.\n'
  else
    printf 'The update helper could not be added. The app works; to update it, use the Upgrade line below.\n' >&2
  fi
fi

cat <<INFO

Worship Playlist Sync is at ${URL}
Next: follow the setup steps in your web browser. You can close this window.

For later:
Files and data: ${DIR}
Upgrade:   in the app, under Settings > Backups and version. Or: cd ${DIR} && docker compose pull && docker compose up -d
Roll back: edit ${DIR}/.env, set PPS_VERSION to the previous version tag (for example 1.2.2), then
           cd ${DIR} && docker compose up -d
Logs:      cd ${DIR} && docker compose logs -f
INFO

if command -v open >/dev/null 2>&1; then
  open "$URL" || true
fi
