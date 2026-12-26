import { isConsoleConnected } from '../../../broadcast/follow/isConsoleConnected'
import { readBroadcast } from '../../../broadcast/store/readBroadcast'
import { MixingConflictError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'

/** Why Church Hub's mix has no sound for OBS now; null: it has. */
export function whyNotMix(): MixingConflictError | null {
  if (readBroadcast().config.channels.length === 0) {
    return new MixingConflictError(
      'The broadcast mix has no channels yet: OBS would play silence.',
      text('obsSound.emptyMix'),
    )
  }
  if (!isConsoleConnected()) {
    return new MixingConflictError(
      'No mixer is connected: the broadcast mix has no sound to send.',
      text('obsSound.noMixer'),
    )
  }
  return null
}
