import type { S3ObjectHeaders } from '../../../s3-storage'

const NO_CACHE = 'no-cache'
const IMMUTABLE = 'public, max-age=31536000, immutable'

/** How each of a stream's files is served from the bucket. */
export const HLS_HEADERS = {
  playlist: { type: 'application/vnd.apple.mpegurl', cacheControl: NO_CACHE },
  segment: { type: 'video/mp2t', cacheControl: IMMUTABLE },
  poster: { type: 'image/jpeg', cacheControl: IMMUTABLE },
  vttSegment: { type: 'text/vtt; charset=utf-8', cacheControl: IMMUTABLE },
  vtt: { type: 'text/vtt; charset=utf-8', cacheControl: NO_CACHE },
  events: {
    type: 'application/x-ndjson; charset=utf-8',
    cacheControl: NO_CACHE,
  },
} satisfies Record<string, S3ObjectHeaders>
