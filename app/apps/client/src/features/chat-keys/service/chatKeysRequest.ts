import type { ChatKeyBundle } from '@church-hub/chat-crypto'

import { fetchJsonWithStatus } from '~/utils/fetcher'

const PATH = '/api/chat/keys'

/** /api/chat/keys: the PC's bundle, or null on a server that keeps no chat key (the browser's own). */
export async function chatKeysRequest(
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
  if (status === 404) return null
  if (status !== 200 || !body.data) {
    throw new Error(body.error ?? `${method} ${PATH} failed (HTTP ${status})`)
  }
  return body.data
}
