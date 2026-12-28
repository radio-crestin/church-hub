import { getPlayback } from './currentPlayback'
import type { PlaybackState } from './types'
import { MixingConflictError } from '../../console/mixingErrors'

/** The playback running now, or a conflict saying nothing plays. */
export function requirePlayback(): PlaybackState {
  const state = getPlayback()
  if (!state || state.status === 'stopped' || state.status === 'ended') {
    throw new MixingConflictError('Nothing is playing through the console.')
  }
  return state
}
