/** Screen links a church keeps at once; an expired one makes room. */
export const MAX_SCREEN_LINKS = 100
/** The longest a link may stand (the apps make them for a day). */
export const MAX_SCREEN_LINK_LIFE_MS = 31 * 24 * 60 * 60 * 1000
/** A link's token hash: SHA-256, base64url. */
export const TOKEN_HASH_PATTERN = /^[A-Za-z0-9_-]{43}$/
