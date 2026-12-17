import { isMobile, isTauri } from '~/config'
import { createLogger } from '~/utils/logger'
import { CHAT_KEYS_DB } from '../constants'

const logger = createLogger('chat-keys')

/**
 * In the PC's own window: deletes the chat keys an older version kept in
 * its IndexedDB, an unsealed copy of the ring its server holds sealed
 * (canKeepChatKeys). Anywhere else: nothing.
 */
export function forgetPcWindowChatKeys(): void {
  if (!isTauri() || isMobile()) return
  const request = indexedDB.deleteDatabase(CHAT_KEYS_DB)
  request.onerror = () =>
    logger.warn('Could not delete the PC window’s chat keys', request.error)
}
