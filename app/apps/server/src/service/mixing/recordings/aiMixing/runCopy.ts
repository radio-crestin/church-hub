import { join } from 'node:path'

import { copySound } from './copySound'
import { importStatus } from './importStatus'
import type { SourceRecording } from './types'
import { whenFree } from './whenFree'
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
 * Copies one of AI Mixing's recordings into its folder here, track by track, then gives it the status it had there
 * (done, or interrupted), or interrupted with the error when its sound couldn't be copied: it can be brought again.
 * `signal` (deleting the recording) stops it at the next block; every file is closed when it returns.
 */
export async function runCopy(
  source: SourceRecording,
  recording: Recording,
  signal: AbortSignal,
): Promise<void> {
  const imported = recording.imported as ImportedFrom
  const save = (changes: Partial<Recording>) => {
    upsertRecording({
      ...recording,
      ...changes,
      updatedAt: new Date().toISOString(),
    })
    emitMixingEvent({ type: 'recordings' })
  }
  const beforeBlock = whenFree(signal)
  let copied = 0
  let saved = Date.now()
  const onBytes = (bytes: number) => {
    copied += bytes
    const status = importStatus.get()
    if (status) importStatus.update({ bytesDone: status.bytesDone + bytes })
    if (Date.now() - saved < PROGRESS_MS) return
    saved = Date.now()
    // 1 is said only once it is whole.
    const progress = Math.min(0.999, copied / source.bytes)
    save({ imported: { ...imported, progress } })
  }
  try {
    for (const [i, track] of source.tracks.entries()) {
      const to = join(
        recordingDir(recording.id),
        recording.tracks[i]?.file as string,
      )
      await copySound(track, to, { beforeBlock, onBytes, signal })
      if (signal.aborted) return
    }
    save({
      status: recording.error ? 'interrupted' : 'done',
      imported: { ...imported, progress: 1 },
    })
    mixingLogger.info('Brought from AI Mixing', {
      id: recording.id,
      tracks: recording.tracks.length,
    })
  } catch (error) {
    if (signal.aborted) return
    mixingLogger.error('Bringing from AI Mixing failed', {
      id: recording.id,
      error: String(error),
    })
    save({
      status: 'interrupted',
      error: text('recordingError.importFailed', {
        detail: rawText((error as Error).message),
      }),
    })
  } finally {
    const status = importStatus.get()
    if (status) {
      importStatus.update({
        done: status.done + 1,
        // What a cancelled or failed one didn't copy won't come.
        bytesDone: status.bytesDone + source.bytes - copied,
      })
    }
  }
}
