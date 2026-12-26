import { createHash } from 'node:crypto'

/**
 * The uuid a source's song gets in every library that adds it: two computers
 * of one church that each add it hold the same song, not two, once they
 * sync; and one that was deleted is known by it (deletedSourceSongs).
 */
export function sourceSongUuid(sourceId: string, sourceSongId: string): string {
  return createHash('sha256')
    .update(`${sourceId}\n${sourceSongId}`)
    .digest('hex')
    .slice(0, 32)
}
