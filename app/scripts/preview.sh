#!/usr/bin/env bash
# This checkout's app on 127.0.0.1:$PORT, for people to try (Superfactory's preview pages). A new church of its
# own on made-up data: it touches no real data, sound card, mixer or cloud. Its data stays for the next start on
# the same port, and goes once nobody uses it.
#   PORT=20000 bash app/scripts/preview.sh
set -euo pipefail
: "${PORT:?the port to serve on}"
app=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
folders=${TMPDIR:-/tmp}/church-hub-preview-
data=$folders$PORT

# `exec` below keeps this process: its number says whether a preview still builds or runs.
mkdir -p "$data/bin"
echo $$ >"$data/pid"

# About 200 MB each: those of previews that ended. One with no number in it isn't this script's to delete.
is_used() { ps -p "$(cat "$1/pid")" >/dev/null || (exec 3<>"/dev/tcp/127.0.0.1/${1#"$folders"}") 2>/dev/null; }
for old in "$folders"[0-9]*; do
  [ "$old" != "$data" ] && [ -O "$old" ] && [ ! -L "$old" ] && [ -s "$old/pid" ] || continue
  is_used "$old" || rm -rf "$old"
done

(cd "$app/apps/client" && bun scripts/ensure-client-build.ts)

settings=(
  # The built app, as churches run it.
  NODE_ENV=production
  CLIENT_DIST_PATH=apps/client/dist
  # Everything it writes, exports or installs goes in its own folder; song sources aren't asked for news.
  DATABASE_PATH="$data/app.db"
  CHURCH_HUB_DATA_DIR="$data"
  CHURCH_HUB_STREAMS_DIR="$data/streams"
  CHURCH_HUB_USER_HOME="$data/home"
  CHURCH_HUB_HOSTFX_PLUGINS_DIR="$data/plugins"
  CHURCH_HUB_SONG_UPDATES_AT_START=false
  # Only this computer reaches it. Letting phones in would open the network: it opens $PORT + 8 here instead.
  CHURCH_HUB_LISTEN_HOST=127.0.0.1
  CHURCH_HUB_TEST_LAN_PORT=$((PORT + 8))
  # Nothing listens on port 9: no hub, no cloud sync, no phones from outside, no desktop app's music player.
  CHURCH_HUB_BACKEND_URL=http://127.0.0.1:9
  CHURCH_HUB_AUDIO_SERVER_PORT=9
  # No sound card or microphone of this computer (Linux's ALSA and sound server), and no real sound engine.
  CHURCH_HUB_TEST_FAKE_AUDIO=true
  CHURCH_HUB_TEST_CARDS="$data/sound-cards.json"
  ALSA_CONFIG_PATH="$app/apps/client/e2e/fixtures/alsa-no-devices.conf"
  PULSE_SERVER=unix:/no-sound-server
  # Neither the OBS nor the AI agents (claude, codex) installed on this computer are found: `bin` is empty.
  CHURCH_HUB_TEST_OBS_PROCESS=no-obs
  CHURCH_HUB_TEST_AGENT_BIN_DIR="$data/bin"
)
cd "$app"
exec env "${settings[@]}" bun run apps/server/src/index.ts
