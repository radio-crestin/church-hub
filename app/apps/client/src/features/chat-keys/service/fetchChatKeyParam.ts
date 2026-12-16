import { type ChatKeyBundle, chatKeyFragment } from '@church-hub/chat-crypto'

import { chatRequest } from '~/features/chat/service/chatRequest'

/**
 * The PC's current chat key as a pairing QR code's `ck` value. The current
 * one only, so the code stays easy to scan however many generations there
 * are: the phone gets the older ones when it connects (syncChatKeys).
 */
export async function fetchChatKeyParam(): Promise<string> {
  const bundle = await chatRequest<ChatKeyBundle>('GET', '/api/chat/keys', 200)
  return chatKeyFragment({
    ...bundle,
    keys: bundle.keys.filter((key) => key.id === bundle.current),
  })
}
