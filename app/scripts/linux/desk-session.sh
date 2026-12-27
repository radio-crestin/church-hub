#!/usr/bin/env bash
# Runs inside the private D-Bus session desk.sh starts: the sound, the keyring and the screens.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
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
  playback.props = { node.name = desk-microphone node.description = \"Desk microphone\" media.class = Audio/Source priority.session = 3000 }
} } ]" >"$HOME/.config/pipewire/pipewire.conf.d/desk.conf"
echo "wireplumber.profiles = { main = { hardware.audio = disabled hardware.bluetooth = disabled } }" \
  >"$HOME/.config/wireplumber/wireplumber.conf.d/desk.conf"
background pipewire pipewire
wait_for "$XDG_RUNTIME_DIR/pipewire-0"
background wireplumber wireplumber
background pipewire-pulse pipewire-pulse

if [ "$kind" = x11 ]; then
  # Xorg with its driver for pretend screens: Xvfb has a single output, and GTK counts outputs.
  cat >"$state/xorg.conf" <<CONF
Section "ServerFlags"
  Option "AutoAddDevices" "false"
EndSection
Section "Device"
  Identifier "desk"
  Driver "dummy"
  VideoRam $((2 * width * height * 4 / 1024 + 1024))
EndSection
Section "Screen"
  Identifier "desk"
  Device "desk"
  DefaultDepth 24
EndSection
CONF
  mkfifo "$XDG_RUNTIME_DIR/display"
  background xorg /usr/lib/xorg/Xorg -displayfd 3 -config "$state/xorg.conf" -logfile "$state/log/xorg-server.log" \
    -noreset -novtswitch -nolisten tcp 3<>"$XDG_RUNTIME_DIR/display"
  read -r -t 10 number <"$XDG_RUNTIME_DIR/display"
  export DISPLAY=:$number XDG_SESSION_TYPE=x11
  # The driver takes any timing; this one says 60 Hz.
  xrandr --newmode desk "$(((width + 24) * (height + 3) * 60 / 1000000))" \
    "$width" $((width + 8)) $((width + 16)) $((width + 24)) "$height" $((height + 1)) $((height + 2)) $((height + 3))
  for output in DUMMY0 DUMMY1; do xrandr --addmode $output desk; done
  xrandr --output DUMMY0 --mode desk --pos 0x0 --primary --output DUMMY1 --mode desk --pos "${width}x0"
  # Asked to look again: until then the driver says the second one isn't connected, and GTK skips it.
  xrandr >/dev/null
  # No bar, and no wallpaper, which it would ask for in a window.
  mkdir -p "$HOME/.fluxbox"
  echo 'background: unset' >"$HOME/.fluxbox/overlay"
  printf 'session.%s\n' 'styleOverlay: ~/.fluxbox/overlay' 'screen0.toolbar.visible: false' >"$HOME/.fluxbox/init"
  # Its own keys would reach the app's shortcuts first; one of them ends the window in front.
  printf '%s\n' 'OnTitlebar Mouse1 :MacroCmd {Focus} {Raise}' 'OnTitlebar Move1 :StartMoving' \
    'OnRightGrip Move1 :StartResizing bottomright' 'Mod1 F4 :Close' >"$HOME/.fluxbox/keys"
  # With ș and ț, which xdotool loses on a keyboard that lacks them; without the console-switch keys, or
  # it types Alt+F5 for F5.
  setxkbmap -layout us,ro -option '' -option srvrkeys:none
  background fluxbox fluxbox
else
  export WAYLAND_DISPLAY=desk XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=ubuntu:GNOME
  # Before the shell starts: the first program to ask the portal starts it, and it reads them once.
  dbus-update-activation-environment WAYLAND_DISPLAY XDG_SESSION_TYPE XDG_CURRENT_DESKTOP
  # Unsafe until gnome-hands.js is in it, which puts GNOME's checks back on.
  background gnome-shell gnome-shell --unsafe-mode --headless --wayland-display desk \
    --virtual-monitor "$size" --virtual-monitor "$size"
  wait_for "$XDG_RUNTIME_DIR/desk"
  # Its X display, for what runs through Xwayland, as in a person's own session.
  DISPLAY=$(sed -n 's/.*Using public X11 display \(:[0-9]*\),.*/\1/p' "$state/log/gnome-shell.log")
  XAUTHORITY=$(echo "$XDG_RUNTIME_DIR"/.mutter-Xwaylandauth.*)
  export DISPLAY XAUTHORITY
  for _ in $(seq 100); do
    order=$(gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
      --method org.gnome.Shell.Eval "$(cat "$here/gnome-hands.js")" 2>&1) && [[ $order == "(true"* ]] && break
    sleep 0.05
  done
  echo "gnome-hands: $order"
fi

# The keyring, open: the app keeps its keys in it, and nobody is here to type a password.
printf desk | gnome-keyring-daemon --unlock --components=secrets >"$state/log/keyring.log" 2>&1 || true

names="DBUS_SESSION_BUS_ADDRESS DISPLAY XAUTHORITY WAYLAND_DISPLAY XDG_SESSION_TYPE XDG_CURRENT_DESKTOP"
for name in $names; do [ -z "${!name:-}" ] || printf 'export %s=%q\n' "$name" "${!name}"; done >"$state/env"
# shellcheck disable=SC2086
dbus-update-activation-environment $(for name in $names; do [ -z "${!name:-}" ] || echo "$name"; done)
touch "$state/ready"
wait
