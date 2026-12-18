import { readLinkedPairs } from './readLinkedPairs'
import { getPreacherChannel } from '../../changes/guard/preacherChannel'
import { consoleLayout } from '../../console/consoleLayout'
import { MixingInputError } from '../../console/mixingErrors'
import type { ConsoleKind } from '../../types'

/**
 * The stimulus channel must be one the measurement may take over: on this
 * console, not the measurement mic's, not the preacher's, and not linked
 * (every write would hit its partner too and the sweep would play twice).
 */
export async function checkStimulusChannel(
  kind: ConsoleKind,
  channel: number,
  micChannel: number | undefined,
): Promise<void> {
  const channels = consoleLayout(kind).counts.channel
  if (!Number.isInteger(channel) || channel < 1 || channel > channels) {
    throw new MixingInputError(
      `The stimulus channel must be 1-${channels} on this console`,
    )
  }
  if (channel === micChannel) {
    throw new MixingInputError(
      "The stimulus channel is the measurement mic's channel: pick another one",
    )
  }
  if (channel === getPreacherChannel()) {
    throw new MixingInputError(
      `Ch ${channel} is the preacher's channel: pick a free channel for the test signal`,
    )
  }
  const odd = channel % 2 === 1 ? channel : channel - 1
  if ((await readLinkedPairs(kind, 'ch', [odd])).has(odd)) {
    throw new MixingInputError(
      `Ch ${channel} is linked with Ch ${odd === channel ? channel + 1 : odd}: every change would hit both and the sweep would play twice. Pick an unlinked channel; the link is the user's and is not touched.`,
    )
  }
}
