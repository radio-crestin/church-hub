import type { ChatKeyBundle } from '@church-hub/chat-crypto'

import { chatKeyBundle } from './chatKeyBundle'
import { ensureChatKeyRing } from './ensureChatKeyRing'
import { keepsChatKeys } from './keepsChatKeys'
import { readChatKeyRing } from './readChatKeyRing'

/** What a caller gets of the chat keys. */
export type ChatKeysAnswer =
  | { kind: 'keys'; bundle: ChatKeyBundle }
  /** A server that keeps no chat key (the browser's). */
  | { kind: 'none' }
  /** The caller was removed (or lost `chat.use`) while it asked. */
  | { kind: 'refused' }

/** Removals racing one request: past this many, it is refused. */
const MAX_ATTEMPTS = 3

/**
 * The church's chat keys, the first one made now when there is none, for
 * a caller `stillAllowed` checks again as the ring is read: a removal
 * closes the caller's session before it rotates, so a ring unchanged
 * across that check has no generation made after the caller was removed.
 * A ring that changed meanwhile is checked again.
 */
export async function getChatKeys(
  stillAllowed: () => Promise<boolean>,
): Promise<ChatKeysAnswer> {
  if (!keepsChatKeys()) return { kind: 'none' }
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const before = readChatKeyRing().at(-1)?.id
    if (!(await stillAllowed())) return { kind: 'refused' }
    const ring = ensureChatKeyRing()
    if (before === undefined || ring.at(-1)?.id === before) {
      return { kind: 'keys', bundle: await chatKeyBundle(ring) }
    }
  }
  return { kind: 'refused' }
}
