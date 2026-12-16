import { openChatKeyDb } from './openChatKeyDb'
import { CHAT_KEYS_STORE } from '../constants'
import type { DeviceChatKeyRing } from '../types'

/** Keeps a church's ring on this device, in place of the one it had. */
export async function writeDeviceChatKeys(
  ring: DeviceChatKeyRing,
): Promise<void> {
  const db = await openChatKeyDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(CHAT_KEYS_STORE, 'readwrite')
      transaction.objectStore(CHAT_KEYS_STORE).put(ring)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}
