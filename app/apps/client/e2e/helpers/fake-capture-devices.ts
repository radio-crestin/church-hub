import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { TEST_FFMPEG } from './test-ffmpeg'

/**
 * How a stand-in device answers:
 * - `free`: it works (FFmpeg's test pattern, its test tone);
 * - `own-size`: it works, but not at a size it's asked for;
 * - `slow`: it works, 11 s after it's opened;
 * - `busy`, `denied`, `broken`: it doesn't open, in V4L2's own words;
 * - `silent`: it opens alone and never sends anything;
 * - `gone`: it isn't in the device list, and doesn't open.
 */
export type DeviceState =
  | 'free'
  | 'own-size'
  | 'slow'
  | 'busy'
  | 'denied'
  | 'broken'
  | 'silent'
  | 'gone'

export const FAKE_CAMERA = { id: '/dev/video7', name: 'Cam Link 4K' }
export const FAKE_MICROPHONE = { id: 'alsa_input.usb-desk', name: 'Desk mic' }

const SCRIPT = `#!/bin/bash
# Stands in for the server's FFmpeg on Linux: the real one, with a camera and a microphone that aren't there.
here="$(dirname "$0")"
state() { cat "$here/$1"; }
fail() { echo "[in#0 @ 0x1] $1" >&2; echo "[in#0 @ 0x1] [error] Error opening input: Input/output error" >&2; echo "[error] Error opening input files: Input/output error" >&2; exit 251; }

if [[ "$*" == *"-sources v4l2"* ]]; then
  echo "Auto-detected sources for video4linux2,v4l2:"
  [[ $(state camera) == gone ]] || echo "  ${FAKE_CAMERA.id} [${FAKE_CAMERA.name}] (video)"
  exit 0
fi
if [[ "$*" == *"-sources pulse"* ]]; then
  echo "Auto-detected sources for pulse:"
  [[ $(state microphone) == gone ]] || echo "* ${FAKE_MICROPHONE.id} [${FAKE_MICROPHONE.name}] (audio)"
  exit 0
fi

args=()
sized=
capturing=
open() { # which device, what plays it
  capturing=1
  case "$(state "$1")" in
    busy) fail "[error] ioctl(VIDIOC_STREAMON): Device or resource busy" ;;
    denied) fail "[error] Cannot open video device: Permission denied" ;;
    broken) fail "[error] ioctl(VIDIOC_G_INPUT): Protocol error" ;;
    gone) fail "[error] Cannot open video device: No such file or directory" ;;
    own-size) [[ -z "$sized" ]] || fail "[error] Could not set video options" ;;
    slow) sleep 11 ;;
    silent) [[ "$all" == *"-frames:"* ]] && exec sleep 60; fail "[error] Input/output error" ;;
  esac
  args+=(-re -f lavfi -i "$2")
}
all="$*"
while (( $# )); do
  case "$1 $2" in
    "-framerate "*) shift 2 ;;
    "-video_size "*) sized=1; shift 2 ;;
    "-f v4l2") open camera "testsrc2=size=640x360:rate=30"; shift 4 ;;
    "-f pulse") open microphone "sine=frequency=440"; shift 4 ;;
    *) args+=("$1"); shift ;;
  esac
done
[[ -z "$capturing" ]] || echo $$ > "$here/pid"
exec "${TEST_FFMPEG}" "\${args[@]}"
`

/**
 * A camera and a microphone for a second server on Linux, made in `folder`:
 * give it `env`, then `set` what each does now.
 */
export function fakeCaptureDevices(folder: string) {
  const script = join(folder, 'ffmpeg-with-devices.sh')
  writeFileSync(script, SCRIPT)
  chmodSync(script, 0o755)
  const set = (states: { camera?: DeviceState; microphone?: DeviceState }) => {
    for (const [device, state] of Object.entries(states))
      writeFileSync(join(folder, device), state)
  }
  set({ camera: 'free', microphone: 'free' })
  return {
    env: { CHURCH_HUB_TEST_FFMPEG: script },
    set,
    /** Ends the FFmpeg that captures now, as a camera pulled out does. */
    endCapture: () => {
      const pid = join(folder, 'pid')
      if (existsSync(pid)) process.kill(Number(readFileSync(pid, 'utf8')))
    },
  }
}
