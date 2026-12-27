#!/usr/bin/env bash
# Runs inside the private D-Bus session desk.sh starts: the sound, the keyring and the screens.
set -euo pipefail
state=$1 kind=$2 size=$3
width=${size%x*} height=${size#*x}
background() { "${@:2}" >"$state/log/$1.log" 2>&1 & }
wait_for() { for _ in $(seq 100); do [ -e "$1" ] && return; sleep 0.1; done; echo "no $1" >&2; exit 1; }
trap 'kill $(jobs -p) 2>/dev/null; wait' EXIT

# A pretend sound card and microphone, and never a real one. The app hears on "Desk microphone" what plays
# into desk-voice: desk.sh run pw-play --target desk-voice speech.wav
mkdir -p "$HOME/.config"/{pipewire/pipewire.conf.d,wireplumber/wireplumber.conf.d}
sink() {
  echo "{ factory = adapter args = { factory.name = support.null-audio-sink media.class = Audio/Sink
    node.name = $1 node.description = \"$2\" priority.session = $3 audio.position = [ FL FR ] } }"
}
echo "context.objects = [ $(sink desk-speakers 'Desk speakers' 2000) $(sink desk-voice 'Desk voice' 100) ]
context.modules = [ { name = libpipewire-module-loopback args = {
  audio.position = [ FL FR ]
  capture.props = { node.name = desk-voice-heard target.object = desk-voice stream.capture.sink = true node.passive = true }
  playback.props = { node.name = desk-microphone node.description = \"Desk microphone\" media.class = Audio/Source }
} } ]" >"$HOME/.config/pipewire/pipewire.conf.d/desk.conf"
echo "wireplumber.profiles = { main = { hardware.audio = disabled hardware.bluetooth = disabled } }" \
  >"$HOME/.config/wireplumber/wireplumber.conf.d/desk.conf"
background pipewire pipewire
wait_for "$XDG_RUNTIME_DIR/pipewire-0"
background wireplumber wireplumber
background pipewire-pulse pipewire-pulse

if [ "$kind" = x11 ]; then
  # One X screen split into two monitors, as GTK and the app see them.
  mkfifo "$XDG_RUNTIME_DIR/display"
  background xvfb Xvfb -displayfd 3 -screen 0 "$((2 * width))x${height}x24" -nolisten tcp 3<>"$XDG_RUNTIME_DIR/display"
  read -r -t 10 number <"$XDG_RUNTIME_DIR/display"
  export DISPLAY=:$number XDG_SESSION_TYPE=x11
  xrandr --setmonitor Operator "$width/508x$height/286+0+0" screen
  xrandr --setmonitor Projector "$width/508x$height/286+$width+0" none
  background fluxbox fluxbox
else
  export WAYLAND_DISPLAY=desk XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=ubuntu:GNOME
  background gnome-shell gnome-shell --headless --wayland-display desk \
    --virtual-monitor "$size" --virtual-monitor "$size"
  wait_for "$XDG_RUNTIME_DIR/desk"
fi

# The keyring, open: the app keeps its keys in it, and nobody is here to type a password.
printf desk | gnome-keyring-daemon --unlock --components=secrets >"$state/log/keyring.log" 2>&1 || true

names="DBUS_SESSION_BUS_ADDRESS DISPLAY WAYLAND_DISPLAY XDG_SESSION_TYPE XDG_CURRENT_DESKTOP"
for name in $names; do [ -z "${!name:-}" ] || printf 'export %s=%q\n' "$name" "${!name}"; done >"$state/env"
# shellcheck disable=SC2086
dbus-update-activation-environment $(for name in $names; do [ -z "${!name:-}" ] || echo "$name"; done)
touch "$state/ready"
wait
