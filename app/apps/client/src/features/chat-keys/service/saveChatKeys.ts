import { type ChatKeyBundle, importChatKey } from '@church-hub/chat-crypto'

import { isMobile } from '~/config'
import { chatKeyScope } from './chatKeyScope'
import { readDeviceChatKeys } from './readDeviceChatKeys'
import { writeDeviceChatKeys } from './writeDeviceChatKeys'

/** Who handed the keys: the PC itself, or a link (a code, an invite). */
export type ChatKeysSource = 'pc' | 'link'

/**
 * Keeps the keys on this device, with the generations it held already
 * (those the bundle lacks first). The PC's current one becomes current,
 * and its bytes replace any this device held under the same id; a link's
 * only on a device with no ring yet: on a ring it has, a link adds
 * older generations, never replaces one, and never chooses the key
 * messages are sent with. In
 * a browser the keys can't be read back out (non-extractable); the phone
 * app keeps them
 * readable, next to its device token, so it can give them back to a
 * reinstalled PC. One save at a time, so a link's keys and the PC's never
 * overwrite each other.
 */
export function saveChatKeys(
  bundle: ChatKeyBundle,
  source: ChatKeysSource,
): Promise<void> {
  const saved = saving.then(() => mergeChatKeys(bundle, source))
  saving = saved.catch(() => undefined)
  return saved
}

let saving: Promise<unknown> = Promise.resolve()

async function mergeChatKeys(
  bundle: ChatKeyBundle,
  source: ChatKeysSource,
): Promise<void> {
  const ring = await readDeviceChatKeys(bundle.churchId)
  const held = ring?.keys ?? []
  const keepsCurrent = source === 'link' && ring !== null
  const given = keepsCurrent
    ? bundle.keys.filter((key) => !held.some((one) => one.id === key.id))
    : bundle.keys
  const givenIds = new Set(given.map((key) => key.id))
  const imported = await Promise.all(
    given.map(async (key) => ({
      id: key.id,
      cryptoKey: await importChatKey(key, isMobile()),
    })),
  )
  await writeDeviceChatKeys({
    scope: chatKeyScope(bundle.churchId),
    churchId: bundle.churchId,
    current: keepsCurrent && ring ? ring.current : bundle.current,
    keys: keepsCurrent
      ? [...imported, ...held]
      : [...held.filter((key) => !givenIds.has(key.id)), ...imported],
  })
}
