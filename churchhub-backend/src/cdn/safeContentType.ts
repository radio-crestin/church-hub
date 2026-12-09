import { MEDIA_TYPES } from '../sync/media/mediaTypes'

const PUBLISHED_TYPES = new Set(['application/json', 'application/gzip', ...MEDIA_TYPES.map(({ type }) => type)])
/** What any other object is served as: bytes. */
export const OPAQUE_TYPE = 'application/octet-stream'

/**
 * The type a public object is served as on the app's own origin: what the
 * service publishes (JSON, gzip, the media types it accepts), anything else
 * as bytes, so no stored object can ever render as a page there.
 */
export function safeContentType(stored: string | null): string {
  const type = (stored ?? '').split(';')[0].trim().toLowerCase()
  return PUBLISHED_TYPES.has(type) ? type : OPAQUE_TYPE
}
