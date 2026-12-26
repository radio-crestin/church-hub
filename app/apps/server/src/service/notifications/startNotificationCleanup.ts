import { deleteOldNotifications } from './deleteNotifications'
import { saveInBackground } from '../../db/writeTurns'
import { createLogger } from '../../utils/logger'

const logger = createLogger('notifications')

const DAILY_MS = 24 * 60 * 60 * 1000

function cleanUp(): void {
  const deleted = deleteOldNotifications()
  if (deleted > 0)
    logger.info(`Deleted ${deleted} notifications older than 60 days`)
}

/** Drops notifications older than 60 days, at start and then daily. */
export function startNotificationCleanup(): void {
  const run = () => void saveInBackground(cleanUp)
  run()
  setInterval(run, DAILY_MS)
}
