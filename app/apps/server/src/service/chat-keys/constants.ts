/** The server secret (server_secrets) holding the chat key ring. */
export const CHAT_KEYS_SECRET = 'chat_keys'

/**
 * Most generations the PC keeps. A rotation per removal stays far below it;
 * it only stops a paired device from filling the ring with given-back keys.
 */
export const MAX_CHAT_KEYS = 100
