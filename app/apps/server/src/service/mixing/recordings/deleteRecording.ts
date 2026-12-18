import { rmSync } from 'node:fs'

import { deleteRecordingRow } from './deleteRecordingRow'
import { getRecording } from './getRecording'
import { getPlayback } from './playback/currentPlayback'
import { recordingDir } from './recordingPaths'
import { MixingConflictError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'

/** Deletes a recording, its notes, analyses and timeline, and its folder (files an import used in place stay). */
export function deleteRecording(id: string): { deleted: string; name: string } {
  const recording = getRecording(id)
  if (recording.status === 'recording' || recording.status === 'importing') {
    throw new MixingConflictError(
      `Stop the ${recording.status === 'recording' ? 'recording' : 'import'} before deleting it.`,
    )
  }
  const playing = getPlayback()
  if (playing && playing.status !== 'stopped' && playing.recordingId === id) {
    throw new MixingConflictError(
      'It is playing: stop it first (playback_stop).',
    )
  }
  deleteRecordingRow(id)
  rmSync(recordingDir(id), { recursive: true, force: true })
  emitMixingEvent({ type: 'recordings' })
  return { deleted: id, name: recording.name }
}
