import { createLogger } from '~/utils/logger'
import { takeHeldChatKeys } from './heldChatKeys'
import { saveChatKeys } from './saveChatKeys'

const logger = createLogger('chat-keys')

/**
 * After an invite's token was accepted (the web app joined, the phone app
 * reached the PC): keeps the keys the invite brought in its fragment, if
 * they are this church's. Keys of no join are never kept. A failure to
 * keep them doesn't undo the join: the device gets them at its next sync.
 */
export async function keepChatKeysOfJoin(churchId: string): Promise<void> {
  const held = takeHeldChatKeys(
    ({ bundle, token }) => token === null && bundle.churchId === churchId,
  )
  if (!held) return
  try {
    await saveChatKeys(held.bundle, 'link')
  } catch (error) {
    logger.warn('Could not keep the invite’s chat keys', error)
  }
}
