import { MixingInputError } from '../../console/mixingErrors'
import { monitorStatus } from '../routing/monitorStatus'

/** The mix's label and the USB channels it is on now; refused when it isn't on USB. */
export async function monitorChannels(
  mixKey: string,
): Promise<{ label: string; channels: number[] }> {
  const status = await monitorStatus()
  if (!status.mixes) {
    throw new MixingInputError(
      'Connect the console first (Settings › Devices).',
    )
  }
  if (mixKey === 'solo') {
    if (!status.solo) {
      throw new MixingInputError(
        'This console has no solo loop: set it in Settings › Devices.',
      )
    }
    if (status.solo.problem) throw new MixingInputError(status.solo.problem)
    return { label: status.solo.label, channels: status.solo.usbChannels }
  }
  const mix = status.mixes.find((m) => m.mixKey === mixKey)
  if (!mix) throw new MixingInputError(`No mix ${mixKey} on this console.`)
  if (mix.usbChannels.length === 0) {
    throw new MixingInputError(
      `${mix.label} isn't on USB: route it first (Route to USB).`,
    )
  }
  return { label: mix.label, channels: mix.usbChannels }
}
