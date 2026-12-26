import { listPublications } from './listPublications'
import { runPublicationSync } from './publicationJobs'
import { createLogger } from '../../../utils/logger'
import { serviceInProgress } from '../../heavy-work/serviceInProgress'
import { publishPublicPage } from '../../public-page/publishPublicPage'
import { listShares } from '../shares/shareStore'
import { syncShare } from '../shares/shareSyncJobs'
import { getS3Storage } from '../storage/getS3Storage'

const logger = createLogger('song-sources')

/** How often published categories are checked for changes. */
const SYNC_INTERVAL_MS = 5 * 60 * 1000

let running = false

/**
 * Keeps every published category in sync with its S3 folder. A check that
 * finds nothing changed sends nothing (syncPublication compares hashes);
 * a failure is recorded on the publication and retried next round.
 */
export async function syncAllPublications(): Promise<void> {
  if (running || !getS3Storage()) return
  running = true
  try {
    for (const publication of listPublications()) {
      // A failure is recorded on the publication and retried next round.
      await runPublicationSync(publication.id).catch((error) =>
        logger.warning(
          `Publishing "${publication.categoryName}" failed: ${error}`,
        ),
      )
    }
  } finally {
    running = false
  }
}

/** Publishes each of the church's shares again when its songs changed. */
async function syncShares(): Promise<void> {
  for (const share of listShares()) {
    // A failure is recorded on the share (lastError) and retried next round;
    // a publish already running (a click) is joined, never doubled.
    await syncShare(share.id).catch((error) =>
      logger.warning(`Sharing "${share.name}" failed: ${error}`),
    )
  }
}

/** Starts the periodic sync; returns a stop function. */
export function startPublicationSync(): () => void {
  const timer = setInterval(() => {
    // Nothing a church shows its public needs to go out during its service.
    if (serviceInProgress()) return
    void syncAllPublications()
    // The church's page follows its programs (its songs are a share).
    void syncShares().then(() => publishPublicPage())
  }, SYNC_INTERVAL_MS)
  return () => clearInterval(timer)
}
