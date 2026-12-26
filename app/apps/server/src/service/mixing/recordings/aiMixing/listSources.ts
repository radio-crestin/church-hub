import { resolve } from 'node:path'

import { ownRecordingFolders } from './ownRecordingFolders'
import { readSource } from './readSource'
import { recordingFoldersIn } from './recordingFoldersIn'
import type { SourceRecording } from './types'
import { mixingLogger } from '../../logger'

/** A recording whose folder can't be read at all doesn't hide the others. */
function readOrSkip(dir: string): SourceRecording[] {
  try {
    return [readSource(dir)]
  } catch (error) {
    mixingLogger.error("An AI Mixing recording can't be read", {
      dir,
      error: String(error),
    })
    return []
  }
}

/** AI Mixing's recordings, newest first: this computer's, or those in a folder copied from another one. Only read. */
export function listSources(folder?: string): SourceRecording[] {
  const dirs = folder
    ? recordingFoldersIn(resolve(folder))
    : ownRecordingFolders()
  const byId = new Map(
    dirs.flatMap(readOrSkip).map((source) => [source.id, source] as const),
  )
  return [...byId.values()].sort((a, b) =>
    (b.manifest.createdAt ?? '').localeCompare(a.manifest.createdAt ?? ''),
  )
}
