import { type ChatKeyBundle, isChatKey } from '@church-hub/chat-crypto'

import { chatKeyBundle } from './chatKeyBundle'
import { MAX_CHAT_KEYS } from './constants'
import { ensureChatKeyRing } from './ensureChatKeyRing'
import { keepsChatKeys } from './keepsChatKeys'
import type { StoredChatKey } from './types'
import { writeChatKeyRing } from './writeChatKeyRing'

/**
 * Takes back the generations a paired device holds and the PC lost (it was
 * reinstalled), as history only: the PC's own current key stays current.
 * Keys it knows already, and malformed ones, are skipped. Null on a server
 * that keeps no chat key.
 */
export async function addReturnedChatKeys(
  returned: unknown[],
): Promise<ChatKeyBundle | null> {
  if (!keepsChatKeys()) return null
  const ring = ensureChatKeyRing()
  const known = new Set(ring.map((key) => key.id))
  const createdAt = Math.floor(Date.now() / 1000)
  const added: StoredChatKey[] = []
  for (const key of returned.filter(isChatKey)) {
    if (known.has(key.id) || ring.length + added.length >= MAX_CHAT_KEYS) {
      continue
    }
    known.add(key.id)
    added.push({ id: key.id, key: key.key, createdAt })
  }
  if (added.length === 0) return chatKeyBundle(ring)
  const next = [...added, ...ring]
  writeChatKeyRing(next)
  return chatKeyBundle(next)
}
