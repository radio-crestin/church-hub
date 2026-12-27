#!/usr/bin/env bash
# A private Linux desktop for trying the app: two pretend screens, a pretend sound card and microphone, its
# own home folder and keyring. Nothing of it shows or sounds on the computer, and each checkout has its own,
# so several agents work side by side (docs/linux-desk.md).
#   desk.sh start [x11|gnome] [WxH]    start it (x11: light, the default; gnome: Wayland with its portals)
#   desk.sh run <command…>             run a command in it
#   desk.sh shot <file.png>            a picture of both screens
#   desk.sh click <x> <y> | key <F5, ctrl+shift+n…> | type <text>
#   desk.sh film <seconds> <file.mp4>  a film of both screens (x11)
#   desk.sh stop                       end it and everything in it
# DESK names another one: DESK=second desk.sh start
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
state=${TMPDIR:-/tmp}/desk-${DESK:-$(basename "$(git -C "$here" rev-parse --show-toplevel)")}
fail() { echo "desk: $*" >&2; exit 1; }
# Its own process, never another one that got the same number later.
running() { [ -f "$state/pid" ] && grep -qs desk-session.sh "/proc/$(cat "$state/pid")/cmdline"; }

# What a program in the desk sees instead of the person's own session: a new user's home and no screen but ours.
enter() {
  export HOME=$state/home XDG_RUNTIME_DIR=$state/run NO_AT_BRIDGE=1
  # An AppImage mounts itself, which an agent's session may not: it unpacks itself instead.
  export APPIMAGE_EXTRACT_AND_RUN=1
  unset XDG_CONFIG_HOME XDG_DATA_HOME XDG_STATE_HOME XDG_CACHE_HOME DISPLAY WAYLAND_DISPLAY XAUTHORITY PULSE_SERVER
  # shellcheck source=/dev/null
  [ ! -f "$state/env" ] || . "$state/env"
}

start() {
  local kind=${1:-x11} size=${2:-1920x1080}
  [[ $kind =~ ^(x11|gnome)$ && $size =~ ^[0-9]+x[0-9]+$ ]] || fail "start [x11|gnome] [WxH]"
  ! running || fail "already running; stop it first: desk.sh stop"
  clear_runtime
  mkdir -p "$state"/{log,home}
  mkdir -m 700 "$state/run"
  enter
  setsid dbus-run-session -- bash "$here/desk-session.sh" "$state" "$kind" "$size" \
    >"$state/log/session.log" 2>&1 </dev/null &
  echo $! >"$state/pid"
  for _ in $(seq 150); do
    if [ -f "$state/ready" ]; then echo "desk ready ($kind, two screens of $size); logs in $state/log"; return; fi
    running || break
    sleep 0.1
  done
  tail -n 5 "$state"/log/*.log >&2
  stop
  fail "it did not start"
}

stop() {
  running || return 0
  local pid; pid=$(cat "$state/pid")
  kill -- "-$pid" 2>/dev/null || true
  for _ in $(seq 50); do kill -0 -- "-$pid" 2>/dev/null || break; sleep 0.1; done
  kill -9 -- "-$pid" 2>/dev/null || true
  clear_runtime
}

# The document portal mounts a folder in there: let go of it first, and never delete through it.
clear_runtime() {
  fusermount3 -uqz "$state/run/doc" 2>/dev/null || true
  rm -rf --one-file-system "$state/run" "$state/pid" "$state/ready" "$state/env"
}

# One thing a person at the desk does. GNOME takes it only from its own shell (gnome-hands.js).
hand() {
  enter
  if [ -n "${WAYLAND_DISPLAY:-}" ]; then
    local answer
    answer=$(gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
      --method org.gnome.Shell.Eval "$1 $2")
    [[ $answer == "(true"* ]] || fail "$answer"
    return
  fi
  case $1 in
    shot) grab -i "$DISPLAY" -frames:v 1 "$2" ;;
    click) xdotool mousemove ${2/ */} ${2/* /} sleep 0.1 click 1 sleep 0.2 ;;
    key) xdotool key "$2" ;;
    type) xdotool type "$2" ;;
  esac
}

# ffmpeg reads the X screen, which holds both pretend screens side by side.
grab() { enter; [ -z "${WAYLAND_DISPLAY:-}" ] || fail "films work in an x11 desk"; exec ffmpeg -v error -y -f x11grab "$@"; }

command=${1:-}; [ $# = 0 ] || shift
case $command in
  start) start "$@" ;;
  stop) stop ;;
  run | shot | click | key | type | film)
    running || fail "not running; start it first: desk.sh start"
    case $command in
      run) [ $# -gt 0 ] || fail "run <command…>"; enter; exec "$@" ;;
      shot) [ $# = 1 ] || fail "shot <file.png>"; hand shot "$(realpath "$1")" ;;
      click) [ $# = 2 ] || fail "click <x> <y>"; hand click "$1 $2" ;;
      key) [ $# = 1 ] || fail "key <F5, ctrl+shift+n…>"; hand key "$1" ;;
      type) [ $# = 1 ] || fail "type <text>"; hand type "$1" ;;
      film) [ $# = 2 ] || fail "film <seconds> <file.mp4>"; enter; grab -framerate 30 -i "${DISPLAY:-}" -t "$1" -pix_fmt yuv420p "$2" ;;
    esac ;;
  *) sed -n '2,12s/^# \{0,1\}//p' "$0"; exit 1 ;;
esac
