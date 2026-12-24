/** Running the livestream is also publishing its videos on the hub. */
export const VIDEOS_PERMISSION = 'livestream.use'

/** A video's id: 128 random bits, made by the church PC; its watch address holds it. */
export const VIDEO_ID_PATTERN = /^[0-9a-f]{32}$/
/** The secret page's token: 256 random bits, made here. */
export const VIDEO_PAGE_TOKEN_PATTERN = /^vp_[A-Za-z0-9_-]{43}$/

/** Videos a church's list holds, and their length as JSON (one is about 350); past either the oldest leave it. */
export const MAX_VIDEOS = 2000
export const MAX_LIST_LENGTH = 768 * 1024
export const TITLE_MAX_LENGTH = 200
/** As it is kept: percent-encoded, up to nine times what was sent. */
export const URL_MAX_LENGTH = 1024
export const CONTACT_MAX_LENGTH = 200
export const NOTE_MAX_LENGTH = 1000

/** Pages watching one video at once, on every replica together. */
export const MAX_WATCHERS = 2000
/** Pages open on one secret page at once: fewer, as each may hold a whole list (MAX_LIST_LENGTH) unread. */
export const MAX_PAGE_WATCHERS = 500
