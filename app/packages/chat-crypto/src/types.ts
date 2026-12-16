/** One generation of the church's chat key: its id and its 32 raw bytes in base64url. */
export interface ChatKey {
  id: string
  key: string
}

/**
 * The church's chat keys as the PC hands them out: every generation it
 * keeps, oldest first, and the one messages are encrypted with now.
 * `churchId` is the church's id on Church Hub Cloud (null: not linked yet).
 */
export interface ChatKeyBundle {
  churchId: string | null
  current: string
  keys: ChatKey[]
}

/** An encrypted chat message as stored and sent: never its plain text. */
export interface ChatEnvelope {
  v: 1
  /** The id of the key generation it was encrypted with. */
  kid: string
  /** The 12-byte nonce, base64url. */
  iv: string
  /** Ciphertext and its 16-byte tag, base64url. */
  ct: string
}

/** Where a message belongs: bound to its ciphertext, so it can't be moved. */
export interface ChatMessageAddress {
  churchId: string
  messageId: string
}

/** What a cloud chat log entry holds once decrypted (CH-246). */
export type CloudChatPayload =
  | {
      v: 1
      kind: 'message'
      /** The PC's room id. */
      room: number
      /** The room's name when sent, so a phone with the PC off can show it. */
      roomName: string
      text: string
      /** The sender's name when sent ('' for the PC's own app). */
      name: string
      /** Unix ms, as the sender's clock said. */
      sentAt: number
      guest?: boolean
      /** The sender's cloud user id, set by the PC for the people it serves. */
      sender?: string | null
    }
  | {
      v: 1
      /** Everything before it in the room is gone (a clear, or the room deleted). */
      kind: 'clear'
      room: number
      sentAt: number
    }

/** A sealed entry as the cloud chat log takes it. */
export interface SealedCloudChatEntry {
  keyId: string
  /** base64url of the 12-byte nonce followed by the ciphertext and its tag. */
  ciphertext: string
}
