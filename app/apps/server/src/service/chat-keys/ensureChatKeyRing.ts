import { newStoredChatKey } from './newStoredChatKey'
import { readChatKeyRing } from './readChatKeyRing'
import type { StoredChatKey } from './types'
import { writeChatKeyRing } from './writeChatKeyRing'

/** The ring, made with its first generation the first time it's needed. */
export function ensureChatKeyRing(): StoredChatKey[] {
  const ring = readChatKeyRing()
  if (ring.length > 0) return ring
  const first = [newStoredChatKey()]
  writeChatKeyRing(first)
  return first
}
