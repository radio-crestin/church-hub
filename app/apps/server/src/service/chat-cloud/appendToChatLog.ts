import {
  type CloudChatPayload,
  sealCloudChatEntry,
} from '@church-hub/chat-crypto'

import { cloudChatRequest } from './cloudChatRequest'
import type { ChatCryptoKeys } from './loadChatCryptoKeys'
import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'

/** How an append went: stored at `seq`, or why not. */
export type AppendOutcome =
  | { ok: true; seq: number }
  | { ok: false; reason: 'off' | 'retry' | 'refused'; status: number }

/** Encrypts a payload under `messageId` and appends it to the church's log. */
export async function appendToChatLog(
  identity: CloudIdentity,
  keys: ChatCryptoKeys,
  messageId: string,
  payload: CloudChatPayload,
): Promise<AppendOutcome> {
  const sealed = await sealCloudChatEntry(payload, keys.current, {
    churchId: identity.churchId,
    messageId,
  })
  const { status, body } = await cloudChatRequest<{ seq: number }>(
    identity,
    'POST',
    '',
    {
      body: { messageId, ...sealed },
    },
  )
  if (status === 200 || status === 201) return { ok: true, seq: body.seq }
  if (status === 403 && body.code === 'chat_not_enabled')
    return { ok: false, reason: 'off', status }
  if (status === 429 || status >= 500)
    return { ok: false, reason: 'retry', status }
  return { ok: false, reason: 'refused', status }
}
