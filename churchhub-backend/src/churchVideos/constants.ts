/** Running the livestream is also publishing its videos on the hub. */
export const VIDEOS_PERMISSION = 'livestream.use'

/** A video's id: 128 random bits, made by the church PC; its watch address holds it. */
export const VIDEO_ID_PATTERN = /^[0-9a-f]{32}$/
/** The secret page's token: 256 random bits, made here. */
export const VIDEO_PAGE_TOKEN_PATTERN = /^vp_[A-Za-z0-9_-]{43}$/

/** Videos a church's list holds; past it the oldest leave the list. */
export const MAX_VIDEOS = 2000
export const TITLE_MAX_LENGTH = 200
export const URL_MAX_LENGTH = 2048
export const CONTACT_MAX_LENGTH = 200
export const NOTE_MAX_LENGTH = 1000

/** Pages watching one video or one secret page at once, on every replica together. */
export const MAX_WATCHERS = 2000
