import { startedCountdown } from './startedCountdown'
import type { CountdownConfig } from './types'
import { updatePresentationState } from '../presentation/presentation-state'
import type {
  PresentationState,
  TemporaryAnnouncementContent,
} from '../presentation/types'

/**
 * Puts a countdown up as a slide of its own: an announcement slide without
 * words, so it has the church's own announcement design and background.
 */
export function presentCountdownSlide({
  config,
  itemId = null,
  ...step
}: Omit<TemporaryAnnouncementContent, 'content'> & {
  config: CountdownConfig
  itemId?: number | null
}): PresentationState {
  return updatePresentationState({
    temporaryContent: {
      type: 'announcement',
      data: { content: '', ...step },
      countdown: startedCountdown(config, itemId),
    },
    currentSongSlideId: null,
    isHidden: false,
    isPresenting: true,
  })
}
