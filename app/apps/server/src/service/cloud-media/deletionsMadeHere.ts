import type { CloudMediaIndex } from './types'

/**
 * Gallery files this PC deleted from the church's storage, until the
 * church's media index shows it: the index is read through a CDN that
 * keeps it a few seconds, and a read in between still listed the file, so
 * the media sync copied it back down and the gallery showed it again. In
 * memory: past a restart the index has long caught up.
 */
const deletedHere = new Map<string, number>()

export function rememberDeletedHere(id: string): void {
  deletedHere.set(id, Math.floor(Date.now() / 1000))
}

/**
 * The index as it will read once it catches up: the files deleted here
 * moved from `media` to `deleted`. A file it no longer lists is forgotten.
 */
export function withDeletionsMadeHere(index: CloudMediaIndex): CloudMediaIndex {
  if (deletedHere.size === 0) return index
  const media = { ...index.media }
  const deleted = { ...index.deleted }
  for (const [id, deletedAt] of deletedHere) {
    const entry = media[id]
    if (!entry) {
      deletedHere.delete(id)
      continue
    }
    delete media[id]
    deleted[id] = { hash: entry.hash, deletedAt }
  }
  return { media, deleted }
}
