/** The IndexedDB database holding this device's chat keys. */
export const CHAT_KEYS_DB = 'church-hub-chat-keys'
/** Its store: one ring per church, keyed by `scope` (chatKeyScope). */
export const CHAT_KEYS_STORE = 'rings'
/**
 * A link's `ck` taken but not yet kept: the page reloads right after a
 * pairing link is scanned, before IndexedDB would have finished.
 */
export const PENDING_CHAT_KEYS = 'church-hub-pending-chat-keys'
export const CHAT_KEYS_QUERY_KEY = ['chat-keys'] as const
