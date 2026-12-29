import { readBroadcast } from '../../../broadcast/store/readBroadcast'
import { MixingConflictError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'

/** Why OBS would play silence with a virtual mixer (the one that plays, when not said): it has no channels; null: it has some. */
export function whyEmptyMix(mixerId?: string): MixingConflictError | null {
  if (readBroadcast(mixerId).config.channels.length > 0) return null
  return new MixingConflictError(
    'The virtual mixer has no channels yet: OBS would play silence.',
    text('obsSound.emptyMix'),
  )
}
