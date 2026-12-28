#!/usr/bin/env bash
# Installs Worship Playlist Sync with Docker on a Mac. Never uses sudo.
# Usage: install-mac.sh [--dir <folder>] [--port <port>] [--version <tag>] [--no-updater]
#   --version  image tag to run: latest (default), beta, or a version such as 0.1.0. PPS_VERSION sets it too.
#   --no-updater  leave out the helper that lets the app update itself from its Settings page.
set -euo pipefail

DIR="${HOME}/pco-playlist-sync"
PORT="8888"
OWNER="${PPS_OWNER:-cornerstone-production}"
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
    image: ghcr.io/${PPS_OWNER:-cornerstone-production}/pco-playlist-sync:${PPS_VERSION:-latest}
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

# Forgets the helper's last check-in, from inside the container.
forget_updater() {
  docker compose exec -T pco-playlist-sync rm -f /data/update-status/helper.json >/dev/null 2>&1
}

remove_updater() {
  launchctl bootout "gui/$(id -u)/${LABEL}" >/dev/null 2>&1 || true
  rm -f "${HOME}/Library/LaunchAgents/${LABEL}.plist" updater.sh
  forget_updater || true
}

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
CHECKS="${PPS_UPDATER_CHECKS:-60}"
PAUSE="${PPS_UPDATER_PAUSE:-5}"
TICK="${PPS_UPDATER_TICK:-0.2}"
LOG=updater.log
# Exists from just before the app is restarted until it answers again: "<new|back> <tries> <image>". If this script
# is cut short (a restart, a log out, Docker stopping), the next run reads it and finishes the job.
MARKER=.updating

log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >>"$LOG"; }

# limited <seconds> <command...>: stops a command that hangs. Counts pauses, not the clock, so a Mac that sleeps in
# the middle does not use the time up.
limited() {
  local left=$(($1 * 5)) pid
  shift
  "$@" <&0 &
  pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    if [ "$left" -le 0 ]; then
      kill "$pid" 2>/dev/null
      wait "$pid" 2>/dev/null
      return 124
    fi
    left=$((left - 1))
    sleep "$TICK"
  done
  wait "$pid"
}
quick() { limited 60 docker "$@"; }
docker_up() { quick info >/dev/null 2>&1; }
container() { quick compose ps -q "$SERVICE" 2>/dev/null | head -n 1; }

# Writes one status file from inside the container, so data/ is never written from the Mac.
report() {
  local id
  id="$(container)"
  [ -n "$id" ] || return 1
  # shellcheck disable=SC2016  # expanded by the shell in the container
  printf '%s' "$2" | quick exec -i "$id" sh -c 'mkdir -p /data/update-status && cat >"/data/update-status/.$1.new" && mv -f "/data/update-status/.$1.new" "/data/update-status/$1.json"' sh "$1" >/dev/null 2>&1
}
step() {
  log "$1"
  report status "{\"step\":\"$1\"}"
}

answers() {
  local id
  id="$(container)"
  [ -n "$id" ] || return 1
  quick exec "$id" node -e 'const s=(process.env.TLS_MODE||"off").toLowerCase()!=="off";require(s?"node:https":"node:http").get({host:"127.0.0.1",port:process.env.PORT||8888,path:"/api/health",rejectUnauthorized:false,timeout:4000},r=>process.exit(r.statusCode===200?0:1)).on("error",()=>process.exit(1)).on("timeout",function(){this.destroy()})' >/dev/null 2>&1
}

# Starts the app and waits for it to answer twice in a row, so one that starts and then crashes does not count.
start_app() {
  local left="$CHECKS" good=0
  limited 600 docker compose up -d >>"$LOG" 2>&1 || return 1
  while [ "$left" -gt 0 ]; do
    if answers; then
      good=$((good + 1))
      [ "$good" -lt 2 ] || return 0
    else
      good=0
    fi
    left=$((left - 1))
    sleep "$PAUSE"
  done
  return 1
}

cleared() {
  rm -f "$MARKER"
  quick rmi "$KEEP" >/dev/null 2>&1
}

# Restarts on the new version, or goes back to the kept one. Runs again after an interruption.
finish() {
  local phase tries ref
  read -r phase tries ref <"$MARKER"
  case "$tries" in '' | *[!0-9]*) tries=99 ;; esac
  tries=$((tries + 1))
  if [ -z "$ref" ] || [ "$tries" -gt 5 ]; then
    log "Giving up. The kept version is still in Docker as $KEEP. See docs/upgrade-rollback.md"
    rm -f "$MARKER"
    return 1
  fi
  echo "$phase $tries $ref" >"$MARKER"

  if [ "$phase" = new ]; then
    if start_app; then
      step "done"
      cleared
      return 0
    fi
    # Docker itself stopping says nothing about the new version: leave it for the next run.
    if ! docker_up; then
      log "Docker stopped answering; will finish later"
      return 1
    fi
    log "The new version did not answer; its last messages:"
    quick compose logs --no-color --tail 50 >>"$LOG" 2>&1
    log "Going back to the previous version"
    echo "back $tries $ref" >"$MARKER"
  fi
  if quick tag "$KEEP" "$ref" >>"$LOG" 2>&1 && start_app; then
    step rolled_back
    cleared
  else
    log "The previous version did not answer yet; will try again"
  fi
  return 1
}

if [ -f "$MARKER" ]; then
  log "Finishing an update that was interrupted"
  # Right after a restart Docker needs a while.
  left="$CHECKS"
  until docker_up; do
    left=$((left - 1))
    [ "$left" -gt 0 ] || exit 1
    sleep "$PAUSE"
  done
  finish
  exit
fi

ID="$(container)"
[ -n "$ID" ] || exit 0

TAG="$(sed -n 's/^PPS_VERSION=//p' .env 2>/dev/null | tail -n 1 | tr -cd 'A-Za-z0-9._-')"
report helper "{\"helper\":1,\"at\":$(date +%s),\"tag\":\"${TAG:-latest}\"}"

[ -e data/update/request ] || [ -L data/update/request ] || exit 0

# Keep the Mac awake until this is over.
if command -v caffeinate >/dev/null 2>&1; then
  caffeinate -i -w $$ >/dev/null 2>&1 &
fi
if [ -f "$LOG" ]; then
  tail -n 300 "$LOG" >"$LOG.new" && mv -f "$LOG.new" "$LOG"
fi
# Take the request first, so nothing that goes wrong below can repeat by itself. One left from before the Mac went to
# sleep is dropped: nobody is waiting for it, and it could be Sunday morning by now.
# shellcheck disable=SC2016  # expanded by the shell in the container
quick exec "$ID" sh -c 'new="$(find /data/update/request -maxdepth 0 -mmin -5 2>/dev/null)"; rm -rf /data/update/request || exit 1; [ -n "$new" ] || exit 3' >/dev/null 2>&1
case $? in
  0) log "Update requested" ;;
  3)
    log "Dropped an old update request"
    exit 0
    ;;
  *)
    log "Could not take the update request; stopping"
    exit 1
    ;;
esac

OLD="$(quick inspect -f '{{.Image}}' "$ID" 2>/dev/null)"
# The name Docker will start next, from .env. It differs from the running one if .env was edited since.
REF="$(quick compose config --images "$SERVICE" 2>/dev/null | head -n 1)"
step downloading
# Name the image in use, so Docker keeps it for going back.
if [ -z "$OLD" ] || [ -z "$REF" ] || ! quick tag "$OLD" "$KEEP" >>"$LOG" 2>&1; then
  log "Could not keep the current version; not updating"
  step download_failed
  exit 1
fi
if ! limited 2400 docker compose pull -q >>"$LOG" 2>&1; then
  quick rmi "$KEEP" >/dev/null 2>&1
  step download_failed
  exit 1
fi

step restarting
echo "new 0 $REF" >"$MARKER"
finish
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
  forget_updater || return 1
  # Removing an earlier copy finishes in the background, so the first tries can fail.
  tries=0
  until launchctl bootstrap "$domain" "$plist" >/dev/null 2>&1; do
    tries=$((tries + 1))
    [ "$tries" -lt 5 ] || return 1
    sleep 1
  done
  # macOS can stop it from running (for example in the Documents folder), so wait for it to check in.
  tries=0
  while [ "$tries" -lt 30 ]; do
    [ ! -e "${full}/data/update-status/helper.json" ] || return 0
    tries=$((tries + 1))
    sleep 1
  done
  return 1
}

if [ "$UPDATER" -eq 1 ] && command -v launchctl >/dev/null 2>&1; then
  if install_updater; then
    printf 'Added the update helper, so you can update from the app. Your Mac may say a background item was added.\n'
  else
    remove_updater
    printf 'The update helper could not be added. The app works; to update it, use the Upgrade line below.\n' >&2
  fi
elif [ "$UPDATER" -eq 0 ] && command -v launchctl >/dev/null 2>&1; then
  remove_updater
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
