import { type ChatKeyBundle, exportChatKey } from '@church-hub/chat-crypto'

import { isMobile } from '~/config'
import { getStoredUserToken } from '~/service/api-url'
import { fetchJsonWithStatus } from '~/utils/fetcher'
import { keepChatKeysOfSignIn } from './keepChatKeysOfSignIn'
import { readDeviceChatKeys } from './readDeviceChatKeys'
import { saveChatKeys } from './saveChatKeys'

const PATH = '/api/chat/keys'

async function request(
  method: 'GET' | 'POST',
  payload?: unknown,
): Promise<ChatKeyBundle | null> {
  const { status, body } = await fetchJsonWithStatus<{
    data?: ChatKeyBundle
    error?: string
  }>(PATH, {
    method,
    ...(payload !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  })
  // A server that keeps no chat key (the browser's own)
  if (status === 404) return null
  if (status !== 200 || !body.data) {
    throw new Error(body.error ?? `${method} ${PATH} failed (HTTP ${status})`)
  }
  return body.data
}

/**
 * On every connection to the PC: fetches the church's chat keys and keeps
 * them, the PC's current one as current. The phone app first gives back the generations it holds and the PC
 * lacks (the PC was reinstalled). Returns the ids held, current last; null
 * when the server keeps no chat key.
 */
export async function syncChatKeys(): Promise<string[] | null> {
  let bundle = await request('GET')
  if (!bundle) {
    // The server accepted this user but keeps no key: a scanned code's
    // keys may stand in, if the code brought the token it accepted.
    await keepChatKeysOfSignIn(getStoredUserToken())
    return null
  }
  if (isMobile() && bundle.churchId) {
    const known = new Set(bundle.keys.map((key) => key.id))
    const held = (await readDeviceChatKeys(bundle.churchId))?.keys ?? []
    const missing = held.filter((key) => !known.has(key.id))
    if (missing.length > 0) {
      const keys = await Promise.all(
        missing.map((key) => exportChatKey(key.id, key.cryptoKey)),
      )
      bundle = (await request('POST', { keys })) ?? bundle
    }
  }
  await saveChatKeys(bundle, 'pc')
  return bundle.keys.map((key) => key.id)
}
