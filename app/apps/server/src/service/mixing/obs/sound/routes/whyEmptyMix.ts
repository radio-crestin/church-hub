import { readBroadcast } from '../../../broadcast/store/readBroadcast'
import { MixingConflictError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'

/** Why OBS would play silence with Church Hub's mix: it has no channels; null: it has some. */
export function whyEmptyMix(): MixingConflictError | null {
  if (readBroadcast().config.channels.length > 0) return null
  return new MixingConflictError(
    'The broadcast mix has no channels yet: OBS would play silence.',
    text('obsSound.emptyMix'),
  )
}
