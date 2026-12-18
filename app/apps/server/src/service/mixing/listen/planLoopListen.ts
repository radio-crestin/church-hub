import { pad2, xairTapIsSocket } from '@church-hub/mixer-osc'

import type { ConsoleSession } from '../console/consoleSession'
import { MixingInputError } from '../console/mixingErrors'
import { readRouting } from '../routing/readRouting'
import { readSoloLoopStatus } from '../soloLoop/readSoloLoopStatus'
import { soloLoopChannels } from '../soloLoop/soloLoopChannels'
import { soloLoopLabel } from '../soloLoop/soloLoopLabel'
import { soloLoopUsbSends } from '../soloLoop/soloLoopUsbSends'
import type { SoloLoop } from '../soloLoop/types'

export interface LoopListenPlan {
  /** The USB sends (X32: card outputs) carrying the loop, in order. */
  usbSends: number[]
  notes: string[]
}

/**
 * Everything that must hold before Listen records the loop, checked before
 * any switch moves: a loop set and safe, a USB send carrying it at a tap that
 * isn't silent while the loop channels are muted. Throws MixingInputError
 * with what to do.
 */
export async function planLoopListen(
  session: ConsoleSession,
  loop: SoloLoop | undefined,
): Promise<LoopListenPlan> {
  const channels = soloLoopChannels(loop)
  if (channels.length === 0) {
    throw new MixingInputError(
      'This console has no solo loop: cable its Phones output into two of its inputs, then set them with device_update soloLoop. Without it nothing on the computer hears the solo bus.',
    )
  }
  const status = await readSoloLoopStatus()
  const dangers = status.problems.filter((p) => p.severity === 'danger')
  if (dangers.length > 0) {
    throw new MixingInputError(
      `The solo loop isn't safe to use: ${dangers.map((p) => p.what).join(' ')} Fix it first.`,
    )
  }
  const routing = await readRouting(session)
  const usbSends = soloLoopUsbSends(routing, loop)
  const label = soloLoopLabel(loop)
  if (usbSends.length === 0) {
    throw new MixingInputError(
      `No USB send carries ${label}: the computer can't hear the loop. Point a free USB send at ${channels.map((c) => `Ch ${c}`).join(' and ')} (usb_routing_get shows what each carries), then listen again.`,
    )
  }
  const notes: string[] = []
  for (const usb of usbSends) {
    const tap = String(routing.values[`/routing/usb/${pad2(usb)}/pos`] ?? '')
    if (tap.endsWith('+M')) {
      throw new MixingInputError(
        `USB ${usb} carries ${label} at tap ${tap}: a "+M" tap is silent while the channel is muted, and the loop channels stay muted. Set that send's tap to IN (or AIN) and listen again.`,
      )
    }
    if (tap && xairTapIsSocket(tap)) {
      notes.push(
        `USB ${usb} takes the socket itself (tap ${tap}): the loop before the channel's patch.`,
      )
    }
  }
  if (usbSends.length < channels.length) {
    notes.push(
      `Only ${usbSends.length} of the loop's ${channels.length} channels reach the computer: the listen is mono.`,
    )
  }
  for (const p of status.problems) notes.push(p.what)
  return { usbSends: usbSends.slice(0, 2), notes }
}
