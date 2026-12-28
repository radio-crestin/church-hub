import { getPlayback, setPlayback } from './currentPlayback'
import { endPlayback } from './endPlayback'
import { inPlaybackTurn } from './playbackTurns'
import type { PlaybackState } from './types'
import { onAudioEvent } from '../../audio/audioSidecarClient'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { emitRecordingLive } from '../live/recordingLive'
import { systemWriter } from '../recorder/systemWriter'

/**
 * Follows the playback in the audio process: its position to the pages on screen; one that ran out, or failed (a file,
 * the sound card, the process itself), stops, and its channels go back to their inputs.
 */
export function watchPlaybackEvents(): void {
  onAudioEvent((event) => {
    const state = getPlayback()
    if (!state || state.status === 'stopped') return
    if (event.event === 'process.exited') {
      stopEnded(state, 'The audio process went away')
      return
    }
    if (event.id !== state.id) return
    const positionMs = (Number(event.frame) / state.sampleRate) * 1000
    if (event.event === 'play.position') {
      state.positionMs = positionMs
      emitRecordingLive({
        kind: 'playback',
        recordingId: state.recordingId,
        positionMs,
        paused: state.status !== 'playing',
      })
      return
    }
    if (event.event !== 'play.ended') return
    if (event.error) {
      mixingLogger.warn('A playback stopped', { error: String(event.error) })
      stopEnded({ ...state, positionMs }, 'A playback stopped')
      return
    }
    // The next Play starts over.
    emitRecordingLive({
      kind: 'playback',
      recordingId: state.recordingId,
      positionMs: 0,
      paused: true,
      ended: true,
    })
    stopEnded({ ...state, positionMs }, `"${state.title}" played to its end`)
  })
}

/** Stops a playback that ended by itself, unless another one took its place while it waited for its turn. */
function stopEnded(state: PlaybackState, why: string): void {
  setPlayback({
    ...state,
    status: 'ended',
    updatedAt: new Date().toISOString(),
  })
  emitMixingEvent({ type: 'recordings' })
  inPlaybackTurn(async () => {
    const now = getPlayback()
    if (now?.id !== state.id || now.status === 'stopped') return
    await endPlayback(systemWriter(why))
  }).catch((error) =>
    mixingLogger.warn('A playback that ended could not be stopped', {
      error: String(error),
    }),
  )
}
