import { SyncError } from '../sync/SyncError'
import { PICTURE_MAX_BYTES } from './constants'

const PICTURE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/

/**
 * The picture's data URL, or null without one. Only base64 JPEG, PNG and
 * WebP (never SVG or HTML): the admin panel shows it as an image.
 */
export function readPicture(value: unknown): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || !PICTURE.test(value)) {
    throw new SyncError(400, 'invalid_request', 'picture must be a base64 JPEG, PNG or WebP data URL')
  }
  if (((value.length - value.indexOf(',') - 1) * 3) / 4 > PICTURE_MAX_BYTES) {
    throw new SyncError(413, 'too_large', 'picture is too large')
  }
  return value
}
