/** The server secret (server_secrets) holding the chat key ring. */
export const CHAT_KEYS_SECRET = 'chat_keys'

/**
 * Most generations the PC takes back from paired devices (a reinstalled
 * PC's lost ones). The PC's own generations, one per removal, have no cap:
 * dropping one would leave its messages unreadable.
 */
export const MAX_RETURNED_CHAT_KEYS = 100
