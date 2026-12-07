/**
 * A shared screen's channel id: "v1" + base64url(SHA-256(publish key)). The
 * id is what a viewer's link holds; only the PC holds the key it comes from.
 */
export const CHANNEL_PATTERN = /^v1[A-Za-z0-9_-]{43}$/
/** Publish keys: base64url, at least 128 bits (the PC sends 256). */
export const PUBLISH_KEY_PATTERN = /^[A-Za-z0-9_-]{22,128}$/
/** A blob's id: the first 32 base64url characters of SHA-256 of its text. */
export const BLOB_HASH_PATTERN = /^[A-Za-z0-9_-]{32}$/

/** A blob (a song's slides, a screen's settings, a template) at most. */
export const BLOB_MAX_BYTES = 1024 * 1024
/** A snapshot carries ids and indices only: a few kilobytes. */
export const SNAPSHOT_MAX_BYTES = 64 * 1024

/** Seconds the last snapshot and the blobs stay after the PC's last write. */
export const STATE_TTL = 24 * 60 * 60
/** Seconds a revoked channel answers "revoked" instead of "unknown". */
export const REVOKED_TTL = 7 * 24 * 60 * 60

/** A comment down each open stream, so proxies and phones keep it open. */
export const HEARTBEAT_MS = 15_000
/** Viewers one channel takes at once, on every replica together. */
export const MAX_VIEWERS = 500
