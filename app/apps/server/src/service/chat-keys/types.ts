import type { ChatKey } from '@church-hub/chat-crypto'

/** A generation of the church's chat key as the PC keeps it. */
export interface StoredChatKey extends ChatKey {
  /** Unix seconds; a key a device gave back gets the time it came back. */
  createdAt: number
  /** Given back by a paired device (addReturnedChatKeys), not made here. */
  returned?: true
}
