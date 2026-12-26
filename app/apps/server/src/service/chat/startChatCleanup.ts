import { deleteExpiredChatLinks } from './deleteChatLink'
import { deleteOldChatMessages } from './deleteOldChatMessages'
import { saveInBackground } from '../../db/writeTurns'
import { createLogger } from '../../utils/logger'

const logger = createLogger('chat')

const DAILY_MS = 24 * 60 * 60 * 1000

function cleanUp(): void {
  const deleted = deleteOldChatMessages()
  if (deleted > 0) logger.info(`Deleted ${deleted} messages older than 30 days`)
  const expired = deleteExpiredChatLinks()
  if (expired > 0) logger.info(`Deleted ${expired} expired guest links`)
}

/** Drops messages older than 30 days and expired guest links, at start and then daily. */
export function startChatCleanup(): void {
  const run = () => void saveInBackground(cleanUp)
  run()
  setInterval(run, DAILY_MS)
}
