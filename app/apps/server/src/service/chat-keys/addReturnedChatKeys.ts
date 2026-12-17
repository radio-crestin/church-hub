import { isChatKey } from '@church-hub/chat-crypto'

import { MAX_RETURNED_CHAT_KEYS } from './constants'
import { ensureChatKeyRing } from './ensureChatKeyRing'
import { keepsChatKeys } from './keepsChatKeys'
import type { StoredChatKey } from './types'
import { writeChatKeyRing } from './writeChatKeyRing'

/**
 * Takes back the generations a paired device holds and the PC lost (it was
 * reinstalled), as history only: the PC's own current key stays current.
 * Keys it knows already, and malformed ones, are skipped. Given-back keys
 * have a cap of their own (MAX_RETURNED_CHAT_KEYS), so a device can never
 * crowd out the PC's own generations, which have none. False on a server
 * that keeps no chat key.
 */
export function addReturnedChatKeys(returned: unknown[]): boolean {
  if (!keepsChatKeys()) return false
  const ring = ensureChatKeyRing()
  const known = new Set(ring.map((key) => key.id))
  let room = MAX_RETURNED_CHAT_KEYS - ring.filter((key) => key.returned).length
  const createdAt = Math.floor(Date.now() / 1000)
  const added: StoredChatKey[] = []
  for (const key of returned.filter(isChatKey)) {
    if (known.has(key.id) || room <= 0) continue
    known.add(key.id)
    room--
    added.push({ id: key.id, key: key.key, createdAt, returned: true })
  }
  if (added.length > 0) writeChatKeyRing([...added, ...ring])
  return true
}
