import { deleteOldChatMessages } from './deleteOldChatMessages'
import { createLogger } from '../../utils/logger'

const logger = createLogger('chat')

const DAILY_MS = 24 * 60 * 60 * 1000

function cleanUp(): void {
  const deleted = deleteOldChatMessages()
  if (deleted > 0) logger.info(`Deleted ${deleted} messages older than 30 days`)
}

/** Drops messages older than 30 days, at start and then daily. */
export function startChatCleanup(): void {
  cleanUp()
  setInterval(cleanUp, DAILY_MS)
}
