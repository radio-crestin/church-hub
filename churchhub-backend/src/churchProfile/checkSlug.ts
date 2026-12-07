import { SyncError } from '../sync/SyncError'
import { RESERVED_SLUGS } from './reservedSlugs'
import { MAX_SLUG_LENGTH } from './slugify'

/** Lower-case words joined by single hyphens: at least two words. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)+$/

/** Whether `slug` has a slug's shape (it may still be taken or reserved). */
export function isSlug(slug: string): boolean {
  return slug.length >= 3 && slug.length <= MAX_SLUG_LENGTH && SLUG.test(slug)
}

/** 400 when no church can have `slug`: malformed, or reserved. */
export function checkSlug(slug: string): void {
  if (!isSlug(slug)) {
    throw new SyncError(
      400,
      'invalid_slug',
      'An address is 3-60 lower-case letters and digits, in at least two words joined by hyphens'
    )
  }
  if (RESERVED_SLUGS.has(slug)) {
    throw new SyncError(400, 'reserved_slug', 'This address is reserved')
  }
}
