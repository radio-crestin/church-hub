import { publishShare } from './publishShare'
import { shareJobs } from './shareJobs'
import { createLogger } from '../../../utils/logger'

const logger = createLogger('song-sources:share')

/**
 * Publishes a share, one publish at a time per share: a call while one runs
 * gets that one (whatever it was asked to force), never a second upload of
 * the same library. The outcome is recorded on the share (lastSyncedAt,
 * lastError) either way.
 */
export function syncShare(id: number, options: { force?: boolean } = {}) {
  return shareJobs.run(id, () => publishShare(id, options))
}

/**
 * Starts publishing a share in the background and returns at once: a large
 * library takes longer than a request may stay open. Its state is read from
 * the share (`syncing`, then lastSyncedAt or lastError).
 */
export function startShareSync(
  id: number,
  options: { force?: boolean } = {},
): void {
  syncShare(id, options).catch((error) =>
    logger.warning(`Sharing the songs failed: ${error}`),
  )
}
