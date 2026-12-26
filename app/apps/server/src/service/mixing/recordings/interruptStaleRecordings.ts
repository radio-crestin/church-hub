import { existsSync, statSync } from 'node:fs'

import { WAV_HEADER_BYTES } from './import/wavHeader'
import { listRecordings } from './listRecordings'
import { trackPath } from './recordingPaths'
import { upsertRecording } from './upsertRecording'
import { mixingLogger } from '../logger'
import { text } from '../planText/planText'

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
        ((bytes - WAV_HEADER_BYTES) / 3 / recording.sampleRate) * 1000,
      )
    }
    mixingLogger.info('A recording left running is interrupted', {
      id: recording.id,
    })
    upsertRecording({
      ...recording,
      status: 'interrupted',
      durationMs: Math.max(0, durationMs),
      error: text(
        recording.status === 'importing'
          ? 'recordingError.appStoppedImport'
          : 'recordingError.appStoppedRecording',
      ),
      pausedAt: null,
      updatedAt: new Date().toISOString(),
    })
  }
}
