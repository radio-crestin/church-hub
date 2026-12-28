import { getPlayback, setPlayback } from './currentPlayback'
import { PLAYBACK_OWNER } from './playbackOwner'
import type { PlaybackState } from './types'
import { audioRequest } from '../../audio/audioSidecarClient'
import { MixingConflictError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { listPendingRestores } from '../../routing/listPendingRestores'
import { releaseRouting } from '../../routing/releaseRouting'
import { restoreRouting } from '../../routing/restoreRouting'
import type { MixWriter } from '../../tools/types'

/**
 * Stops the playback and switches its channels back to their inputs, also when the audio process can't stop it (it
 * went away): the channels must never stay on USB. Within a turn (inPlaybackTurn).
 */
export async function endPlayback(writer: MixWriter): Promise<PlaybackState> {
  const state = getPlayback()
  if (!state || state.status === 'stopped') {
    throw new MixingConflictError('Nothing is playing through the console.')
  }
  if (state.status !== 'ended') {
    try {
      const { positionFrame } = await audioRequest<{ positionFrame: number }>(
        'play.stop',
        { id: state.id },
      )
      state.positionMs = (positionFrame / state.sampleRate) * 1000
    } catch (error) {
      mixingLogger.warn('The audio process did not stop the playback', {
        error: String(error),
      })
    }
  }
  const stopped: PlaybackState = {
    ...state,
    status: 'stopped',
    updatedAt: new Date().toISOString(),
  }
  const switched = listPendingRestores().some(
    (p) => p.owner === PLAYBACK_OWNER.kind && p.ownerId === PLAYBACK_OWNER.id,
  )
  if (switched) {
    try {
      const result = await restoreRouting(writer, PLAYBACK_OWNER)
      if (!result.complete) {
        stopped.restoreError = text('restore.incomplete')
      }
    } catch (error) {
      mixingLogger.warn(
        'The channels a playback switched could not be put back',
        { error: String(error) },
      )
      stopped.restoreError = text('restore.failed', {
        detail: rawText(String(error)),
      })
    }
  }
  releaseRouting(PLAYBACK_OWNER)
  setPlayback(stopped)
  emitMixingEvent({ type: 'recordings' })
  return stopped
}
