import { getPlayback, setPlayback } from './currentPlayback'
import { stopPlayback } from './stopPlayback'
import { onAudioEvent } from '../../audio/audioSidecarClient'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { emitRecordingLive } from '../live/recordingLive'
import { systemWriter } from '../recorder/systemWriter'

/**
 * Follows the playback in the audio process: its position to the pages on screen; one that ran out stays paused at
 * its end with the channels on USB (`ended`); one that failed (a file, the sound card) stops and puts the routing back.
 */
export function watchPlaybackEvents(): void {
  onAudioEvent((event) => {
    const state = getPlayback()
    if (!state || state.status === 'stopped') return
    if (event.event === 'process.exited') {
      setPlayback({
        ...state,
        status: 'ended',
        updatedAt: new Date().toISOString(),
      })
      emitMixingEvent({ type: 'recordings' })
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
      setPlayback({ ...state, status: 'ended', positionMs })
      void stopPlayback(systemWriter('A playback stopped'))
      return
    }
    setPlayback({
      ...state,
      status: 'ended',
      positionMs,
      updatedAt: new Date().toISOString(),
    })
    emitMixingEvent({ type: 'recordings' })
  })
}
