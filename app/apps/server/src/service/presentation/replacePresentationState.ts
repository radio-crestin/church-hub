import { getPresentationState } from './presentation-state'
import type { PresentationState } from './types'
import { withPresentationTemplate } from './withPresentationTemplate'
import { withTopicTemplates } from './withTopicTemplates'
import { getDatabase } from '../../db'
import { presentationState } from '../../db/schema'

/** A whole presentation state, as another device shows it (live sync). */
export type ReplacedPresentationState = Omit<PresentationState, 'updatedAt'>

/**
 * Shows what another device of the church presents (service/live-sync): the
 * whole row at once, drawn with this device's own templates. Nothing counts
 * as presented here: no song count, no presentation step started, since the
 * device that presented it did that.
 */
export function replacePresentationState(
  state: ReplacedPresentationState,
): PresentationState {
  const temporaryContent = withTopicTemplates(
    withPresentationTemplate(state.temporaryContent),
  )
  const row = {
    isPresenting: state.isPresenting,
    isHidden: state.isHidden,
    currentSongSlideId: state.currentSongSlideId,
    lastSongSlideId: state.lastSongSlideId,
    temporaryContent: temporaryContent
      ? JSON.stringify(temporaryContent)
      : null,
    slideHighlights: state.slideHighlights.length
      ? JSON.stringify(state.slideHighlights)
      : null,
    updatedAt: Math.max(Date.now(), getPresentationState().updatedAt + 1),
  }
  getDatabase()
    .insert(presentationState)
    .values({ id: 1, ...row })
    .onConflictDoUpdate({ target: presentationState.id, set: row })
    .run()
  return getPresentationState()
}
