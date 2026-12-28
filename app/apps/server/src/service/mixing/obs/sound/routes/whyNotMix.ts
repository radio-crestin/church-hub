import { whyEmptyMix } from './whyEmptyMix'
import { mixCanRun } from '../../../broadcast/cards/mixCanRun'
import { readBroadcast } from '../../../broadcast/store/readBroadcast'
import { MixingConflictError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'

/** Why a virtual mixer (the one that plays, when not said) has no sound for OBS now; null: it has. */
export function whyNotMix(mixerId?: string): MixingConflictError | null {
  const empty = whyEmptyMix(mixerId)
  if (empty) return empty
  if (!mixCanRun(readBroadcast(mixerId).config)) {
    return new MixingConflictError(
      'No console is connected, and the virtual mixer takes all its sound from it: it has none to send.',
      text('obsSound.noMixer'),
    )
  }
  return null
}
