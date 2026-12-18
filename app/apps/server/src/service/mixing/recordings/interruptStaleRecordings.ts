import { existsSync, statSync } from 'node:fs'

import { listRecordings } from './listRecordings'
import { trackPath } from './recordingPaths'
import { upsertRecording } from './upsertRecording'
import { mixingLogger } from '../logger'

/** Bytes before the samples in the audio process's WAV (RF64-ready header); a ms off at most. */
const HEADER_BYTES = 80

/**
 * At start-up: a recording or import left running when the server stopped is interrupted. Its tracks keep what was
 * written (the audio process keeps their headers current every second); its length is read from the files.
 */
export function interruptStaleRecordings(): void {
  for (const recording of listRecordings()) {
    if (recording.status !== 'recording' && recording.status !== 'importing')
      continue
    let durationMs = recording.durationMs
    for (const track of recording.tracks) {
      const file = trackPath(recording, track)
      // A track never written: nothing came in before the stop.
      if (!existsSync(file)) continue
      const bytes = statSync(file).size
      durationMs = Math.max(
        durationMs,
        ((bytes - HEADER_BYTES) / 3 / recording.sampleRate) * 1000,
      )
    }
    mixingLogger.info('A recording left running is interrupted', {
      id: recording.id,
    })
    upsertRecording({
      ...recording,
      status: 'interrupted',
      durationMs: Math.max(0, durationMs),
      error:
        recording.status === 'importing'
          ? 'Church Hub stopped before the import finished: import it again.'
          : 'Church Hub stopped while recording: what was recorded until then is kept.',
      pausedAt: null,
      updatedAt: new Date().toISOString(),
    })
  }
}
