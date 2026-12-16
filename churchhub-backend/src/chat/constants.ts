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
