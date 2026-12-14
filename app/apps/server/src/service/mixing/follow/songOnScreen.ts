import type { PresentationState } from '../../presentation/types'

/** The song the screens show, or null (nothing shown, hidden, or not a song). */
export function songOnScreen(state: PresentationState): number | null {
  if (!state.isPresenting || state.isHidden) return null
  const shown = state.temporaryContent
  return shown?.type === 'song' ? shown.data.songId : null
}
