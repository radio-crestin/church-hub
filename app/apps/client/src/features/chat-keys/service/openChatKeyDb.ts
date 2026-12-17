import { CHAT_KEYS_DB, CHAT_KEYS_STORE } from '../constants'

/** This device's chat key database, made the first time. */
export function openChatKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(CHAT_KEYS_DB, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(CHAT_KEYS_STORE, { keyPath: 'scope' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
