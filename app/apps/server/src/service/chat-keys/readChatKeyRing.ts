import { CHAT_KEYS_SECRET } from './constants'
import type { StoredChatKey } from './types'
import { readServerSecret } from '../server-secrets'

/** Every generation the PC keeps, oldest first (the current one last). */
export function readChatKeyRing(): StoredChatKey[] {
  const stored = readServerSecret(CHAT_KEYS_SECRET)
  if (stored === null) return []
  return (JSON.parse(stored) as { keys: StoredChatKey[] }).keys
}
