import { type ChatKeyBundle, exportChatKey } from '@church-hub/chat-crypto'

import { isMobile } from '~/config'
import { chatKeysRequest } from './chatKeysRequest'
import { readDeviceChatKeys } from './readDeviceChatKeys'
import { saveChatKeys } from './saveChatKeys'

/**
 * Keeps a PC's keys, its current one as current. The phone app first gives
 * back the generations it holds and the PC lacks (the PC was reinstalled):
 * only to a PC that proved it holds the church's keys, or that the user
 * took (syncChatKeys). The ids held, current last.
 */
export async function takePcChatKeys(given: ChatKeyBundle): Promise<string[]> {
  let bundle = given
  if (isMobile() && bundle.churchId) {
    const known = new Set(bundle.keys.map((key) => key.id))
    const held = (await readDeviceChatKeys(bundle.churchId))?.keys ?? []
    const missing = held.filter((key) => !known.has(key.id))
    if (missing.length > 0) {
      const keys = await Promise.all(
        missing.map((key) => exportChatKey(key.id, key.cryptoKey)),
      )
      bundle = (await chatKeysRequest('POST', { keys })) ?? bundle
    }
  }
  await saveChatKeys(bundle, 'pc')
  return bundle.keys.map((key) => key.id)
}
