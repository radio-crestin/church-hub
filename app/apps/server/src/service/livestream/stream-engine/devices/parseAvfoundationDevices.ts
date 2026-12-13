import type { CaptureDevices } from '../types'

/**
 * The cameras and microphones in macOS AVFoundation's list
 * (`ffmpeg -f avfoundation -list_devices true -i ""`, on stderr):
 *
 *   [AVFoundation indev @ 0x…] AVFoundation video devices:
 *   [AVFoundation indev @ 0x…] [0] FaceTime HD Camera  [uid:…]
 *   [AVFoundation indev @ 0x…] [1] Capture screen 0
 *   [AVFoundation indev @ 0x…] AVFoundation audio devices:
 *   [AVFoundation indev @ 0x…] [0] MacBook Pro Microphone  [uid:…]
 *
 * A device is opened by its unique id (`uid:…`), so two cameras of one
 * model and names with a ':' work; one without (a virtual camera) by its
 * place in the list (`index:N`). The screens are no cameras.
 */
export function parseAvfoundationDevices(output: string): CaptureDevices {
  const devices: CaptureDevices = { video: [], audio: [] }
  let kind: keyof CaptureDevices | null = null
  for (const line of output.split(/\r?\n/)) {
    const section = line.match(/AVFoundation (video|audio) devices:/)
    if (section) {
      kind = section[1] as keyof CaptureDevices
      continue
    }
    const device = line.match(/\] \[(\d+)\] (.+?)(?:\s+\[(uid:[^\]]*)\])?\s*$/)
    if (!kind || !device) continue
    const [, index = '', name = '', uid] = device
    if (kind === 'video' && /^Capture screen \d+$/.test(name)) continue
    devices[kind].push({ id: uid ?? `index:${index}`, name })
  }
  return devices
}
