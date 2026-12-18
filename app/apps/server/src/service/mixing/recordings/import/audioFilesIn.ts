import { readdirSync } from 'node:fs'
import { join } from 'node:path'

import { isAudioFile } from './isAudioFile'
import { naturalOrder } from './naturalOrder'

/** The audio files directly in a folder, in natural order; hidden ones left out. */
export function audioFilesIn(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.') && isAudioFile(e.name))
    .map((e) => e.name)
    .sort(naturalOrder)
    .map((name) => join(folder, name))
}
