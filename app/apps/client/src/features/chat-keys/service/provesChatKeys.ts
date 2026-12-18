import { type ChatKeyBundle, importChatKey } from '@church-hub/chat-crypto'

import { sameChatKey } from './sameChatKey'
import type { DeviceChatKeyRing } from '../types'

/**
 * Whether a server's bundle proves it holds this church's keys: one of its
 * generations has the very bytes this device holds under that id. Ids
 * alone prove nothing (the log shows them), so a server that holds none
 * of the device's generations, or other bytes under their ids, doesn't.
 */
export async function provesChatKeys(
  bundle: ChatKeyBundle,
  ring: DeviceChatKeyRing,
): Promise<boolean> {
  for (const given of bundle.keys) {
    const held = ring.keys.find((key) => key.id === given.id)
    if (
      held &&
      (await sameChatKey(held.cryptoKey, await importChatKey(given, false)))
    ) {
      return true
    }
  }
  return false
}
