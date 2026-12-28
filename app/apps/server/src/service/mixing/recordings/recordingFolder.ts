import { existsSync } from 'node:fs'
import { dirname } from 'node:path'

import { recordingDir, trackPath } from './recordingPaths'
import type { Recording } from './types'
import { MixingConflictError } from '../console/mixingErrors'
import { text } from '../planText/planText'

/**
 * The folder where a recording's sound is on this computer, which for an import may be its own, outside Church Hub's;
 * and one of its files there, null when none is left. Refuses, saying so, when the folder is gone.
 */
export function recordingFolder(recording: Recording): {
  folder: string
  file: string | null
} {
  const files = recording.tracks.map((track) => trackPath(recording, track))
  const file = files.find((path) => existsSync(path)) ?? null
  const folder = file ?? files[0]
  const dir = folder ? dirname(folder) : recordingDir(recording.id)
  if (!existsSync(dir)) {
    throw new MixingConflictError(
      `There is no folder ${dir}`,
      text('recordingFolder.missing', { folder: dir }),
    )
  }
  return { folder: dir, file }
}
