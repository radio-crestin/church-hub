import { type CloudIdentity, updateCloudIdentity } from './cloudIdentityStore'
import { announceChangesCommitted } from './committedChanges'
import { describeConflicts } from './describeConflicts'
import type { ObjectRef } from './objectRef'
import { serviceError, syncServiceRequest } from './syncServiceRequest'
import { setSyncVersions } from './syncVersionsStore'
import type { ChangeInput, EntityVersion, RejectedChange } from './types'
import { saveInBackground } from '../../../db/writeTurns'
import { createLogger } from '../../../utils/logger'
import { SYNC_FORMAT } from '../constants'
import { dirtyKey } from '../mergeLibraries'
import { UPDATE_REQUIRED } from '../syncFormat'

const logger = createLogger('sync')

/** Changes per request: a first sync of thousands of songs goes in chunks. */
export const CHANGES_PER_REQUEST = 500

interface CommitResponse {
  seq: number
  versions: { type: string; uuid: string; version: number }[]
  readUrl: string
  /** The church's seq before this write, and the segment it wrote (T-3044). */
  prevSeq?: number
  segment?: ObjectRef | null
}

export type PushOutcome =
  | { outcome: 'pushed' | 'conflict' }
  | { outcome: 'rejected'; rejected: RejectedChange[] }

/**
 * Publishes the changes through the sync service, a chunk per request, and
 * records each accepted row's new version. 'conflict' when the service
 * answered 409 (a row changed elsewhere first: pull, merge, push again);
 * 'rejected' when it answered 403, with the changes whose author may not
 * make them (nothing of that chunk was published). A service that takes no
 * format this old any more answers 426: UPDATE_REQUIRED is thrown and the
 * changes stay queued. Any other refusal throws with the service's reason; an
 * aborted `signal` throws before the next chunk.
 */
export async function pushChanges(
  identity: CloudIdentity,
  changes: ChangeInput[],
  signal?: AbortSignal,
): Promise<PushOutcome> {
  for (let i = 0; i < changes.length; i += CHANGES_PER_REQUEST) {
    signal?.throwIfAborted()
    const chunk = changes.slice(i, i + CHANGES_PER_REQUEST)
    const response = await syncServiceRequest<CommitResponse>(
      { serviceUrl: identity.serviceUrl, identity },
      'POST',
      '/changes',
      { format: SYNC_FORMAT, changes: chunk },
    )
    if (response.status === 409) {
      const { conflicts } = response.body as unknown as {
        conflicts?: Parameters<typeof describeConflicts>[1]
      }
      logger.warning(
        `Changed elsewhere first: ${describeConflicts(chunk, conflicts)}`,
      )
      return { outcome: 'conflict' }
    }
    if (response.status === 403) {
      const { rejected } = response.body as unknown as {
        rejected?: RejectedChange[]
      }
      if (rejected?.length) return { outcome: 'rejected', rejected }
    }
    if (response.status === 426) throw new Error(UPDATE_REQUIRED)
    if (response.status !== 200) throw serviceError(response)

    const { seq, versions, readUrl, prevSeq, segment } = response.body
    const deleted = new Set(
      chunk
        .filter((change) => change.op === 'delete')
        .map((change) => dirtyKey(change.type, change.uuid)),
    )
    const accepted = new Map<string, EntityVersion>(
      versions.map(({ type, uuid, version }) => {
        const key = dirtyKey(type, uuid)
        return [key, { version, deleted: deleted.has(key) }]
      }),
    )
    await saveInBackground(() => setSyncVersions(accepted))
    // Nobody else wrote in between: this server is already at that seq.
    const patch: Parameters<typeof updateCloudIdentity>[0] = {}
    // Only a path this upload didn't know: one answered before a device was
    // revoked never takes the place of the new one saved since.
    if (readUrl !== identity.readUrl) patch.readUrl = readUrl
    if (seq === identity.seq + 1) patch.seq = seq
    await updateCloudIdentity(patch)
    identity.readUrl = readUrl
    if (patch.seq) identity.seq = seq
    // The church's other devices online read it at once (live-sync's mesh).
    if (prevSeq !== undefined) {
      announceChangesCommitted({ seq, prevSeq, segment: segment ?? null })
    }
  }
  return { outcome: 'pushed' }
}
