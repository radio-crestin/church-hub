import type { ChatKeyBundle } from '@church-hub/chat-crypto'

import { chatKeyBundle } from './chatKeyBundle'
import { ensureChatKeyRing } from './ensureChatKeyRing'
import { keepsChatKeys } from './keepsChatKeys'

/**
 * The church's chat keys, the first one made now when there is none; null
 * on a server that keeps no chat key (the browser's).
 */
export async function getChatKeys(): Promise<ChatKeyBundle | null> {
  if (!keepsChatKeys()) return null
  return chatKeyBundle(ensureChatKeyRing())
}
