import { importChatKey } from '@church-hub/chat-crypto'

import { getChatKeys } from '../chat-keys'

export interface ChatCryptoKeys {
  current: { id: string; cryptoKey: CryptoKey }
  byId: Map<string, CryptoKey>
}

const imported = new Map<string, CryptoKey>()

/** The church's chat keys as CryptoKeys (imported once each); null without a ring. */
export async function loadChatCryptoKeys(): Promise<ChatCryptoKeys | null> {
  const bundle = await getChatKeys()
  if (!bundle) return null
  const byId = new Map<string, CryptoKey>()
  for (const key of bundle.keys) {
    let cryptoKey = imported.get(key.id)
    if (!cryptoKey) {
      cryptoKey = await importChatKey(key, false)
      imported.set(key.id, cryptoKey)
    }
    byId.set(key.id, cryptoKey)
  }
  const current = byId.get(bundle.current)
  if (!current) throw new Error('The chat key ring has no current key')
  return { current: { id: bundle.current, cryptoKey: current }, byId }
}
