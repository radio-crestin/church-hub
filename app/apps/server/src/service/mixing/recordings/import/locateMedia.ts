import { statSync } from 'node:fs'

import { baseName } from './baseName'
import { FileIndex } from './FileIndex'
import type { ParsedSession } from './types'

function isFile(file: string): boolean {
  return statSync(file, { throwIfNoEntry: false })?.isFile() ?? false
}

/** Sets each clip's `file`: its first candidate that exists, else a file of the same name nearby. */
export function locateMedia(
  session: ParsedSession,
  mediaFolders: string[],
): void {
  const index = new FileIndex([...mediaFolders, ...session.searchDirs])
  const found = new Map<string, string | undefined>()
  for (const track of session.tracks) {
    for (const clip of track.clips) {
      const key = `${clip.ref}\n${clip.candidates.join('\n')}`
      if (!found.has(key)) {
        found.set(
          key,
          clip.candidates.find(isFile) ?? index.find(baseName(clip.ref)),
        )
      }
      clip.file = found.get(key)
    }
  }
}
