/** How long a pull waits for new messages on the cloud log (its most is 25 s). */
export const CHAT_CLOUD_WAIT_SECONDS = 25
/** Messages sent per round, oldest first. */
export const CHAT_CLOUD_PUSH_BATCH = 50
/** Back off after a failure, doubling up to this. */
export const CHAT_CLOUD_MAX_BACKOFF_MS = 60_000
/** How often a church whose cloud chat is off (or a PC not linked) is checked again. */
export const CHAT_CLOUD_IDLE_MS = 5 * 60_000
