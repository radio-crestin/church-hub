/** A generation as this device keeps it: the key itself never leaves it. */
export interface DeviceChatKey {
  id: string
  cryptoKey: CryptoKey
}

/** One church's chat keys on this device (IndexedDB). */
export interface DeviceChatKeyRing {
  /** The church id, or `local` for a PC not connected to the cloud yet. */
  scope: string
  churchId: string | null
  /** The generation new messages are encrypted with. */
  current: string
  /** Oldest first. */
  keys: DeviceChatKey[]
}
