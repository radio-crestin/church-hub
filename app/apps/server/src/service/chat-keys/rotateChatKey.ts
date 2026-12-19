import { newStoredChatKey } from './newStoredChatKey'
import { readChatKeyRing } from './readChatKeyRing'
import { writeChatKeyRing } from './writeChatKeyRing'
import { broadcastChatKeysChanged } from '../../websocket'

/**
 * A device or a user was removed: a new generation becomes current, the old
 * ones stay for the history, and paired pages are told to fetch it (a
 * removed device is refused there). Nothing to do before the first key.
 */
export function rotateChatKey(): void {
  const ring = readChatKeyRing()
  if (ring.length === 0) return
  writeChatKeyRing([...ring, newStoredChatKey()])
  broadcastChatKeysChanged()
}
