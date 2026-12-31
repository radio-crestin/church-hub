import type { ObjectRef } from './objectRef'
import type { SyncEntityType } from '../../../db/schema/sync'
import type { LibraryAggregate, LibraryFile } from '../types'

/**
 * The sync service's bucket formats (churchhub-backend/src/sync/types.ts):
 * what this server reads straight from the bucket.
 */

/** `head.json`: polled every cycle (a 304 when unchanged). */
export interface Head {
  /** The church's sync format (syncFormat.ts): 1 so far. */
  schemaVersion: number
  seq: number
  snapshot: ObjectRef | null
  segments: ObjectRef[]
  /**
   * Segments the snapshot already holds, still in the bucket (a newer
   * service): a server behind the snapshot reads those after its seq.
   */
  history?: ObjectRef[]
  /**
   * What this device's user may read, by name (a device other than the
   * PC): another name than last time, and the library is read again whole.
   */
  view?: string
}

export interface PublishedChange {
  type: SyncEntityType
  uuid: string
  op: 'upsert' | 'delete'
  version: number
  /** The user (uuid) it was checked against; null: a church server. */
  author?: string | null
  data?: LibraryAggregate
  deletedAt?: number
}

/** `log/<seq>-<nonce>.json.gz`: one accepted write. */
export interface Segment {
  seq: number
  committedAt: number
  deviceId: string
  userId: string | null
  changes: PublishedChange[]
}

/** `snap/<seq>-<nonce>.json.gz`: the whole library at `seq`. */
export interface Snapshot extends LibraryFile {
  seq: number
  /** `type:uuid` → version. */
  versions: Record<string, number>
}

/** One change sent to `POST changes`. */
export interface ChangeInput {
  type: SyncEntityType
  uuid: string
  op: 'upsert' | 'delete'
  baseVersion: number
  /** The user (uuid) who made it; null: the server itself. */
  author: string | null
  data?: LibraryAggregate
  deletedAt?: number
}

/** A change the service refused (403): its author may not make it. */
export interface RejectedChange {
  type: SyncEntityType
  uuid: string
  permission: string
}

/** A row's central version, as `sync_versions` keeps it. */
export interface EntityVersion {
  version: number
  deleted: boolean
}
