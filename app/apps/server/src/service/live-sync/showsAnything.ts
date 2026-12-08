import type { PresentationState } from '../presentation/types'

/**
 * Whether the screens show anything presented: a slide, or content kept
 * hidden. A new device starts with nothing on them, a browser clears a
 * slide older than a service (stopStalePresentation), and the PC clears
 * its screens as it starts: each stamped at that moment, but nothing
 * anyone presented.
 */
export function showsAnything(state: PresentationState): boolean {
  return (
    state.isPresenting ||
    state.temporaryContent !== null ||
    state.currentSongSlideId !== null
  )
}
