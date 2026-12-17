import { chatKeyScope } from './chatKeyScope'
import { openChatKeyDb } from './openChatKeyDb'
import { CHAT_KEYS_STORE } from '../constants'
import type { DeviceChatKeyRing } from '../types'

/** The church's chat keys this device holds, or null when it has none. */
export async function readDeviceChatKeys(
  churchId: string | null,
): Promise<DeviceChatKeyRing | null> {
  const db = await openChatKeyDb()
  try {
    return await new Promise((resolve, reject) => {
      const request = db
        .transaction(CHAT_KEYS_STORE)
        .objectStore(CHAT_KEYS_STORE)
        .get(chatKeyScope(churchId))
      request.onsuccess = () =>
        resolve((request.result as DeviceChatKeyRing | undefined) ?? null)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}
