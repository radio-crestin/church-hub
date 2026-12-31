import { RoundTooLarge } from './RoundTooLarge'
import { readAgain } from './readAgain'
import { ROUND_LIMITS } from './roundLimits'
import { syncRound } from './syncRound'
import type { RoundRequest, RoundResult, RoundTask } from './types'
import { createLogger } from '../../../../utils/logger'
import { runSyncJob } from '../../runSyncJob'
import { SYNCED_TABLES } from '../../syncedTables'
import { type CloudIdentity, getCloudIdentity } from '../cloudIdentityStore'
import {
  announceChangesCommitted,
  type ChangeNotice,
} from '../committedChanges'
import { typesHeldBack } from '../serviceEntityTypes'
import { syncServiceRequest } from '../syncServiceRequest'

const logger = createLogger('sync')

/**
 * One round (syncRound): a few edits are taken care of here, at once; a
 * library's worth of them in a helper, so slides and pages never wait for it.
 * The first after an update may read the whole church again (readAgain).
 * `onSongs` hears the songs it wrote or removed, also when it fails after.
 */
export async function runRound(
  identity: CloudIdentity,
  notice: ChangeNotice | null,
  signal: AbortSignal,
  onSongs: (songIds: number[]) => void,
): Promise<RoundResult> {
  const again = readAgain(identity)
  const task: RoundTask = {
    heldBack:
      again === 'later'
        ? SYNCED_TABLES.map(({ entityType }) => entityType)
        : typesHeldBack(identity.serviceUrl),
    readsAgain: again === 'now',
  }
  try {
    return await syncRound(identity, {
      ...task,
      notice,
      signal,
      limits: ROUND_LIMITS,
      onSongs,
    })
  } catch (error) {
    if (!(error instanceof RoundTooLarge)) throw error
    logger.debug(`${error.message}: a helper runs it`)
  }
  try {
    return await runSyncJob<RoundResult>('cloud-sync-round', task, {
      signal,
      onAsk: ({ method, path, ...body }: RoundRequest) =>
        syncServiceRequest(
          { serviceUrl: identity.serviceUrl, identity },
          method,
          path,
          body.gzippedJson && body,
        ),
      onCommitted: announceChangesCommitted,
      onSongs,
    })
  } finally {
    // Where its reads got to, and the read path when it moved.
    Object.assign(identity, await getCloudIdentity())
  }
}
