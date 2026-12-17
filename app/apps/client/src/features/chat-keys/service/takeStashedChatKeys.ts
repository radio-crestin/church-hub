import { parseChatKeyFragment } from '@church-hub/chat-crypto'

import { createLogger } from '~/utils/logger'
import type { HeldChatKeys } from './heldChatKeys'
import { PENDING_CHAT_KEYS } from '../constants'

const logger = createLogger('chat-keys')

/**
 * The keys a scanned code stashed before the reload (stashChatKeysOfLink),
 * out of storage at once, so no raw key stays there; null when none.
 */
export function takeStashedChatKeys(): HeldChatKeys | null {
  const stashed = localStorage.getItem(PENDING_CHAT_KEYS)
  if (!stashed) return null
  localStorage.removeItem(PENDING_CHAT_KEYS)
  try {
    const { ck, token } = JSON.parse(stashed) as {
      ck?: unknown
      token?: unknown
    }
    const bundle = typeof ck === 'string' ? parseChatKeyFragment(ck) : null
    return bundle && typeof token === 'string' ? { bundle, token } : null
  } catch (error) {
    logger.warn('Dropped unreadable stashed chat keys', error)
    return null
  }
}
