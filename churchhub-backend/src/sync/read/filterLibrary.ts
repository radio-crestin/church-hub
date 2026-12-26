import {
  COLLECTION_BY_TYPE,
  type EntityType,
  type PublishedChange,
  type Segment,
  type Snapshot,
} from '../types'
import type { ReadView } from './readView'
import { mayRead, readableRow } from './readableRow'

/** A snapshot with only what the view may read, its versions and deletes included. */
export function filterSnapshot(snapshot: Snapshot, view: ReadView): Snapshot {
  if (view.whole) return snapshot
  const collections = Object.entries(COLLECTION_BY_TYPE).map(([type, name]) => [
    name,
    (snapshot[name] ?? []).flatMap(
      (row) => readableRow(view, type as EntityType, String(row.uuid), row) ?? []
    ),
  ])
  return {
    schemaVersion: snapshot.schemaVersion,
    updatedByDevice: snapshot.updatedByDevice,
    seq: snapshot.seq,
    ...(Object.fromEntries(collections) as Record<
      (typeof COLLECTION_BY_TYPE)[EntityType],
      Record<string, unknown>[]
    >),
    tombstones: snapshot.tombstones.filter((tomb) => mayRead(view, tomb.entityType, tomb.uuid)),
    versions: Object.fromEntries(
      Object.entries(snapshot.versions).filter(([key]) => {
        const [type, ...uuid] = key.split(':')
        return mayRead(view, type as EntityType, uuid.join(':'))
      })
    ),
  }
}

/** A segment with only the changes the view may read (none left: an empty one, its seq still counts). */
export function filterSegment(segment: Segment, view: ReadView): Segment {
  if (view.whole) return segment
  const changes = segment.changes.flatMap((change): PublishedChange[] => {
    if (!mayRead(view, change.type, change.uuid)) return []
    if (!change.data) return [change]
    const data = readableRow(view, change.type, change.uuid, change.data)
    return data ? [{ ...change, data }] : []
  })
  return { ...segment, changes }
}
