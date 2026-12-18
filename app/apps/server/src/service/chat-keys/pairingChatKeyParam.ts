import { chatKeyFragment } from '@church-hub/chat-crypto'

import { getChatKeys } from './getChatKeys'
import { isChatMember } from './isChatMember'
import { getUserById } from '../users'

/**
 * The `ck` value of the pairing QR code that signs a device in as
 * `userId`: the current generation alone, so the code stays easy to scan
 * (the device gets the older ones when it connects). Null for a user who
 * may not hold the keys, and on a server that keeps none. Read as
 * getChatKeys reads the ring, so a caller removed meanwhile (`stillAllowed`
 * false) is refused rather than handed the generation its removal made.
 */
export async function pairingChatKeyParam(
  userId: number,
  stillAllowed: () => Promise<boolean>,
): Promise<{ refused: true } | { ck: string | null }> {
  const keys = await getChatKeys(stillAllowed)
  if (keys.kind === 'refused') return { refused: true }
  const user = getUserById(userId)
  if (keys.kind === 'none' || !user || !isChatMember(user)) return { ck: null }
  const { churchId, current } = keys.bundle
  return {
    ck: chatKeyFragment({
      churchId,
      current,
      keys: keys.bundle.keys.filter((key) => key.id === current),
    }),
  }
}
