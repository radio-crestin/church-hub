import { text } from '../../planText/planText'
import type { RoutingSnapshot } from '../../routing/types'
import { soloLoopChannels } from '../../soloLoop/soloLoopChannels'
import { soloLoopLabel } from '../../soloLoop/soloLoopLabel'
import { soloLoopUsbSends } from '../../soloLoop/soloLoopUsbSends'
import type { SoloLoop } from '../../soloLoop/types'
import type { SoloMix } from '../types'

/**
 * The solo as a mix: the console's solo loop reaches this computer on its
 * channels' USB sends, so whatever is soloed streams like a bus. Nothing to
 * route: the loop's sends are the user's cabling and stay as they are.
 */
export function soloMix(
  snapshot: RoutingSnapshot,
  loop: SoloLoop | undefined,
): SoloMix | undefined {
  const loopChannels = soloLoopChannels(loop)
  if (!loop || loopChannels.length === 0) return undefined
  const sends = loopChannels.map(
    (channel) =>
      soloLoopUsbSends(snapshot, { ...loop, channels: [channel] })[0],
  )
  const missing = loopChannels.filter((_, i) => sends[i] === undefined)
  return {
    mixKey: 'solo',
    label: `Solo (${soloLoopLabel(loop)})`,
    usbChannels: sends.filter((usb): usb is number => usb !== undefined),
    loopChannels,
    ...(missing.length > 0 && {
      problem: text('problem.soloNotOnUsb', {
        count: missing.length,
        channels:
          missing.length === 1
            ? text('label.ch', { n: missing[0] as number })
            : text('label.channels', { list: missing.join(', ') }),
      }),
    }),
  }
}
