import { chatKeyScope } from './chatKeyScope'
import { openChatKeyDb } from './openChatKeyDb'
import { CHAT_KEYS_STORE } from '../constants'

/** Deletes the church's chat keys from this device, if it holds any. */
export async function deleteDeviceChatKeys(churchId: string): Promise<void> {
  const db = await openChatKeyDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(CHAT_KEYS_STORE, 'readwrite')
      transaction.objectStore(CHAT_KEYS_STORE).delete(chatKeyScope(churchId))
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}
