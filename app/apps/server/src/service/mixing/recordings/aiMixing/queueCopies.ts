import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { importStatus } from './importStatus'
import { runCopy } from './runCopy'
import { toNewNotes } from './toNewNotes'
import { toNewRecording } from './toNewRecording'
import type { SourceRecording } from './types'
import { emitMixingEvent } from '../../mixingEvents'
import { runningImports } from '../import/runningImports'
import { recordingDir } from '../recordingPaths'
import type { Recording } from '../types'
import { upsertRecording } from '../upsertRecording'
import { upsertRecordingNote } from '../upsertRecordingNote'

/** The last copy queued, so one runs at a time: two would only make the disk jump between them. */
let last: Promise<unknown> = Promise.resolve()

const aborted = (signal: AbortSignal) =>
  new Promise<void>((resolve) =>
    signal.addEventListener('abort', () => resolve(), { once: true }),
  )

/** Lists the recordings at once, importing, and copies their sound one after another in the background. */
export function queueCopies(sources: SourceRecording[]): Recording[] {
  importStatus.add(
    sources.length,
    sources.reduce((sum, source) => sum + source.bytes, 0),
  )
  const recordings = sources.map((source) => {
    const recording = toNewRecording(source)
    mkdirSync(join(recordingDir(recording.id), 'tracks'), { recursive: true })
    upsertRecording(recording)
    for (const note of toNewNotes(source)) upsertRecordingNote(note)

    const abort = new AbortController()
    // One cancelled while it waits its turn is over at once.
    const turn = Promise.race([last, aborted(abort.signal)])
    const done = turn
      .then(() => runCopy(source, recording, abort.signal))
      .finally(() => runningImports.delete(recording.id))
    runningImports.set(recording.id, { abort, done })
    last = Promise.all([last, done])
    return recording
  })
  const queued = last
  queued.finally(() => {
    if (last !== queued) return
    importStatus.clear()
    emitMixingEvent({ type: 'recordings' })
  })
  emitMixingEvent({ type: 'recordings' })
  return recordings
}
