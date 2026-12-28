import { endPlayback } from './endPlayback'
import { inPlaybackTurn } from './playbackTurns'
import type { PlaybackState } from './types'
import type { MixWriter } from '../../tools/types'

/** Stops the playback (endPlayback), after what is being done to it now. */
export const stopPlayback = (writer: MixWriter): Promise<PlaybackState> =>
  inPlaybackTurn(() => endPlayback(writer))
