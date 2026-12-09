import { isSlug } from './checkSlug'
import { RESERVED_SLUGS } from './reservedSlugs'
import { MAX_SLUG_LENGTH } from './slugify'

/** Numbered suffixes tried before a random one. */
const NUMBERED = 9
const RANDOM_TRIES = 5

function randomSuffix(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(3))
  return Array.from(bytes, (byte) => (byte % 36).toString(36)).join('')
}

/** `base-suffix`, `base` shortened so the whole stays a slug. */
function withSuffix(base: string, suffix: string): string {
  const room = MAX_SLUG_LENGTH - suffix.length - 1
  return `${base.slice(0, room).replace(/-+$/, '')}-${suffix}`
}

/**
 * The slugs to try for a church, best first: the base itself, then
 * `base-2`…`base-10`, then random suffixes. A base of one word gets the
 * country code ("emanuel-ro"), or with none (a church named after its PC)
 * goes straight to the numbers ("adunare-2"); an empty one becomes
 * "biserica-…".
 */
export function* slugCandidates(base: string, country: string): Generator<string> {
  const twoWords =
    !base || base.includes('-') || !country
      ? base || 'biserica'
      : withSuffix(base, country.toLowerCase())
  const usable = (slug: string) => isSlug(slug) && !RESERVED_SLUGS.has(slug)
  if (base && usable(twoWords)) yield twoWords
  for (let n = 2; n <= NUMBERED + 1; n++) {
    const slug = withSuffix(twoWords, String(n))
    if (usable(slug)) yield slug
  }
  for (let i = 0; i < RANDOM_TRIES; i++) {
    yield withSuffix(twoWords, randomSuffix())
  }
}
