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
 * A device is opened by its alternative name (`video=@device_…`), unique
 * even for two cameras of one model; by its name when it has none.
 */
export function parseDshowDevices(output: string): CaptureDevices {
  const devices: CaptureDevices = { video: [], audio: [] }
  let last: { id: string; name: string }[] = []
  for (const line of output.split(/\r?\n/)) {
    const alternative = line.match(/\] {2,}Alternative name "(.+)"\s*$/)?.[1]
    if (alternative) {
      for (const device of last) device.id = alternative
      continue
    }
    const device = line.match(/\] "(.+)" \(([^)]*)\)\s*$/)
    if (!device) continue
    const [, name = '', types = ''] = device
    last = []
    for (const kind of ['video', 'audio'] as const) {
      if (!types.split(/,\s*/).includes(kind)) continue
      const entry = { id: name, name }
      devices[kind].push(entry)
      last.push(entry)
    }
  }
  return devices
}
