import { importChatKey } from '@church-hub/chat-crypto'

import { ensureChatKeyRing } from '../chat-keys/ensureChatKeyRing'
import { keepsChatKeys } from '../chat-keys/keepsChatKeys'

export interface ChatCryptoKeys {
  current: { id: string; cryptoKey: CryptoKey }
  byId: Map<string, CryptoKey>
}

const imported = new Map<string, CryptoKey>()

/**
 * The PC's own chat keys as CryptoKeys (imported once each), the first one
 * made now when there is none; null on a server that keeps no chat key.
 */
export async function loadChatCryptoKeys(): Promise<ChatCryptoKeys | null> {
  if (!keepsChatKeys()) return null
  const ring = ensureChatKeyRing()
  const newest = ring.at(-1)
  if (!newest) throw new Error('The chat key ring is empty')
  const byId = new Map<string, CryptoKey>()
  for (const key of ring) {
    let cryptoKey = imported.get(key.id)
    if (!cryptoKey) {
      cryptoKey = await importChatKey(key, false)
      imported.set(key.id, cryptoKey)
    }
    byId.set(key.id, cryptoKey)
  }
  const current = byId.get(newest.id) as CryptoKey
  return { current: { id: newest.id, cryptoKey: current }, byId }
}
