import { RoundTooLarge } from './RoundTooLarge'
import { ROUND_LIMITS } from './roundLimits'
import { syncRound } from './syncRound'
import type { RoundRequest, RoundResult, RoundTask } from './types'
import { createLogger } from '../../../../utils/logger'
import { noteWaiting, readAgain } from '../../readAgain'
import { runSyncJob } from '../../runSyncJob'
import { typesNotReadYet } from '../../unknown-fields/knownNames'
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
  // A church not read here yet is read whole anyway.
  const again = identity.seq === 0 ? 'no' : readAgain('cloud')
  noteWaiting(again === 'later')
  const task: RoundTask = {
    heldBack:
      again === 'later'
        ? [...typesHeldBack(identity.serviceUrl), ...typesNotReadYet('cloud')]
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
