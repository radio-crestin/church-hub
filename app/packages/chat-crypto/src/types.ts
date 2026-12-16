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
