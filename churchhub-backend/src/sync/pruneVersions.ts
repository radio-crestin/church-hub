import type { Snapshot } from './types'

/**
 * The versions without the deletes the snapshot no longer keeps a
 * tombstone of (older than the retention): the devices prune theirs too, so
 * nobody bases a change on them, and the church's state stops growing with
 * every row ever deleted. Deletes after the snapshot stay.
 */
export function pruneVersions(
  versions: Record<string, number>,
  snapshot: Pick<Snapshot, 'seq' | 'tombstones'>
): Record<string, number> {
  const kept = new Set(
    snapshot.tombstones.map((tomb) => `${tomb.entityType}:${tomb.uuid}`)
  )
  return Object.fromEntries(
    Object.entries(versions).filter(
      ([key, version]) => version > 0 || -version > snapshot.seq || kept.has(key)
    )
  )
}
