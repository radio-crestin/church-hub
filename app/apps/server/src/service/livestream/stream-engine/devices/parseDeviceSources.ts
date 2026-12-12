import type { CaptureDevice } from '../types'

/**
 * The devices in an `ffmpeg -sources <device>` list (Linux: v4l2 cameras,
 * PulseAudio sources), on stdout; `*` marks the default:
 *
 *   Auto-detected sources for video4linux2,v4l2:
 *     /dev/video0 [Integrated Camera: Integrated C] (video)
 *   Auto-detected sources for pulse:
 *   * alsa_input.pci-0000_00_1f.3.analog-stereo [Built-in Audio] (audio)
 *     alsa_output.pci-0000_00_1f.3.analog-stereo.monitor [Monitor of …] (audio)
 *
 * The default comes first. A sound card's monitor (what it plays) is no
 * microphone.
 */
export function parseDeviceSources(output: string): CaptureDevice[] {
  const found: (CaptureDevice & { isDefault: boolean })[] = []
  for (const line of output.split(/\r?\n/)) {
    const source = line.match(/^([* ]) (\S+) \[(.*)\](?: \([^)]*\))?\s*$/)
    if (!source) continue
    const [, mark, id = '', description = ''] = source
    if (id.endsWith('.monitor')) continue
    found.push({ id, name: description || id, isDefault: mark === '*' })
  }
  return found
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
    .map(({ id, name }) => ({ id, name }))
}
