import { getPlayback } from './currentPlayback'
import type { PlaybackState } from './types'

/** What plays through the console now, for a page or an agent: null when nothing does. */
export function playbackNow(): PlaybackState | null {
  const state = getPlayback()
  return state && state.status !== 'stopped' ? state : null
}
