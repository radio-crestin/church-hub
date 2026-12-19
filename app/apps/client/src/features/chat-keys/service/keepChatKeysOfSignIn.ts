import { takeHeldChatKeys } from './heldChatKeys'
import { saveChatKeys } from './saveChatKeys'

/**
 * Once the server accepted `token` (it answered the keys route as this
 * user): keeps the keys of the pairing code that brought that very token.
 * Keys a code brought with another token stay held, never kept.
 */
export async function keepChatKeysOfSignIn(
  token: string | null,
): Promise<void> {
  if (!token) return
  const held = takeHeldChatKeys((keys) => keys.token === token)
  if (held) await saveChatKeys(held.bundle, 'link')
}
