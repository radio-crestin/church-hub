/** Screen links a church keeps at once; an expired one makes room. */
export const MAX_SCREEN_LINKS = 100
/** The longest a link may stand (the apps make them for a day). */
export const MAX_SCREEN_LINK_LIFE_MS = 31 * 24 * 60 * 60 * 1000
/** A link's token hash: SHA-256, in hex. */
export const TOKEN_HASH_PATTERN = /^[0-9a-f]{64}$/
