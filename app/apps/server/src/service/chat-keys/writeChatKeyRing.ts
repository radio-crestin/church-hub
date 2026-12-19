import { CHAT_KEYS_SECRET } from './constants'
import type { StoredChatKey } from './types'
import { upsertServerSecret } from '../server-secrets'

/** Keeps the ring sealed in the secret store; backups never carry it. */
export function writeChatKeyRing(keys: StoredChatKey[]): void {
  upsertServerSecret(CHAT_KEYS_SECRET, JSON.stringify({ keys }))
}
