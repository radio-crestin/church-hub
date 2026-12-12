import type { CaptureDevices } from '../types'

/**
 * The cameras and microphones in Windows DirectShow's list
 * (`ffmpeg -f dshow -list_devices true -i dummy`, on stderr):
 *
 *   [dshow @ 0000…] "Integrated Camera" (video)
 *   [dshow @ 0000…]   Alternative name "@device_pnp_\\?\usb#vid_04f2…"
 *   [dshow @ 0000…] "Microphone Array (Realtek(R) Audio)" (audio)
 *   [dshow @ 0000…] "USB Capture HDMI" (audio, video)
 *
 * A device is opened by its name (`video=<name>`, `audio=<name>`).
 */
export function parseDshowDevices(output: string): CaptureDevices {
  const devices: CaptureDevices = { video: [], audio: [] }
  for (const line of output.split(/\r?\n/)) {
    const device = line.match(/\] "(.+)" \(([^)]*)\)\s*$/)
    if (!device) continue
    const [, name = '', types = ''] = device
    for (const kind of ['video', 'audio'] as const) {
      if (types.split(/,\s*/).includes(kind)) {
        devices[kind].push({ id: name, name })
      }
    }
  }
  return devices
}
