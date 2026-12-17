import { newChatKey } from '@church-hub/chat-crypto'

import type { StoredChatKey } from './types'

/** A new generation, made now. */
export function newStoredChatKey(): StoredChatKey {
  return { ...newChatKey(), createdAt: Math.floor(Date.now() / 1000) }
}
