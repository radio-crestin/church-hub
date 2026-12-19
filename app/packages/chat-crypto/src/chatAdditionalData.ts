import type { ChatMessageAddress } from './types'

/**
 * The additional data a message's tag covers: its church, its key
 * generation and its own id. A ciphertext copied to another church,
 * relabelled with another key or swapped with another message fails to
 * decrypt. A JSON array, so no id can run into the next.
 */
export function chatAdditionalData(
  address: ChatMessageAddress,
  keyId: string,
): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(
    JSON.stringify([
      'church-hub-chat',
      1,
      address.churchId,
      keyId,
      address.messageId,
    ]),
  )
}
