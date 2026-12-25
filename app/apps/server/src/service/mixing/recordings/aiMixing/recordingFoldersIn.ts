import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { isRecordingFolder } from './isRecordingFolder'

/**
 * The recordings in a folder, however much of AI Mixing's was copied: one recording's own folder, the `recordings`
 * folder, or the one around it.
 */
export function recordingFoldersIn(folder: string): string[] {
  if (isRecordingFolder(folder)) return [folder]
  return [folder, join(folder, 'recordings')]
    .filter((dir) => existsSync(dir))
    .flatMap((dir) =>
      readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => join(dir, entry.name))
        .filter(isRecordingFolder),
    )
}
