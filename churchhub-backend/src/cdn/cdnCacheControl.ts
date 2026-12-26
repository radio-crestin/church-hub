/**
 * Never changes under its name (segments, snapshots, media named by their
 * hash, library shards): a year in the browser, a day at the edge, so an
 * object deleted with a church's old path (a device revoked, the church
 * reset or removed) leaves the CDN within a day.
 */
export const IMMUTABLE = 'public, max-age=31536000, s-maxage=86400, immutable'
/** A release's file, under an address that names its content: a year everywhere, the edge too. */
export const RELEASE_FILE = 'public, max-age=31536000, immutable'
/**
 * Moves with every write (a church's head.json, its media index,
 * the releases' list): the
 * browser always asks again, the edge answers for 5 s, so many listeners of
 * one church cost the origin one request per 5 s.
 */
export const LIVE = 'public, max-age=0, s-maxage=5, must-revalidate'
/** The library's catalog, featured sources and manifests: a minute. */
export const SHORT = 'public, max-age=60'
/** Errors and anything unknown: never stored. */
export const NO_STORE = 'no-store'

const CHURCH = '[A-Za-z0-9_-]+'
const RULES: Array<[RegExp, string]> = [
  [new RegExp(`^churches/${CHURCH}/(snap|log)/[^/]+$`), IMMUTABLE],
  [new RegExp(`^churches/${CHURCH}/media/[0-9a-f]{64}$`), IMMUTABLE],
  [new RegExp(`^churches/${CHURCH}/(head\\.json|media/index\\.json)$`), LIVE],
  [/^libraries\/[^/]+\/shards\/[^/]+$/, IMMUTABLE],
  [/^libraries\/(catalog|featured)\.json$/, SHORT],
  [/^libraries\/[^/]+\/manifest\.json$/, SHORT],
]

/** How long a public bucket object may be kept, by what kind it is. */
export function cdnCacheControl(key: string): string {
  return RULES.find(([pattern]) => pattern.test(key))?.[1] ?? NO_STORE
}
