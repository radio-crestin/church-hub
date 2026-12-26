import { MonitorRefusal } from './monitorRefusal'
import { monitorStatus } from '../routing/monitorStatus'

/** The mix's label and the USB channels it is on now; refused (with its code) when it can't be heard. */
export async function monitorChannels(
  mixKey: string,
): Promise<{ label: string; channels: number[] }> {
  const status = await monitorStatus()
  if (!status.mixes) {
    throw new MonitorRefusal(
      'noConsole',
      'Connect the console first (Settings › Mixing › Devices).',
    )
  }
  if (mixKey === 'solo') {
    if (!status.solo) {
      throw new MonitorRefusal(
        'noSoloLoop',
        'This console has no solo loop: set it in Settings › Mixing › Devices.',
      )
    }
    if (status.solo.problem) {
      throw new MonitorRefusal(
        'soloNotOnUsb',
        'A solo loop channel reaches no USB send: route it to one to hear the solo.',
      )
    }
    return { label: status.solo.label, channels: status.solo.usbChannels }
  }
  const mix = status.mixes.find((m) => m.mixKey === mixKey)
  if (!mix)
    throw new MonitorRefusal('noMix', `No mix ${mixKey} on this console.`)
  if (mix.usbChannels.length === 0) {
    throw new MonitorRefusal(
      'notOnUsb',
      `${mix.label} isn't on USB: route it first (Route to USB).`,
    )
  }
  return { label: mix.label, channels: mix.usbChannels }
}
