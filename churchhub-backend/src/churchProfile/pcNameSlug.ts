import { dropCommonWords } from './dropCommonWords'
import { slugify } from './slugify'

/**
 * A church's address before it is named, from its PC's name: the host
 * name without its domain ("iosif-laptop.local" → "iosif-laptop"), as a
 * slug. Empty when that holds no letter (an all-digit name): the church
 * then gets the suffix rule's "biserica-…" (slugCandidates).
 */
export function pcNameSlug(pcName: string): string {
  const host = pcName.trim().split('.')[0] ?? ''
  const slug = dropCommonWords(slugify(host))
  return /[a-z]/.test(slug) ? slug : ''
}
