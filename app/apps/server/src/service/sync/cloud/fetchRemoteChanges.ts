import { type CloudIdentity, updateCloudIdentity } from './cloudIdentityStore'
import type { ChangeNotice } from './committedChanges'
import type { ObjectRef } from './objectRef'
import { ObjectGoneError, readGzip } from './readGzip'
import { readNoticedSegment } from './readNoticedSegment'
import { refreshReadUrl } from './refreshReadUrl'
import { RoundTooLarge } from './round/RoundTooLarge'
import type { RoundLimits } from './round/types'
import { segmentsSince } from './segmentsSince'
import type { EntityVersion, Head, Segment, Snapshot } from './types'
import { createLogger } from '../../../utils/logger'
import {
  COLLECTION_BY_TYPE,
  collectionOf,
  emptyLibrary,
  LIBRARY_COLLECTIONS,
} from '../libraryCollections'
import { dirtyKey } from '../mergeLibraries'
import { normalizeLibrary } from '../normalizeLibrary'
import { requireKnownFormat } from '../syncFormat'
import type { LibraryAggregate, LibraryFile, LibraryTombstone } from '../types'

const logger = createLogger('sync')

/** head.json is small: it answers within this or the cycle fails. */
const READ_TIMEOUT_MS = 60_000

/** What changed in the bucket since this server's seq. */
export interface RemoteChanges {
  seq: number
  headEtag: string | null
  /** The changed rows (the whole library when `fromSnapshot`). */
  library: LibraryFile
  versions: Map<string, EntityVersion>
  /** True when a snapshot was read: this server had nothing yet. */
  fromSnapshot: boolean
  /** What its user may read of the church (Head.view); null on the PC. */
  view: string | null
  /**
   * Its user may read other parts than at the last read: `library` is all
   * they may read now, and what else this device holds of the church goes.
   */
  viewChanged: boolean
}

async function readHead(
  identity: CloudIdentity,
  knownEtag: string | null,
): Promise<{ head: Head | null; etag: string | null }> {
  let readUrl = identity.readUrl
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch(`${readUrl}/head.json`, {
      headers:
        knownEtag && readUrl === identity.readUrl
          ? { 'If-None-Match': knownEtag }
          : {},
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    })
    if (response.status === 304) return { head: null, etag: knownEtag }
    if (response.ok) {
      return {
        head: (await response.json()) as Head,
        etag: response.headers.get('ETag'),
      }
    }
    // The old path is deleted after a rotation: ask where it moved.
    if (response.status !== 404 && response.status !== 403) {
      throw new Error(`GET head.json failed: ${response.status}`)
    }
    readUrl = await refreshReadUrl(identity)
    identity.readUrl = readUrl
  }
  throw new Error('head.json not found at the church path')
}

/**
 * Reads head.json straight from the bucket (never through the service) and,
 * when it moved past this server's seq, only the segments after it: those
 * a snapshot already holds too (head.json's history), so a server behind a
 * compaction reads what changed, not the whole library. The snapshot is
 * read when this server has nothing yet, is too far behind, or a segment
 * is already gone. Later segments win over earlier ones. Null when
 * unchanged. `whole`: the church's whole library, whatever this server has
 * (to put a refused change back as the church has it). `notice`: a write
 * another device announced (catchUpChanges); when it directly follows this
 * server's seq, its segment alone is read, without head.json. The library
 * is read whole again too when this device's user got other rights
 * (`viewChanged`): the segments never sent what those open. `again`: a read
 * like any other, but of the whole church (an updated app reads what its
 * older version skipped). Throws UPDATE_REQUIRED for a church in a newer
 * format than this version reads.
 */
export async function fetchRemoteChanges(
  identity: CloudIdentity,
  {
    whole = false,
    again = false,
    notice = null,
    limits = null,
  }: {
    whole?: boolean
    again?: boolean
    notice?: ChangeNotice | null
    /** Throws RoundTooLarge past them, before it reads what is. */
    limits?: RoundLimits | null
  } = {},
): Promise<RemoteChanges | null> {
  const isWhole = whole || again
  const noticed = isWhole
    ? null
    : await readNoticedSegment(identity, notice, limits?.bytes)
  const { head, etag } = noticed
    ? {
        head: {
          schemaVersion: 1,
          seq: noticed.seq,
          snapshot: null,
          segments: [{ seq: noticed.seq, key: noticed.key }],
          view: identity.readView ?? undefined,
        } as Head,
        etag: identity.headEtag,
      }
    : await readHead(identity, isWhole ? null : identity.headEtag)
  if (!head) return null
  requireKnownFormat(head.schemaVersion)
  const view = head.view ?? null
  // A device whose copy is from before views were named read everything.
  const viewChanged =
    !whole &&
    identity.seq > 0 &&
    view !== null &&
    view !== (identity.readView ?? 'all')
  const since = isWhole || viewChanged ? 0 : identity.seq
  const read = { seq: head.seq, headEtag: etag, view, viewChanged }
  if (head.seq <= since) {
    // Our own write moved it: nothing new, but poll from this version on.
    if (!whole) await updateCloudIdentity({ headEtag: etag })
    return null
  }

  const delta = since > 0 ? segmentsSince(head, since) : null
  if (delta) {
    try {
      const changes = await readChanges(identity, null, delta, {
        noticed,
        limits,
      })
      return { ...changes, ...read }
    } catch (error) {
      // Pruned since head.json was read: the snapshot has it all.
      if (!(error instanceof ObjectGoneError) || !head.snapshot) throw error
      logger.warning(`A segment is gone, reading the snapshot: ${error}`)
    }
  }
  const { snapshot } = head
  const fromSnapshot = snapshot !== null && since < snapshot.seq
  const after = fromSnapshot ? snapshot.seq : since
  const changes = await readChanges(
    identity,
    fromSnapshot ? snapshot : null,
    head.segments.filter((ref) => ref.seq > after),
    { noticed, limits },
  )
  return { ...changes, ...read }
}

/**
 * The rows `snapshot` (if any) and `segments` hold, in order: later
 * changes win, a delete leaves a tombstone.
 */
async function readChanges(
  identity: CloudIdentity,
  snapshot: ObjectRef | null,
  segments: ObjectRef[],
  {
    noticed,
    limits,
  }: {
    noticed: (ObjectRef & { segment: Segment }) | null
    limits: RoundLimits | null
  },
): Promise<Pick<RemoteChanges, 'library' | 'versions' | 'fromSnapshot'>> {
  if (limits && (snapshot || segments.length > limits.segments)) {
    throw new RoundTooLarge(
      snapshot ? 'a snapshot' : `${segments.length} segments`,
    )
  }
  const rows = new Map(
    LIBRARY_COLLECTIONS.map(({ key }) => [
      key,
      new Map<string, LibraryAggregate>(),
    ]),
  )
  const tombstones = new Map<string, LibraryTombstone>()
  const versions = new Map<string, EntityVersion>()

  if (snapshot) {
    const read = await readGzip<Snapshot>(identity.readUrl, snapshot.key)
    for (const [key, collection] of rows) {
      for (const item of collectionOf(read, key)) {
        collection.set(item.uuid, item)
      }
    }
    for (const tomb of read.tombstones) {
      tombstones.set(dirtyKey(tomb.entityType, tomb.uuid), tomb)
    }
    for (const [key, version] of Object.entries(read.versions)) {
      versions.set(key, { version, deleted: tombstones.has(key) })
    }
  }

  for (const ref of segments) {
    const segment =
      noticed?.seq === ref.seq
        ? noticed.segment
        : await readGzip<Segment>(identity.readUrl, ref.key, limits?.bytes)
    if (segment.seq !== ref.seq) {
      throw new Error(`${ref.key} holds seq ${segment.seq}, not ${ref.seq}`)
    }
    for (const change of segment.changes) {
      const key = dirtyKey(change.type, change.uuid)
      // A type this version doesn't know (a newer one's) is left for it.
      const collection = rows.get(COLLECTION_BY_TYPE[change.type]?.key)
      if (!collection) continue
      if (change.op === 'upsert' && change.data) {
        // The change's uuid is the row's, whatever its data says.
        collection.set(change.uuid, { ...change.data, uuid: change.uuid })
        tombstones.delete(key)
      } else {
        collection.delete(change.uuid)
        tombstones.set(key, {
          entityType: change.type,
          uuid: change.uuid,
          deletedAt: change.deletedAt ?? segment.committedAt,
        })
      }
      versions.set(key, {
        version: change.version,
        deleted: change.op === 'delete',
      })
    }
  }

  const library = emptyLibrary()
  for (const [key, collection] of rows) {
    library[key] = [...collection.values()] as never
  }
  library.tombstones = [...tombstones.values()]
  return {
    library: normalizeLibrary(library),
    versions,
    fromSnapshot: snapshot !== null,
  }
}
