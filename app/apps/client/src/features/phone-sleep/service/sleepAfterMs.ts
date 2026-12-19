/**
 * How long the phone app stays in the background before it lets go of the
 * computer. A quick look at another app keeps everything open; past a
 * ping's interval the socket is opened fresh on return anyway.
 */
export const SLEEP_AFTER_MS = 30_000
