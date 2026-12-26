import { copyFile } from 'node:fs/promises'
import { join } from 'node:path'

import { renderTracks } from './renderTracks'
import type { RenderTrack } from './types'
import { saveInBackground } from '../../../../db/writeTurns'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { recordingDir } from '../recordingPaths'
import type { ImportedFrom, Recording } from '../types'
import { upsertRecording } from '../upsertRecording'

/** How often progress is saved and shown. */
const PROGRESS_MS = 1000

/**
 * Writes an import's tracks (files copied as they are, the rest rendered) and marks the recording done, or
 * interrupted with the error. `signal` (deleting the recording) stops it between files and blocks, and FFmpeg
 * decoding; nothing more is saved then, and every file is closed when it returns.
 */
export async function runImport(
  recording: Recording,
  render: RenderTrack[],
  copies: Array<{ from: string; to: string }>,
  signal: AbortSignal,
): Promise<void> {
  const dir = recordingDir(recording.id)
  const gone = () => signal.aborted
  const imported = recording.imported as ImportedFrom
  const save = (changes: Partial<Recording>) =>
    saveInBackground(() => {
      // Deleted while it waited: it stays deleted.
      if (gone()) return
      upsertRecording({
        ...recording,
        ...changes,
        updatedAt: new Date().toISOString(),
      })
      emitMixingEvent({ type: 'recordings' })
    })
  let saved = Date.now()
  const progress = (done: number) => {
    if (Date.now() - saved < PROGRESS_MS || gone()) return
    saved = Date.now()
    void save({
      imported: { ...imported, progress: Math.round(done * 1000) / 1000 },
    })
  }
  try {
    const steps = copies.length + render.length
    for (const [i, c] of copies.entries()) {
      if (gone()) return
      await copyFile(c.from, c.to)
      progress(((i + 1) / steps) * (render.length ? 0.2 : 1))
    }
    if (render.length) {
      const before = copies.length ? 0.2 : 0
      await renderTracks(render, {
        sampleRate: recording.sampleRate,
        durationSec: recording.durationMs / 1000,
        tempDir: join(dir, '.decoding'),
        onProgress: (done) => progress(before + done * (1 - before)),
        signal,
      })
    }
    if (gone()) return
    await save({ status: 'done', imported: { ...imported, progress: 1 } })
    mixingLogger.info('Import done', {
      id: recording.id,
      tracks: recording.tracks.length,
    })
  } catch (error) {
    if (gone()) return
    mixingLogger.error('Import failed', {
      id: recording.id,
      error: String(error),
    })
    await save({
      status: 'interrupted',
      error: text('recordingError.importFailed', {
        detail: rawText((error as Error).message),
      }),
    })
  }
}
