import type { ChatKeyBundle } from '@church-hub/chat-crypto'

import type { StoredChatKey } from './types'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

/** What a paired device receives: the church, the current id, every key. */
export async function chatKeyBundle(
  ring: StoredChatKey[],
): Promise<ChatKeyBundle> {
  const current = ring.at(-1)
  if (!current) throw new Error('The chat key ring is empty')
  return {
    churchId: (await getCloudIdentity())?.churchId ?? null,
    current: current.id,
    keys: ring.map(({ id, key }) => ({ id, key })),
  }
}
