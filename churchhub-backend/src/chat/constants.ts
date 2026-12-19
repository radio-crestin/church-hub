/** A message's ciphertext at most, decoded: the envelope the device sealed. */
export const CHAT_CIPHERTEXT_MAX_BYTES = 4 * 1024
/** An append's JSON body at most: the ciphertext as base64url, its ids and some room. */
export const CHAT_APPEND_MAX_BYTES = 8 * 1024
/** Messages one page holds before the next one starts. */
export const CHAT_PAGE_MAX_MESSAGES = 100
/** Ciphertext (base64url characters) one page holds before the next one starts. */
export const CHAT_PAGE_MAX_CHARS = 256 * 1024
/** Messages one list answer holds at most; `more` says there are others after them. */
export const CHAT_LIST_MAX_MESSAGES = 200
/** How long a list call waits for a new message at most (`wait`, seconds). */
export const CHAT_MAX_WAIT_SECONDS = 25
/** How long a message is kept. */
export const CHAT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000
/** A client's message id and a key id: base64url, as the app makes them. */
export const CHAT_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
export const CHAT_KEY_ID_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/
/** Sending and reading the church's chat. */
export const CHAT_USE_PERMISSION = 'chat.use'
/** Clearing the church's chat. */
export const CHAT_MANAGE_PERMISSION = 'chat.manage'
/** Messages a church takes a minute, from all its devices together (429 past it). */
export const CHAT_CHURCH_APPENDS_PER_MINUTE = 120
/** Messages one member (all their devices; the PC: its own) sends a minute: a quarter of the church's. */
export const CHAT_USER_APPENDS_PER_MINUTE = 30
/**
 * Messages one member sends a day. At most 4 KiB each, that is under half
 * of the church's log over the 90 days it keeps them, so no member alone
 * pushes the others' messages out of it (capChatLog). The PC, which sends
 * for everyone at the church, has no daily limit.
 */
export const CHAT_USER_APPENDS_PER_DAY = 100
/** What a church's log keeps at most: past it, its oldest pages go, never the newest. */
export const CHAT_CHURCH_MAX_BYTES = 100 * 1024 * 1024
