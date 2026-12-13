/**
 * A shared screen's channel id, from base64url(SHA-256(publish key)): "v2"
 * + its first 22 characters (128 bits, the short links), or "v1" + all 43
 * (the links made before them). The id is what a viewer's link holds; only
 * the PC holds the key it comes from (sharedScreenChannel).
 */
export const CHANNEL_PATTERN = /^(?:v1[A-Za-z0-9_-]{43}|v2[A-Za-z0-9_-]{22})$/
/** Publish keys: base64url, at least 128 bits (the PC sends 256). */
export const PUBLISH_KEY_PATTERN = /^[A-Za-z0-9_-]{22,128}$/
/** A blob's id: the first 32 base64url characters of SHA-256 of its text. */
export const BLOB_HASH_PATTERN = /^[A-Za-z0-9_-]{32}$/

/** A gallery file's content hash (sha256, hex), as the church's bucket names it. */
export const MEDIA_HASH_PATTERN = /^[0-9a-f]{64}$/
/** Where a church keeps a gallery file: `churches/<churchId>-<pathSecret>/media/<sha256>`. */
export const MEDIA_KEY_PATTERN = /^churches\/[A-Za-z0-9_-]+\/media\/([0-9a-f]{64})$/

/** A blob (a song's slides, a screen's settings, a template) at most. */
export const BLOB_MAX_BYTES = 1024 * 1024
/** A snapshot carries ids and indices only: a few kilobytes. */
export const SNAPSHOT_MAX_BYTES = 64 * 1024

/** Seconds the last snapshot and the blobs stay after the PC's last write. */
export const STATE_TTL = 24 * 60 * 60
/** Seconds a revoked channel answers "revoked" instead of "unknown". */
export const REVOKED_TTL = 7 * 24 * 60 * 60

/** Viewers one channel takes at once, on every replica together. */
export const MAX_VIEWERS = 500
