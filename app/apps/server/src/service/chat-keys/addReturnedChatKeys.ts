import {
  type ChatKey,
  importChatKey,
  isChatKey,
  openCloudChatEntry,
} from '@church-hub/chat-crypto'

import { MAX_RETURNED_CHAT_KEYS } from './constants'
import { ensureChatKeyRing } from './ensureChatKeyRing'
import { keepsChatKeys } from './keepsChatKeys'
import type { StoredChatKey } from './types'
import { writeChatKeyRing } from './writeChatKeyRing'
import { createLogger } from '../../utils/logger'
import { readChatKeyProof } from '../chat-cloud/chatKeyProofs'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

const logger = createLogger('chat-keys')

/** Whether `key` opens the log entry the PC kept for its generation. */
async function opensItsProof(
  key: ChatKey,
  churchId: string | undefined,
): Promise<boolean> {
  const proof = readChatKeyProof(key.id)
  if (!proof || !churchId) return false
  return openCloudChatEntry(proof, await importChatKey(key, false), {
    churchId,
    messageId: proof.messageId,
  }).then(
    () => true,
    () => false,
  )
}

/**
 * Takes back the generations a paired device holds and the PC lost (it was
 * reinstalled), as history only: the PC's own current key stays current.
 * Each must open an entry of the church's cloud log sealed with its id,
 * which the PC kept as it couldn't read it (chatKeyProofs): a key that
 * opens nothing the church wrote is refused, with a warning. Keys it knows
 * already, and malformed ones, are skipped. Given-back keys have a cap of
 * their own (MAX_RETURNED_CHAT_KEYS), so a device can never crowd out the
 * PC's own generations, which have none. False on a server that keeps no
 * chat key.
 */
export async function addReturnedChatKeys(
  returned: unknown[],
): Promise<boolean> {
  if (!keepsChatKeys()) return false
  const churchId = (await getCloudIdentity())?.churchId
  const ring = ensureChatKeyRing()
  const known = new Set(ring.map((key) => key.id))
  let room = MAX_RETURNED_CHAT_KEYS - ring.filter((key) => key.returned).length
  const createdAt = Math.floor(Date.now() / 1000)
  const added: StoredChatKey[] = []
  for (const key of returned.filter(isChatKey)) {
    if (known.has(key.id) || room <= 0) continue
    if (!(await opensItsProof(key, churchId))) {
      logger.warning(
        `A given-back chat key ${key.id} opens no message of the church’s log: refused`,
      )
      continue
    }
    known.add(key.id)
    room--
    added.push({ id: key.id, key: key.key, createdAt, returned: true })
  }
  // Read again: a rotation may have come during the checks.
  if (added.length > 0) writeChatKeyRing([...added, ...ensureChatKeyRing()])
  return true
}
