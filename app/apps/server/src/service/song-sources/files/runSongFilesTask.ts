import type { SongFilesResults, SongFilesTask } from './types'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'

/** A round builds one category or library after another in the same helper. */
const IDLE_MS = 10_000

/** Builds a church's song files in a helper: thousands of songs take seconds. */
export const runSongFilesTask = <T extends SongFilesTask>(task: T) =>
  runHeavyJob<SongFilesResults[T['type']]>('song-files', task, {
    keepMs: IDLE_MS,
  })
