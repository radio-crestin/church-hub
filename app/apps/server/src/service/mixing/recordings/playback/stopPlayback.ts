import { getPlayback, setPlayback } from './currentPlayback'
import type { PlaybackState } from './types'
import { audioRequest } from '../../audio/audioSidecarClient'
import { MixingConflictError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { restoreRouting } from '../../routing/restoreRouting'
import type { MixWriter } from '../../tools/types'

/** Stops the playback and switches its channels back to their inputs. */
export async function stopPlayback(writer: MixWriter): Promise<PlaybackState> {
  const state = getPlayback()
  if (!state || state.status === 'stopped') {
    throw new MixingConflictError('Nothing is playing through the console.')
  }
  if (state.status !== 'ended') {
    const { positionFrame } = await audioRequest<{ positionFrame: number }>(
      'play.stop',
      { id: state.id },
    )
    state.positionMs = (positionFrame / state.sampleRate) * 1000
  }
  const stopped: PlaybackState = {
    ...state,
    status: 'stopped',
    updatedAt: new Date().toISOString(),
  }
  if (state.changes.length) {
    try {
      const result = await restoreRouting(writer)
      if (!result.complete) {
        stopped.restoreError =
          'Some channels could not be switched back (usb_routing_restore to retry).'
      }
    } catch (error) {
      mixingLogger.warn(
        'The channels a playback switched could not be put back',
        { error: String(error) },
      )
      stopped.restoreError = `The channels could not be switched back: ${String(error)} (usb_routing_restore to retry).`
    }
  }
  setPlayback(stopped)
  emitMixingEvent({ type: 'recordings' })
  return stopped
}
