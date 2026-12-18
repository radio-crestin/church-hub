import { rmSync } from 'node:fs'

import { deleteRecordingRow } from './deleteRecordingRow'
import { getRecording } from './getRecording'
import { runningImports } from './import/runningImports'
import { getPlayback } from './playback/currentPlayback'
import { recordingDir } from './recordingPaths'
import { MixingConflictError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'

/**
 * Deletes a recording, its notes, analyses and timeline, and its folder (files an import used in place stay).
 * Deleting one still importing cancels the import and waits for it to close its files (Windows can't remove an open
 * one), so nothing it writes after brings the folder or the row back.
 */
export async function deleteRecording(
  id: string,
): Promise<{ deleted: string; name: string }> {
  const recording = getRecording(id)
  if (recording.status === 'recording') {
    throw new MixingConflictError('Stop the recording before deleting it.')
  }
  const playing = getPlayback()
  if (playing && playing.status !== 'stopped' && playing.recordingId === id) {
    throw new MixingConflictError(
      'It is playing: stop it first (playback_stop).',
    )
  }
  const importing = runningImports.get(id)
  if (importing) {
    importing.abort.abort()
    await importing.done
  }
  rmSync(recordingDir(id), { recursive: true, force: true, maxRetries: 5 })
  deleteRecordingRow(id)
  emitMixingEvent({ type: 'recordings' })
  return { deleted: id, name: recording.name }
}
