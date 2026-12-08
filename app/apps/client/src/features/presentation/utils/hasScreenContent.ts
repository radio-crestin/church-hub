import type { PresentationState } from '../types'

/**
 * Whether the projection holds something to show: a song, verse or other
 * item, or a program's slide. Hiding keeps it and only covers it, so Show
 * brings it back; without it there is nothing to hide or show.
 */
export function hasScreenContent(state: PresentationState | undefined) {
  return !!state?.temporaryContent || !!state?.currentSongSlideId
}
