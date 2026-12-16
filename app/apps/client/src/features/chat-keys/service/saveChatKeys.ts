import { type ChatKeyBundle, importChatKey } from '@church-hub/chat-crypto'

import { isTauri } from '~/config'
import { chatKeyScope } from './chatKeyScope'
import { readDeviceChatKeys } from './readDeviceChatKeys'
import { writeDeviceChatKeys } from './writeDeviceChatKeys'

/**
 * Keeps the PC's keys on this device, with the generations it held already
 * (the PC's order, those it lacks first), and the PC's current one as
 * current. In a browser the keys can't be read back out (non-extractable);
 * the phone app keeps them readable, next to its device token, so it can
 * give them back to a reinstalled PC. One save at a time, so a link's keys
 * and the PC's never overwrite each other.
 */
export function saveChatKeys(bundle: ChatKeyBundle): Promise<void> {
  const saved = saving.then(() => mergeChatKeys(bundle))
  saving = saved.catch(() => undefined)
  return saved
}

let saving: Promise<unknown> = Promise.resolve()

async function mergeChatKeys(bundle: ChatKeyBundle): Promise<void> {
  const held = (await readDeviceChatKeys(bundle.churchId))?.keys ?? []
  const given = new Set(bundle.keys.map((key) => key.id))
  const imported = await Promise.all(
    bundle.keys.map(async (key) => ({
      id: key.id,
      cryptoKey:
        held.find((one) => one.id === key.id)?.cryptoKey ??
        (await importChatKey(key, isTauri())),
    })),
  )
  await writeDeviceChatKeys({
    scope: chatKeyScope(bundle.churchId),
    churchId: bundle.churchId,
    current: bundle.current,
    keys: [...held.filter((key) => !given.has(key.id)), ...imported],
  })
}
