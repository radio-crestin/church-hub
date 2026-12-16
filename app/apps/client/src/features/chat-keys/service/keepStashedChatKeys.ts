import { parseChatKeyFragment } from '@church-hub/chat-crypto'

import { canKeepChatKeys } from './canKeepChatKeys'
import { saveChatKeys } from './saveChatKeys'
import { PENDING_CHAT_KEYS } from '../constants'

/** Keeps the keys a link brought (stashChatKeysOfLink) in IndexedDB. */
export async function keepStashedChatKeys(): Promise<void> {
  const stashed = localStorage.getItem(PENDING_CHAT_KEYS)
  if (!stashed || !canKeepChatKeys()) return
  const bundle = parseChatKeyFragment(stashed)
  if (bundle) await saveChatKeys(bundle)
  localStorage.removeItem(PENDING_CHAT_KEYS)
}
