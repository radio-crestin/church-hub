import { MixingInputError } from '../../console/mixingErrors'
import type { Speaker } from '../../rooms/types'
import { requireConsole } from '../requireConsole'

/**
 * Refuses, before anything plays, a measurement of speakers on the console
 * without the channel that plays the stimulus, or (X32: the card routing is
 * the user's) without the computer output that channel is routed from.
 */
export function requireStimulus(
  speakers: Speaker[],
  stimulus: { channel?: number; playbackChannel?: number },
): void {
  const onConsole = speakers.filter(
    (s) => s.output && s.output.kind !== 'usb-interface',
  )
  const [first] = onConsole
  if (!first) return
  if (stimulus.channel === undefined) {
    throw new MixingInputError(
      `${onConsole.map((s) => s.name).join(', ')} play from the console: give stimulus.channel, a free channel that plays the computer's test signal (X Air: it plays a USB return; X32: a channel routed from the card)`,
    )
  }
  const { kind } = requireConsole(first.output?.deviceId)
  if (kind !== 'xair' && stimulus.playbackChannel === undefined) {
    throw new MixingInputError(
      `Give stimulus.playbackChannel: the computer output (card channel) that channel ${stimulus.channel} is routed from on this console`,
    )
  }
}
