import { whyEmptyMix } from './whyEmptyMix'
import { isConsoleConnected } from '../../../broadcast/follow/isConsoleConnected'
import { MixingConflictError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'

/** Why Church Hub's mix has no sound for OBS now; null: it has. */
export function whyNotMix(): MixingConflictError | null {
  const empty = whyEmptyMix()
  if (empty) return empty
  if (!isConsoleConnected()) {
    return new MixingConflictError(
      'No mixer is connected: the broadcast mix has no sound to send.',
      text('obsSound.noMixer'),
    )
  }
  return null
}
